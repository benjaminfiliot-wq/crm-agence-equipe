import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GET as lireActivites, POST as ecrireNote } from '@/app/api/agence/activites/route';
import { GET as lireAppels, POST as appeler } from '@/app/api/agence/appels/route';
import { POST as attribuer } from '@/app/api/agence/attributions/route';
import { POST as calcom } from '@/app/api/agence/calcom/route';
import { GET as lireContacts, PATCH as majContact, POST as creerContact } from '@/app/api/agence/contacts/route';
import { GET as lireEquipe } from '@/app/api/agence/equipe/route';
import { GET as lireEntreprises, PATCH as majEntreprise, POST as creerEntreprise } from '@/app/api/agence/entreprises/route';
import { GET as lireJournal } from '@/app/api/agence/journal/route';
import { GET as lireOpps, PATCH as majOpp, POST as creerOpp } from '@/app/api/agence/opportunites/route';
import { GET as lireRdv, PATCH as majRdv, POST as creerRdv } from '@/app/api/agence/rdv/route';
import { POST as changerMdp } from '@/app/api/compte/mot-de-passe/route';
import { SESSION_COOKIE } from '@/lib/auth-gate';
import { changerMotDePasse, creerCompte, fermerComptes } from '@/lib/comptes';
import { getDb } from '@/lib/data';
import { seedAgenceDemo } from '@/lib/demo/agence';
import { ACTIONS_A2, ACTIONS_JOURNAL } from '@/lib/agence/referentiel';

/**
 * Variante d'équipe (M3) : chaque lecture est bornée à la personne connectée côté serveur, chaque écriture porte
 * son auteur et son responsable et laisse une ligne au journal, l'admin réattribue, les doublons sont refusés.
 * Comptes et données fictifs, base en mémoire.
 */
const now = new Date('2026-12-07T16:00:00Z');
const mdp = 'Mot de passe fictif pour Vitest';
let admin: string;
let chef: string;
let commercial: string;

type Corps = Record<string, unknown>;
function req(path: string, token?: string, methode = 'GET', data?: Corps) {
  const headers = new Headers();
  if (token) headers.set('cookie', `${SESSION_COOKIE}=${token}`);
  if (data) headers.set('content-type', 'application/json');
  return new Request(`http://localhost${path}`, { method: methode, headers, ...(data ? { body: JSON.stringify(data) } : {}) });
}
const json = async (p: Promise<Response>) => {
  const r = await p;
  return { status: r.status, body: (await r.json()) as Record<string, any> };
};
const repo = () => getDb().agence;
const journalDe = (acteur: string) => repo().journal.all('WHERE acteur = ?', acteur);

beforeAll(() => {
  vi.stubEnv('GLADOS_DB', ':memory:');
  vi.stubEnv('CRM_COMPTES_DB', ':memory:');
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

describe('lectures bornées côté serveur : Mes appels, Mes RDV, Mes clients', () => {
  it('chacun ne reçoit que ses contacts, l’admin voit tout et peut filtrer par personne', async () => {
    const l = (await json(lireContacts(req('/api/agence/contacts', chef)))).body.contacts as { proprietaire: string }[];
    const n = (await json(lireContacts(req('/api/agence/contacts', commercial)))).body.contacts as { proprietaire: string }[];
    const tous = (await json(lireContacts(req('/api/agence/contacts', admin)))).body.contacts as { proprietaire: string }[];
    expect(l.length).toBeGreaterThan(0);
    expect(l.every((c) => c.proprietaire === 'chef-projet')).toBe(true);
    expect(n.every((c) => c.proprietaire === 'commercial')).toBe(true);
    expect(tous.length).toBe(repo().contacts.count());
    expect(tous.length).toBeGreaterThan(l.length + n.length - 1);
    const filtre = (await json(lireContacts(req('/api/agence/contacts?personne=commercial', admin)))).body.contacts as { proprietaire: string }[];
    expect(filtre.length).toBe(n.length);
    expect(filtre.every((c) => c.proprietaire === 'commercial')).toBe(true);
  });

  it('demander les données d’un autre est refusé (403), demander les siennes passe', async () => {
    const routes = [
      [lireContacts, 'contacts'], [lireEntreprises, 'entreprises'], [lireOpps, 'opportunites'], [lireRdv, 'rdv'], [lireActivites, 'activites'],
      [lireAppels, 'appels'], [lireJournal, 'journal'],
    ] as const;
    for (const [route, nom] of routes) {
      expect((await json(route(req(`/api/agence/${nom}?personne=commercial`, chef)))).status, nom).toBe(403);
      expect((await json(route(req(`/api/agence/${nom}?personne=chef-projet`, chef)))).status, nom).toBe(200);
    }
  });

  it('opportunités : auteur ou responsable, montant estimé retiré pour le prospecteur', async () => {
    const l = (await json(lireOpps(req('/api/agence/opportunites', chef)))).body.opportunites as { auteur: string; proprietaire: string; montantEstime: number | null }[];
    expect(l.length).toBeGreaterThan(0);
    expect(l.every((o) => o.auteur === 'chef-projet' || o.proprietaire === 'chef-projet')).toBe(true);
    expect(l.every((o) => o.montantEstime === null)).toBe(true);
    const a = (await json(lireOpps(req('/api/agence/opportunites', admin)))).body.opportunites as { montantEstime: number | null }[];
    expect(a.some((o) => o.montantEstime != null)).toBe(true);
    expect(a.length).toBeGreaterThan(l.length);
  });

  it('RDV : ceux qu’on a pris ou qu’on tient ; appels et activités : auteur ou responsable ; journal : ses propres lignes', async () => {
    const rdv = (await json(lireRdv(req('/api/agence/rdv', chef)))).body.rdv as { prisPar: string; responsable: string }[];
    expect(rdv.length).toBeGreaterThan(0);
    expect(rdv.every((r) => r.prisPar === 'chef-projet' || r.responsable === 'chef-projet')).toBe(true);
    expect((await json(lireRdv(req('/api/agence/rdv', admin)))).body.rdv.length).toBe(repo().rdv.count());
    const appels = (await json(lireAppels(req('/api/agence/appels', commercial)))).body.appels as { type: string; auteur: string; responsable: string }[];
    expect(appels.length).toBeGreaterThan(0);
    expect(appels.every((a) => a.type === 'appel' && (a.auteur === 'commercial' || a.responsable === 'commercial'))).toBe(true);
    const act = (await json(lireActivites(req('/api/agence/activites', commercial)))).body.activites as { auteur: string; responsable: string }[];
    expect(act.every((a) => a.auteur === 'commercial' || a.responsable === 'commercial')).toBe(true);
    const j = (await json(lireJournal(req('/api/agence/journal?limite=500', chef)))).body;
    expect(j.journal.length).toBeGreaterThan(0);
    expect(j.journal.every((x: { acteur: string }) => x.acteur === 'chef-projet')).toBe(true);
    expect((await json(lireJournal(req('/api/agence/journal?limite=500', admin)))).body.total).toBe(repo().journal.count());
  });

  it('l’annuaire dit qui a déjà appelé une entreprise sans révéler ses coordonnées aux autres', async () => {
    const { body } = await json(lireEntreprises(req('/api/agence/entreprises?annuaire=1', commercial)));
    const toutes = body.entreprises as { id: string; restreint: boolean; telephone?: string; proprietaire: string; dernierAppel: { par: string } | null }[];
    expect(toutes.length).toBe(repo().entreprises.count());
    const etrangere = toutes.find((e) => e.proprietaire === 'chef-projet')!;
    expect(etrangere.restreint).toBe(true);
    expect('telephone' in etrangere).toBe(false);
    expect(toutes.find((e) => e.id === 'demo-e14')!.dernierAppel).toMatchObject({ par: 'chef-projet' });
    const propre = toutes.find((e) => e.proprietaire === 'commercial')!;
    expect(propre.restreint).toBe(false);
    expect(propre.telephone).toBeTruthy();
    const mes = (await json(lireEntreprises(req('/api/agence/entreprises', commercial)))).body.entreprises as { proprietaire: string }[];
    expect(mes.every((e) => e.proprietaire === 'commercial')).toBe(true);
  });
});

describe('attribution : un prospect, un prospecteur', () => {
  it('un prospecteur ne touche pas aux prospects d’un autre et ne réattribue pas', async () => {
    const etranger = 'demo-c05'; // contact du commercial
    expect((await json(appeler(req('/api/agence/appels', chef, 'POST', { contactId: etranger, resultat: 'echange' })))).status).toBe(403);
    expect((await json(majContact(req('/api/agence/contacts', chef, 'PATCH', { id: etranger, notes: 'x' })))).status).toBe(403);
    expect((await json(majEntreprise(req('/api/agence/entreprises', chef, 'PATCH', { id: 'demo-e04', notes: 'x' })))).status).toBe(403);
    expect((await json(majContact(req('/api/agence/contacts', chef, 'PATCH', { id: 'demo-c02', proprietaire: 'commercial' })))).status).toBe(403);
    expect((await json(ecrireNote(req('/api/agence/activites', chef, 'POST', { contactId: etranger, notes: 'x' })))).status).toBe(403);
    expect((await json(creerRdv(req('/api/agence/rdv', chef, 'POST', { contactId: etranger, debut: '2026-12-20T09:00:00Z' })))).status).toBe(403);
    expect((await json(attribuer(req('/api/agence/attributions', chef, 'POST', { objet: 'contact', ids: ['demo-c02'], proprietaire: 'commercial' })))).status).toBe(403);
    expect((await json(lireEquipe(req('/api/agence/equipe', chef)))).status).toBe(403);
    expect(repo().contacts.get('demo-c02')!.proprietaire).toBe('chef-projet');
  });

  it('l’admin réattribue : l’entreprise emmène ses contacts, le journal le dit, les droits suivent', async () => {
    const avant = repo().contacts.get('demo-c05')!;
    expect(avant.proprietaire).toBe('commercial');
    const refus = await json(attribuer(req('/api/agence/attributions', admin, 'POST', { objet: 'entreprise', ids: ['demo-e04'], proprietaire: 'inconnu' })));
    expect(refus.status).toBe(400);
    const res = await json(attribuer(req('/api/agence/attributions', admin, 'POST', { objet: 'entreprise', ids: ['demo-e04'], proprietaire: 'chef-projet' })));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ modifies: 1, contacts: 1 });
    expect(repo().entreprises.get('demo-e04')!.proprietaire).toBe('chef-projet');
    expect(repo().contacts.get('demo-c05')!.proprietaire).toBe('chef-projet');
    const ligne = repo().journal.all("WHERE action = 'attribution'")[0];
    expect(ligne).toMatchObject({ acteur: 'directeur', objetType: 'entreprise', objetId: 'demo-e04' });
    expect(ligne.resume).toContain('commercial → chef-projet');
    expect((await json(appeler(req('/api/agence/appels', commercial, 'POST', { contactId: 'demo-c05', resultat: 'echange' })))).status).toBe(403);
    expect((await json(appeler(req('/api/agence/appels', chef, 'POST', { contactId: 'demo-c05', resultat: 'echange' })))).status).toBe(201);
    const equipe = (await json(lireEquipe(req('/api/agence/equipe', admin)))).body.equipe as { identifiant: string; contacts: number }[];
    expect(equipe.map((e) => e.identifiant).sort()).toEqual(['chef-projet', 'commercial', 'directeur']);
  });
});

describe('pas de doublon d’appel', () => {
  it('une entreprise déjà connue est refusée, avec qui l’a et qui l’a appelée', async () => {
    const { status, body } = await json(creerEntreprise(req('/api/agence/entreprises', commercial, 'POST', { nom: 'distribution royer', ville: 'Mâcon' })));
    expect(status).toBe(409);
    expect(body.doublon).toMatchObject({ type: 'entreprise', id: 'demo-e14', proprietaire: 'chef-projet', dernierAppelPar: 'chef-projet' });
    const parTel = await json(creerEntreprise(req('/api/agence/entreprises', commercial, 'POST', { nom: 'Nom tout différent', telephone: repo().entreprises.get('demo-e14')!.telephone })));
    expect(parTel.status).toBe(409);
  });

  it('un contact déjà connu est refusé, quelle que soit la personne qui le saisit', async () => {
    const existant = repo().contacts.get('demo-c13')!; // au commercial
    const parMail = await json(creerContact(req('/api/agence/contacts', chef, 'POST', { nom: 'Autre', email: existant.email })));
    expect(parMail.status).toBe(409);
    expect(parMail.body.doublon).toMatchObject({ id: 'demo-c13', proprietaire: 'commercial' });
    const parNom = await json(creerContact(req('/api/agence/contacts', chef, 'POST', { prenom: existant.prenom, nom: existant.nom, entrepriseId: existant.entrepriseId })));
    expect(parNom.status).toBe(403); // l'entreprise est au commercial : le chef de projet ne peut pas y ajouter de contact
  });
});

describe('journal d’activité : chaque écriture laisse sa ligne, avec son auteur', () => {
  const vues = new Set<string>();
  const dernier = (acteur: string, action: string) => journalDe(acteur).filter((j) => j.action === action).at(-1);

  it('entreprise, contact, note, RDV : créés et modifiés par le commercial', async () => {
    const e = await json(creerEntreprise(req('/api/agence/entreprises', commercial, 'POST', { nom: 'Entreprise de test fictive', ville: 'Ville fictive' })));
    expect(e.status).toBe(201);
    expect(e.body.entreprise).toMatchObject({ proprietaire: 'commercial' });
    const eid = e.body.entreprise.id as string;
    expect((await json(majEntreprise(req('/api/agence/entreprises', commercial, 'PATCH', { id: eid, notes: 'une note' })))).status).toBe(200);
    const c = await json(creerContact(req('/api/agence/contacts', commercial, 'POST', { prenom: 'Gérant', nom: 'Entreprise de test (fictive)', entrepriseId: eid, email: 'test@exemple.invalid' })));
    expect(c.status).toBe(201);
    expect(c.body.contact).toMatchObject({ proprietaire: 'commercial' });
    const cid = c.body.contact.id as string;
    expect((await json(majContact(req('/api/agence/contacts', commercial, 'PATCH', { id: cid, fonction: 'Gérant' })))).status).toBe(200);
    const n = await json(ecrireNote(req('/api/agence/activites', commercial, 'POST', { contactId: cid, notes: 'Appel de présentation à prévoir' })));
    expect(n.status).toBe(201);
    expect(n.body.activite).toMatchObject({ auteur: 'commercial', responsable: 'commercial', type: 'note' });
    const r = await json(creerRdv(req('/api/agence/rdv', commercial, 'POST', { contactId: cid, titre: 'Rencontre fictive', debut: '2026-12-15T10:00:00Z' })));
    expect(r.status).toBe(201);
    expect(r.body.rdv).toMatchObject({ prisPar: 'commercial', responsable: 'directeur' });
    expect((await json(majRdv(req('/api/agence/rdv', commercial, 'PATCH', { id: r.body.rdv.id, statut: 'honore' })))).status).toBe(200);
    for (const a of ['entreprise_cree', 'entreprise_maj', 'contact_cree', 'contact_maj', 'note', 'rdv_cree', 'rdv_maj']) {
      expect(dernier('commercial', a), a).toBeTruthy();
      vues.add(a);
    }
  });

  it('opportunité : auteur le commercial, responsable l’admin ; chaque étape laisse sa ligne dans le journal des étapes', async () => {
    const o = await json(creerOpp(req('/api/agence/opportunites', commercial, 'POST', { titre: 'Opportunité de test', contactId: 'demo-c05', etape: 'contact' })));
    expect(o.status).toBe(403); // c05 a été réattribué au chef de projet plus haut
    const c = repo().contacts.all("WHERE nom LIKE 'Entreprise de test%'")[0];
    const cree = await json(creerOpp(req('/api/agence/opportunites', commercial, 'POST', { titre: 'Opportunité de test', contactId: c.id, etape: 'contact' })));
    expect(cree.status).toBe(201);
    expect(cree.body.opportunite).toMatchObject({ auteur: 'commercial', proprietaire: 'directeur' });
    const id = cree.body.opportunite.id as string;
    expect((await json(creerOpp(req('/api/agence/opportunites', commercial, 'POST', { titre: 'Avec montant', montantEstime: 5 })))).status).toBe(403);
    expect((await json(majOpp(req('/api/agence/opportunites', commercial, 'PATCH', { id, etape: 'echange' })))).status).toBe(200);
    expect((await json(majOpp(req('/api/agence/opportunites', commercial, 'PATCH', { id, etape: 'decouverte', prochaineAction: 'Préparer le rendez-vous' })))).status).toBe(200);
    expect(repo().etapes.all('WHERE opportunite_id = ?', id).map((e) => [e.de, e.vers, e.par, e.origine])).toEqual([
      [null, 'contact', 'commercial', 'reel'], ['contact', 'echange', 'commercial', 'reel'], ['echange', 'decouverte', 'commercial', 'reel'],
    ]);
    expect(journalDe('commercial').filter((j) => j.action === 'opportunite_etape' && j.objetId === id)).toHaveLength(2);
    for (const a of ['opportunite_cree', 'opportunite_etape', 'opportunite_maj']) {
      expect(dernier('commercial', a), a).toBeTruthy();
      vues.add(a);
    }
    // une opportunité d'un autre ne se modifie pas
    const autre = repo().opportunites.all().find((x) => x.auteur === 'chef-projet' && x.proprietaire !== 'commercial')!;
    expect((await json(majOpp(req('/api/agence/opportunites', commercial, 'PATCH', { id: autre.id, etape: 'gagne' })))).status).toBe(403);
  });

  it('appel : l’activité garde l’auteur et le responsable ; « RDV pris » crée le RDV, l’opportunité et ses étapes', async () => {
    const res = await json(appeler(req('/api/agence/appels', chef, 'POST', { contactId: 'demo-c12', resultat: 'rdv', rdvDebut: '2026-12-14T09:00:00.000Z' })));
    expect(res.status).toBe(201);
    expect(res.body.activite).toMatchObject({ auteur: 'chef-projet', responsable: 'chef-projet', resultat: 'rdv' });
    expect(res.body.rdv).toMatchObject({ prisPar: 'chef-projet', responsable: 'directeur' });
    const opp = repo().opportunites.get(res.body.rdv.opportuniteId)!;
    expect(opp).toMatchObject({ auteur: 'chef-projet', proprietaire: 'directeur', etape: 'decouverte' });
    expect(repo().etapes.all('WHERE opportunite_id = ?', opp.id).map((e) => e.vers)).toEqual(['decouverte']);
    expect(dernier('chef-projet', 'appel')).toBeTruthy();
    expect(dernier('chef-projet', 'rdv_cree')).toBeTruthy();
    vues.add('appel');
  });

  it('import Cal.com, attribution et mot de passe sont au journal ; toutes les actions du référentiel ont été vues', async () => {
    vi.stubEnv('DEMO_MODE', '1');
    try {
      expect((await json(calcom(req('/api/agence/calcom', admin, 'POST', {})))).status).toBe(200);
    } finally {
      vi.unstubAllEnvs();
      vi.stubEnv('GLADOS_DB', ':memory:');
      vi.stubEnv('CRM_COMPTES_DB', ':memory:');
    }
    expect(dernier('directeur', 'calcom')).toBeTruthy();
    expect(dernier('directeur', 'attribution')).toBeTruthy();
    const neuf = 'Un autre mot de passe fictif';
    const r = await changerMdp(new Request('http://localhost/api/compte/mot-de-passe', {
      method: 'POST', headers: { 'content-type': 'application/json', cookie: `${SESSION_COOKIE}=${chef}` }, body: JSON.stringify({ actuel: mdp, nouveau: neuf }),
    }));
    expect(r.status).toBe(200);
    expect(dernier('chef-projet', 'mot_de_passe')).toBeTruthy();
    for (const a of ['calcom', 'attribution', 'mot_de_passe']) vues.add(a);
    // Les actions de la phase A2 (demandes, tâches, brief, projets, jalons) sont écrites et vérifiées dans tests/automatisations.test.ts
    // et tests/livraison.test.ts, qui contrôlent aussi qu'aucune n'y manque.
    expect([...vues].sort()).toEqual([...ACTIONS_JOURNAL].filter((a) => !ACTIONS_A2.includes(a)).sort());
  });

  it('chaque ligne du journal a un acteur, une date et un résumé', () => {
    const lignes = repo().journal.all();
    expect(lignes.length).toBeGreaterThan(50);
    for (const l of lignes) {
      expect(l.acteur.length).toBeGreaterThan(0);
      expect(Date.parse(l.le)).not.toBeNaN();
      expect(l.resume.length).toBeGreaterThan(0);
    }
  });
});
