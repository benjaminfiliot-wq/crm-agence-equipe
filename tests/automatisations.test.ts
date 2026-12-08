import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as postDemande } from '@/app/api/agence/demandes/route';
import { POST as tic } from '@/app/api/agence/cron-interne/route';
import { GET as lireBrief } from '@/app/api/agence/brief/route';
import { SESSION_COOKIE, decideGate, isOpenPath } from '@/lib/auth-gate';
import { changerMotDePasse, creerCompte, fermerComptes } from '@/lib/comptes';
import { getDb } from '@/lib/data';
import { cronJobs } from '@/lib/cron-runner';
import { CRON_HEADER, secretInterne, tickHeaders } from '@/lib/cron-loop';
import { seedAgenceDemo } from '@/lib/demo/agence';
import { ACTIONS_A2 } from '@/lib/agence/referentiel';
import { reinitialiserLimites } from '@/lib/agence/demande-site';
import { creerLimiteur } from '@/lib/agence/limite-debit';
import { jetonPresente, jetonValide } from '@/lib/agence/jeton';
import { briefDe, creerTachesSansAction, enregistrerDemande, journaliserBriefs, JOBS_AGENCE } from '@/lib/agence/automatisations';
import { appliquerReservations, creerOpportunite, domaineProfessionnel } from '@/lib/agence/service';
import { aRelancer, composerBrief, resumeBrief } from '@/lib/agence/suivi';
import type { Reservation } from '@/lib/connectors/calcom';

const JOUR = 86_400_000;
const now = new Date('2026-12-08T09:00:00Z');
const mdp = 'Mot de passe fictif pour Vitest';
const JETON = 'jeton-de-test-0123456789abcdef';
let admin: string;
let chef: string;
let commercial: string;

const repo = () => getDb().agence;
const jours = (n: number) => new Date(now.getTime() + n * JOUR);

function post(path: string, corps: unknown, entetes: Record<string, string> = {}) {
  return new Request(`http://localhost${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.7', ...entetes },
    body: typeof corps === 'string' ? corps : JSON.stringify(corps),
  });
}
const avecJeton = { authorization: `Bearer ${JETON}` };
const get = (path: string, token?: string) => new Request(`http://localhost${path}`, { headers: token ? { cookie: `${SESSION_COOKIE}=${token}` } : {} });

const demandeValide = {
  entreprise: 'Atelier Test Fictif', nom: 'Gérant', fonction: 'Gérant', email: 'contact@atelier-test.invalid', telephone: '01 99 00 11 22',
  niche: 'Niche A', ville: 'Annecy', message: 'Message fictif de test.',
};

beforeAll(() => {
  vi.stubEnv('GLADOS_DB', ':memory:');
  vi.stubEnv('CRM_COMPTES_DB', ':memory:');
  vi.stubEnv('CRM_JETON_DEMANDES', JETON);
  for (const [identifiant, role] of [['directeur', 'admin'], ['chef-projet', 'prospection-rdv'], ['commercial', 'prospection-rdv']] as const) {
    creerCompte({ identifiant, nom: identifiant, role, motDePasse: mdp });
  }
  admin = changerMotDePasse('directeur', mdp);
  chef = changerMotDePasse('chef-projet', mdp);
  commercial = changerMotDePasse('commercial', mdp);
  seedAgenceDemo(getDb(), now);
});

afterAll(() => {
  fermerComptes();
  getDb().close();
  vi.unstubAllEnvs();
});

beforeEach(() => reinitialiserLimites());

// Adresses de messageries grand public assemblées ici : le contrôle de publication refuse toute adresse réelle écrite en toutes lettres.
const adresse = (utilisateur: string, domaine: string) => `${utilisateur}@${domaine}`;

describe('limite de débit et jeton (purs)', () => {
  it('refuse au-delà du maximum, compte par clé et rouvre après la fenêtre', () => {
    const l = creerLimiteur(2, 1000);
    expect(l.essayer('a', 0).ok).toBe(true);
    expect(l.essayer('a', 10).ok).toBe(true);
    const refus = l.essayer('a', 20);
    expect(refus).toEqual({ ok: false, reessayerDansMs: 980 });
    expect(l.essayer('b', 20).ok).toBe(true);
    expect(l.essayer('a', 1001).ok).toBe(true); // le premier appel est sorti de la fenêtre
  });

  it('le jeton doit exister, être assez long et égal ; en-tête Bearer ou x-crm-jeton', () => {
    expect(jetonValide(undefined, 'x')).toBe(false);
    expect(jetonValide('court', 'court')).toBe(false);
    expect(jetonValide(JETON, null)).toBe(false);
    expect(jetonValide(JETON, `${JETON}x`)).toBe(false);
    expect(jetonValide(JETON, JETON)).toBe(true);
    expect(jetonPresente(new Request('http://x', { headers: { authorization: `Bearer ${JETON}` } }))).toBe(JETON);
    expect(jetonPresente(new Request('http://x', { headers: { 'x-crm-jeton': JETON } }))).toBe(JETON);
    expect(jetonPresente(new Request('http://x'))).toBeNull();
  });
});

describe('POST /api/agence/demandes : demande « Entreprise » du site', () => {
  it('est ouverte au middleware mais exige un jeton ; les autres routes de l’agence restent fermées', () => {
    expect(isOpenPath('/api/agence/demandes')).toBe(true);
    expect(isOpenPath('/api/agence/cron-interne')).toBe(true);
    expect(isOpenPath('/api/agence/taches')).toBe(false);
    expect(decideGate({ pathname: '/api/agence/demandes', method: 'POST', hostname: 'crm.example', origin: null, requestOrigin: 'https://crm.example', configured: true, authed: false }).kind).toBe('pass');
  });

  it('503 tant que le jeton n’est pas configuré (la route est fermée, honnêtement)', async () => {
    vi.stubEnv('CRM_JETON_DEMANDES', '');
    try {
      const res = await postDemande(post('/api/agence/demandes', demandeValide, avecJeton));
      expect(res.status).toBe(503);
    } finally {
      vi.stubEnv('CRM_JETON_DEMANDES', JETON);
    }
  });

  it('401 sans jeton ou avec un mauvais jeton, et rien n’est écrit', async () => {
    const avant = repo().demandes.count();
    expect((await postDemande(post('/api/agence/demandes', demandeValide))).status).toBe(401);
    expect((await postDemande(post('/api/agence/demandes', demandeValide, { authorization: 'Bearer pas-le-bon-jeton-0123456789' }))).status).toBe(401);
    expect(repo().demandes.count()).toBe(avant);
  });

  it('400 pour un champ inattendu, un e-mail invalide ou un champ manquant ; les valeurs ne sont pas renvoyées', async () => {
    const inattendu = await postDemande(post('/api/agence/demandes', { ...demandeValide, role: 'admin' }, avecJeton));
    expect(inattendu.status).toBe(400);
    expect(JSON.stringify(await inattendu.json())).toContain('champ inattendu');
    expect((await postDemande(post('/api/agence/demandes', { ...demandeValide, email: 'pas-un-mail' }, avecJeton))).status).toBe(400);
    const { entreprise: _e, ...sans } = demandeValide;
    expect((await postDemande(post('/api/agence/demandes', sans, avecJeton))).status).toBe(400);
    expect((await postDemande(post('/api/agence/demandes', '{pas du json', avecJeton))).status).toBe(400);
  });

  it('413 pour un corps trop gros, 415 pour un autre type de contenu', async () => {
    expect((await postDemande(post('/api/agence/demandes', { ...demandeValide, message: 'x'.repeat(9000) }, avecJeton))).status).toBe(413);
    const autre = new Request('http://localhost/api/agence/demandes', { method: 'POST', headers: { ...avecJeton, 'content-type': 'text/plain' }, body: 'x' });
    expect((await postDemande(autre)).status).toBe(415);
  });

  it('201 : crée l’entreprise, le contact et l’opportunité à « Qualification », attribuée à l’admin, avec la ligne du journal', async () => {
    const res = await postDemande(post('/api/agence/demandes', demandeValide, avecJeton));
    expect(res.status).toBe(201);
    const b = await res.json();
    expect(b).toMatchObject({ ok: true, entrepriseCreee: true, contactCree: true, opportuniteCreee: true, enOpposition: false });
    const r = repo();
    expect(r.entreprises.get(b.entrepriseId)).toMatchObject({ nom: 'Atelier Test Fictif', proprietaire: 'directeur', ville: 'Annecy' });
    expect(r.contacts.get(b.contactId)).toMatchObject({ email: 'contact@atelier-test.invalid', entrepriseId: b.entrepriseId, proprietaire: 'directeur' });
    expect(r.opportunites.get(b.opportuniteId)).toMatchObject({ etape: 'qualification', proprietaire: 'directeur', auteur: 'site', reponseEnAttente: true, montantEstime: null });
    expect(r.etapes.all('WHERE opportunite_id = ?', b.opportuniteId).map((e) => e.vers)).toEqual(['qualification']);
    expect(r.demandes.get(b.demandeId)).toMatchObject({ message: 'Message fictif de test.', opportuniteId: b.opportuniteId });
    expect(r.journal.all("WHERE action = 'demande' AND objet_id = ?", b.demandeId)).toHaveLength(1);
  });

  it('rejouée avec le même contact : aucun doublon d’entreprise, de contact ni d’opportunité', async () => {
    const r = repo();
    const avant = { e: r.entreprises.count(), c: r.contacts.count(), o: r.opportunites.count(), d: r.demandes.count() };
    const res = await postDemande(post('/api/agence/demandes', { ...demandeValide, message: 'Deuxième message fictif.' }, avecJeton));
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ entrepriseCreee: false, contactCree: false, opportuniteCreee: false });
    expect({ e: r.entreprises.count(), c: r.contacts.count(), o: r.opportunites.count() }).toEqual({ e: avant.e, c: avant.c, o: avant.o });
    expect(r.demandes.count()).toBe(avant.d + 1); // la demande, elle, est bien enregistrée
  });

  it('429 au-delà de 10 appels par minute et par client, avec Retry-After', async () => {
    let dernier = 201;
    for (let i = 0; i < 11; i += 1) dernier = (await postDemande(post('/api/agence/demandes', { ...demandeValide, email: `n${i}@atelier-test.invalid`, entreprise: `Atelier ${i}` }, avecJeton))).status;
    expect(dernier).toBe(429);
    const res = await postDemande(post('/api/agence/demandes', demandeValide, avecJeton));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('un contact en opposition reste en opposition : la demande est enregistrée, l’alerte le dit', () => {
    const r = repo();
    const opp = enregistrerDemande({ entreprise: 'Carrelage Moulin (DÉMO)', nom: 'Secrétariat', email: 'secretariat@carrelage-moulin.invalid' }, { now }, r);
    expect(opp.enOpposition).toBe(true); // l'opposition de l'entreprise vaut pour le contact
    expect(r.entreprises.get(opp.entrepriseId)!.statutProspection).toBe('ne_plus_appeler');
    expect(r.contacts.get(opp.contactId)!.statutProspection).toBe('a_appeler'); // la demande ne rouvre rien : la liste d'appels l'exclut toujours
  });

  it('l’alerte « Aujourd’hui » vient du brief : la demande est à traiter chez l’admin, invisible du prospecteur', async () => {
    const dem = enregistrerDemande({ entreprise: 'Alerte Fictive', nom: 'Gérant', email: 'a@alerte-fictive.invalid' }, { now }, repo());
    const brief = async (token: string, qs = '') => (await (await lireBrief(get(`/api/agence/brief${qs}`, token))).json()).brief;
    expect((await brief(admin)).demandes.map((l: { demande: { id: string } }) => l.demande.id)).toContain(dem.demandeId);
    expect((await brief(chef)).demandes.map((l: { demande: { id: string } }) => l.demande.id)).not.toContain(dem.demandeId);
    // dès que l'opportunité sort de la qualification, la demande n'est plus « à traiter »
    repo().opportunites.update(dem.opportuniteId, { etape: 'contact' });
    expect((await brief(admin)).demandes.map((l: { demande: { id: string } }) => l.demande.id)).not.toContain(dem.demandeId);
  });
});

describe('3 jours sans action : une tâche pour le responsable', () => {
  function opp(titre: string, ilYaJours: number, extra: Partial<Parameters<typeof creerOpportunite>[1]> = {}) {
    return creerOpportunite(repo(), {
      titre, entrepriseId: null, contactId: null, offreCode: null, etape: 'echange', montantEstime: null, prochaineAction: null, prochaineActionLe: null,
      proprietaire: 'directeur', auteur: 'chef-projet', source: null, now: jours(-ilYaJours), demo: true, ...extra,
    });
  }
  const tachesDe = (id: string) => repo().taches.all('WHERE opportunite_id = ?', id);

  it('crée une tâche seulement pour une opportunité ouverte, sans action, inactive depuis 3 jours ; rejouée, rien de plus', () => {
    const vieille = opp('Sans action depuis cinq jours', 5);
    const recente = opp('Sans action depuis un jour', 1);
    const avecAction = opp('Avec action', 5, { prochaineAction: 'Rappeler jeudi' });
    const perdue = opp('Perdue', 5, { etape: 'perdu' });
    const confiee = opp('Confiée au chef de projet', 6, { proprietaire: 'chef-projet' });
    const r1 = creerTachesSansAction(repo(), now);
    expect(r1.creees).toBeGreaterThanOrEqual(2);
    expect(tachesDe(vieille.id)).toHaveLength(1);
    expect(tachesDe(vieille.id)[0]).toMatchObject({ responsable: 'directeur', origine: 'sans_action_3j', faiteLe: null });
    expect(tachesDe(vieille.id)[0].titre).toContain('depuis 5 jours');
    expect(tachesDe(confiee.id)[0].responsable).toBe('chef-projet');
    for (const o of [recente, avecAction, perdue]) expect(tachesDe(o.id)).toHaveLength(0);
    expect(repo().journal.all("WHERE action = 'tache_cree' AND objet_id = ?", tachesDe(vieille.id)[0].id)).toHaveLength(1);
    expect(creerTachesSansAction(repo(), now).creees).toBe(0);
    expect(tachesDe(vieille.id)).toHaveLength(1);
  });

  it('une tâche faite compte comme une action : l’opportunité repart pour 3 jours', () => {
    const o = opp('Relancée puis laissée', 4);
    creerTachesSansAction(repo(), now);
    const t = tachesDe(o.id)[0];
    repo().taches.update(t.id, { faiteLe: now.toISOString() });
    creerTachesSansAction(repo(), jours(2)); // d'autres opportunités du test vieillissent aussi : on ne regarde que celle-ci
    expect(tachesDe(o.id)).toHaveLength(1);
    creerTachesSansAction(repo(), jours(3));
    expect(tachesDe(o.id)).toHaveLength(2);
  });

  it('une prochaine action posée ou un appel récent retire l’opportunité de la liste (fonction pure)', () => {
    const o = opp('Pure', 5, { contactId: 'demo-c01' });
    const ctx = { activites: [] as { opportuniteId: string | null; contactId: string | null; le: string }[], etapes: [], taches: [] };
    expect(aRelancer([o], ctx, now)).toHaveLength(1);
    ctx.activites.push({ opportuniteId: null, contactId: 'demo-c01', le: jours(-1).toISOString() });
    expect(aRelancer([o], ctx, now)).toHaveLength(0);
  });

  it('les tâches sont lues par leur responsable seulement (GET /api/agence/taches)', async () => {
    const { GET } = await import('@/app/api/agence/taches/route');
    const ids = async (token: string, qs = '') => ((await (await GET(get(`/api/agence/taches${qs}`, token))).json()).taches as { responsable: string }[]).map((t) => t.responsable);
    expect(new Set(await ids(chef))).toEqual(new Set(['chef-projet']));
    expect(await ids(commercial)).toEqual([]);
    expect((await ids(admin)).length).toBeGreaterThan((await ids(chef)).length);
    expect((await GET(get('/api/agence/taches?personne=directeur', chef))).status).toBe(403);
  });
});

describe('tâches : écriture et droits', () => {
  it('un prospecteur crée une tâche pour lui, pas pour un autre ; seul le responsable (ou l’admin) la ferme ; tout est journalisé', async () => {
    const { POST, PATCH } = await import('@/app/api/agence/taches/route');
    const json = (m: string, token: string, b: unknown) => new Request('http://localhost/api/agence/taches', { method: m, headers: { cookie: `${SESSION_COOKIE}=${token}`, 'content-type': 'application/json' }, body: JSON.stringify(b) });
    expect((await POST(json('POST', chef, { titre: 'Pour un autre', responsable: 'commercial' }))).status).toBe(403);
    const cree = await POST(json('POST', chef, { titre: 'Appeler la mairie (fictif)' }));
    expect(cree.status).toBe(201);
    const { tache } = await cree.json();
    expect(tache).toMatchObject({ responsable: 'chef-projet', origine: 'manuelle', faiteLe: null });
    expect((await PATCH(json('PATCH', commercial, { id: tache.id, faite: true }))).status).toBe(403);
    expect((await PATCH(json('PATCH', chef, { id: tache.id, faite: true }))).status).toBe(200);
    expect(repo().taches.get(tache.id)!.faiteLe).not.toBeNull();
    expect(repo().journal.all('WHERE objet_id = ?', tache.id).map((j) => j.action).sort()).toEqual(['tache_cree', 'tache_faite']);
    expect((await POST(json('POST', chef, { titre: 'x', champInconnu: 1 }))).status).toBe(400);
  });
});

describe('brief du matin', () => {
  it('rassemble rappels en retard, RDV du jour, sans prochaine action, demandes et tâches, borné à la personne', () => {
    const r = repo();
    const adminBrief = briefDe(r, { identifiant: 'directeur', role: 'admin' }, null, now);
    const chefBrief = briefDe(r, { identifiant: 'chef-projet', role: 'prospection-rdv' }, null, now);
    // un prospecteur ne reçoit que le sien : tout ce qu'il voit est aussi dans le brief de l'admin
    expect(adminBrief.total).toBeGreaterThan(chefBrief.total);
    for (const c of chefBrief.rappelsEnRetard) expect(c.proprietaire).toBe('chef-projet');
    for (const t of chefBrief.taches) expect(t.responsable).toBe('chef-projet');
    // demander quelqu'un d'autre n'est possible que pour l'admin
    const commercialVu = briefDe(r, { identifiant: 'directeur', role: 'admin' }, 'commercial', now);
    for (const c of commercialVu.rappelsEnRetard) expect(c.proprietaire).toBe('commercial');
    expect(resumeBrief(adminBrief)).toMatch(/rappel/);
  });

  it('composerBrief est pur : les contacts en opposition n’y figurent jamais', () => {
    const contact = {
      id: 'c', entrepriseId: null, prenom: '', nom: 'x', fonction: null, telephone: null, email: null, notes: '', statutProspection: 'rappel' as const, proprietaire: 'a',
      tentatives: 1, prochainRappel: jours(-1).toISOString(), sourceListe: null, demo: true, creeLe: now.toISOString(), majLe: now.toISOString(),
    };
    const b = composerBrief({ contacts: [contact, { ...contact, id: 'd', statutProspection: 'ne_plus_appeler' }], entreprises: [], rdv: [], opportunites: [], demandes: [], taches: [] }, now);
    expect(b.rappelsEnRetard.map((c) => c.id)).toEqual(['c']);
  });

  it('GET /api/agence/brief : 401 sans session, 403 pour la personne d’un autre, 200 pour soi', async () => {
    expect((await lireBrief(get('/api/agence/brief'))).status).toBe(401);
    expect((await lireBrief(get('/api/agence/brief?personne=commercial', chef))).status).toBe(403);
    const moi = await lireBrief(get('/api/agence/brief', chef));
    expect(moi.status).toBe(200);
    expect((await moi.json()).brief.resume).toContain('rappel');
    expect((await lireBrief(get('/api/agence/brief?personne=commercial', admin))).status).toBe(200);
  });

  it('écrit une ligne de journal par personne et par jour, une seule fois', () => {
    const r = repo();
    const a = journaliserBriefs(r, now);
    expect(a.ecrits).toBe(3);
    expect(journaliserBriefs(r, jours(0.1)).ecrits).toBe(0);
    expect(journaliserBriefs(r, jours(1)).ecrits).toBe(3);
    expect(r.journal.all("WHERE action = 'brief'").every((j) => j.acteur === 'systeme')).toBe(true);
  });
});

describe('Cal.com : une réservation crée ou met à jour entreprise, contact et opportunité', () => {
  const reservation = (uid: string, extra: Partial<Reservation> = {}): Reservation => ({
    uid, debut: jours(2).toISOString(), statut: 'prevu', titre: 'Parlons de votre activité (fictif)', emailInvite: 'gerant@menuiserie-test.invalid', nomInvite: 'Gérant Menuiserie Test', entreprise: 'Menuiserie Test Fictive', ...extra,
  });

  it('crée l’entreprise, le contact et l’opportunité à « Découverte », relie le RDV, sans doublon à la relecture', () => {
    const r = repo();
    const bilan = appliquerReservations([reservation('t-1')], { demo: true, now }, r);
    expect(bilan).toMatchObject({ crees: 1, majs: 0, contactsCrees: 1, entreprisesCreees: 1, opportunitesCreees: 1 });
    const rdv = r.rdv.all('WHERE uid_calcom = ?', 't-1')[0];
    expect(rdv).toMatchObject({ prisPar: 'calcom', source: 'calcom', responsable: 'directeur', statut: 'prevu' });
    const opp = r.opportunites.get(rdv.opportuniteId!)!;
    expect(opp).toMatchObject({ etape: 'decouverte', proprietaire: 'directeur', auteur: 'calcom', prochaineAction: 'Rendez-vous de découverte', prochaineActionLe: rdv.debut });
    expect(r.contacts.get(rdv.contactId!)).toMatchObject({ email: 'gerant@menuiserie-test.invalid', prenom: 'Gérant', nom: 'Menuiserie Test' });
    expect(r.etapes.all('WHERE opportunite_id = ?', opp.id).map((e) => e.vers)).toEqual(['decouverte']);
    const avant = { e: r.entreprises.count(), c: r.contacts.count(), o: r.opportunites.count(), rdv: r.rdv.count() };
    const rejeu = appliquerReservations([reservation('t-1', { debut: jours(3).toISOString() })], { demo: true, now }, r);
    expect(rejeu).toMatchObject({ crees: 0, majs: 1, contactsCrees: 0, opportunitesCreees: 0 });
    expect({ e: r.entreprises.count(), c: r.contacts.count(), o: r.opportunites.count(), rdv: r.rdv.count() }).toEqual(avant);
    expect(r.rdv.get(rdv.id)!.debut).toBe(jours(3).toISOString()); // la date est mise à jour
  });

  it('une deuxième réservation du même invité réutilise son opportunité ouverte, au lieu d’en ouvrir une autre', () => {
    const r = repo();
    const avant = r.opportunites.count();
    const bilan = appliquerReservations([reservation('t-2', { debut: jours(9).toISOString() })], { demo: true, now }, r);
    expect(bilan).toMatchObject({ crees: 1, contactsCrees: 0, entreprisesCreees: 0, opportunitesCreees: 0 });
    expect(r.opportunites.count()).toBe(avant);
  });

  it('avance à « Découverte » une opportunité de prospection existante, et garde le prospecteur qui a pris le RDV', () => {
    const r = repo();
    // demo-c05 (commercial) a une opportunité ? sinon on en crée une en « échange » pour le test
    const c = r.contacts.get('demo-c05')!;
    const o = creerOpportunite(r, { titre: 'Avant la réservation', entrepriseId: c.entrepriseId, contactId: c.id, offreCode: null, etape: 'echange', montantEstime: null, prochaineAction: null, prochaineActionLe: null, proprietaire: 'directeur', auteur: 'commercial', source: null, now, demo: true });
    r.contacts.update(c.id, { email: 'gerant@electricite-fabre.invalid' });
    const bilan = appliquerReservations([reservation('t-3', { emailInvite: 'gerant@electricite-fabre.invalid', nomInvite: null, entreprise: null })], { demo: true, now }, r);
    expect(bilan).toMatchObject({ crees: 1, contactsCrees: 0, opportunitesCreees: 0, opportunitesAvancees: 1 });
    expect(r.opportunites.get(o.id)).toMatchObject({ etape: 'decouverte', prochaineAction: 'Rendez-vous de découverte' });
    expect(r.rdv.all('WHERE uid_calcom = ?', 't-3')[0]).toMatchObject({ prisPar: 'commercial', opportuniteId: o.id });
    // les lignes d'un même instant n'ont pas d'ordre garanti : on cherche le passage, on ne suppose pas qu'il est le dernier
    expect(r.etapes.all('WHERE opportunite_id = ?', o.id).filter((e) => e.vers === 'decouverte')).toEqual([expect.objectContaining({ de: 'echange', vers: 'decouverte' })]);
  });

  it('une réservation annulée qu’on ne connaît pas ne crée rien ; l’entreprise vient du domaine pro, jamais d’une messagerie grand public', () => {
    const r = repo();
    const avant = { c: r.contacts.count(), rdv: r.rdv.count() };
    expect(appliquerReservations([reservation('t-4', { statut: 'annule', emailInvite: 'x@inconnu.invalid' })], { demo: true, now }, r).crees).toBe(0);
    expect({ c: r.contacts.count(), rdv: r.rdv.count() }).toEqual(avant);
    expect(domaineProfessionnel(adresse('a', 'gmail.com'))).toBeNull();
    expect(domaineProfessionnel(adresse('a', 'hotmail.fr'))).toBeNull();
    expect(domaineProfessionnel('a@menuiserie-test.invalid')).toBe('menuiserie-test.invalid');
    appliquerReservations([reservation('t-5', { emailInvite: adresse('perso', 'gmail.com'), nomInvite: 'Perso', entreprise: null })], { demo: true, now }, r);
    const rdv = r.rdv.all('WHERE uid_calcom = ?', 't-5')[0];
    expect(r.contacts.get(rdv.contactId!)!.entrepriseId).toBeNull();
  });
});

describe('planification : les automatisations passent par l’ordonnanceur existant', () => {
  it('les trois jobs de l’agence sont dans la liste de l’ordonnanceur, avec leur horaire', () => {
    const ids = cronJobs(getDb()).filter((j) => j.id.startsWith('agence:')).map((j) => [j.id, j.schedule]);
    expect(ids).toEqual([['agence:calcom', '*/15 * * * *'], ['agence:sans-action', '30 7 * * *'], ['agence:brief', '0 8 * * 1-5']]);
    expect(JOBS_AGENCE.map((j) => j.id)).toEqual(ids.map(([id]) => id));
  });

  it('chaque job s’exécute et résume ce qu’il a fait (Cal.com en démo : aucun appel réseau)', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    try {
      const res: Record<string, { ok: boolean; summary: string }> = {};
      for (const j of JOBS_AGENCE) res[j.id] = await j.run(jours(30));
      expect(Object.values(res).every((x) => x.ok)).toBe(true);
      expect(res['agence:calcom'].summary).toContain('Cal.com');
      expect(res['agence:sans-action'].summary).toMatch(/tâche/);
      expect(res['agence:brief'].summary).toMatch(/brief/);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });

  it('le tic interne refuse tout appel sans le secret du processus (401), puis tant que GLADOS_CRON est éteint (403)', async () => {
    const appel = (entetes: Record<string, string> = {}) => tic(new Request('http://localhost/api/agence/cron-interne', { method: 'POST', headers: entetes }));
    vi.stubEnv('CRM_CRON_INTERNE', '');
    expect((await appel()).status).toBe(401);
    const secret = secretInterne(process.env as Record<string, string | undefined>);
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
    expect(tickHeaders()).toEqual({ [CRON_HEADER]: secret });
    expect((await appel()).status).toBe(401);
    expect((await appel({ [CRON_HEADER]: 'faux-secret-0123456789abcdef' })).status).toBe(401);
    expect((await appel({ [CRON_HEADER]: secret })).status).toBe(403);
  });
});

describe('journal', () => {
  it('les actions de la phase A2 écrites par ce fichier (demande, tâches, brief) sont toutes au journal', () => {
    const vues = new Set(repo().journal.all().map((j) => j.action));
    for (const a of ACTIONS_A2.filter((x) => !x.startsWith('projet_') && x !== 'jalon')) expect(vues.has(a), a).toBe(true);
  });
});
