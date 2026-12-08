import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GET as lireProjets, PATCH as majProjet, POST as creerProjetRoute } from '@/app/api/agence/projets/route';
import { PATCH as cocher, POST as creerJalonRoute } from '@/app/api/agence/projets/jalons/route';
import { GET as lireVues } from '@/app/api/agence/vues/route';
import { SESSION_COOKIE } from '@/lib/auth-gate';
import { changerMotDePasse, creerCompte, fermerComptes } from '@/lib/comptes';
import { getDb } from '@/lib/data';
import { seedAgenceDemo } from '@/lib/demo/agence';
import { donneesSuivi, projetsVisibles } from '@/lib/agence/livraison';
import { projetEstA } from '@/lib/agence/perimetre';
import { ACTIONS_A2, ETAPES_LIVRAISON } from '@/lib/agence/referentiel';
import { compterVues, FILTRES_SUIVI, VUES_SUIVI } from '@/lib/agence/suivi';

const now = new Date('2026-12-08T09:00:00Z');
const mdp = 'Mot de passe fictif pour Vitest';
let admin: string;
let chef: string;
let commercial: string;
const repo = () => getDb().agence;

function appel(path: string, token: string | undefined, methode: 'GET' | 'POST' | 'PATCH' = 'GET', corps?: unknown) {
  const headers = new Headers();
  if (token) headers.set('cookie', `${SESSION_COOKIE}=${token}`);
  if (corps !== undefined) headers.set('content-type', 'application/json');
  return new Request(`http://localhost${path}`, { method: methode, headers, ...(corps !== undefined ? { body: JSON.stringify(corps) } : {}) });
}
const corps = async (res: Response) => res.json();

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

describe('périmètre des projets (pur)', () => {
  const liens = {
    opportunites: new Map([['o1', { proprietaire: 'directeur', auteur: 'chef-projet' }]]),
    entreprises: new Map([['e1', { proprietaire: 'commercial' }]]),
  };
  it('un projet est à celui de son opportunité (auteur ou responsable) ou de son entreprise ; sans lien, à personne', () => {
    expect(projetEstA({ entrepriseId: null, opportuniteId: 'o1' }, 'chef-projet', liens)).toBe(true);
    expect(projetEstA({ entrepriseId: null, opportuniteId: 'o1' }, 'directeur', liens)).toBe(true);
    expect(projetEstA({ entrepriseId: 'e1', opportuniteId: null }, 'commercial', liens)).toBe(true);
    expect(projetEstA({ entrepriseId: 'e1', opportuniteId: null }, 'chef-projet', liens)).toBe(false);
    expect(projetEstA({ entrepriseId: null, opportuniteId: null }, 'commercial', liens)).toBe(false);
  });
});

describe('le démo livre un journal des étapes pour chaque projet', () => {
  it('chaque projet part de « Prérequis » et la dernière ligne est son étape actuelle', () => {
    for (const p of repo().projets.all()) {
      const lignes = repo().etapesProjet.all('WHERE projet_id = ?', p.id);
      expect(lignes[0], p.id).toMatchObject({ de: null, vers: 'prerequis' });
      expect(lignes.at(-1)!.vers, p.id).toBe(p.etape);
    }
  });
});

describe('GET /api/agence/projets : un tableau par étape, borné au périmètre', () => {
  const noms = async (token: string, qs = '') => ((await corps(await lireProjets(appel(`/api/agence/projets${qs}`, token)))).projets as { id: string }[]).map((p) => p.id).sort();

  it('401 sans session ; un prospecteur ne voit que les projets de ses dossiers ; l’admin voit tout', async () => {
    expect((await lireProjets(appel('/api/agence/projets', undefined))).status).toBe(401);
    expect(await noms(chef)).toEqual(['demo-p01']); // l'entreprise du projet 1 est au chef de projet
    expect(await noms(commercial)).toEqual(['demo-p02']);
    expect(await noms(admin)).toEqual(['demo-p01', 'demo-p02']);
    expect(await noms(admin, '?personne=commercial')).toEqual(['demo-p02']);
    expect((await lireProjets(appel('/api/agence/projets?personne=commercial', chef))).status).toBe(403);
  });

  it('les jalons, incidents et étapes suivent les projets visibles', async () => {
    const b = await corps(await lireProjets(appel('/api/agence/projets', commercial)));
    expect(b.jalons.every((j: { projetId: string }) => j.projetId === 'demo-p02')).toBe(true);
    expect(b.incidents.every((i: { projetId: string }) => i.projetId === 'demo-p02')).toBe(true);
    expect(b.etapes.every((e: { projetId: string }) => e.projetId === 'demo-p02')).toBe(true);
    expect(b.etapes.length).toBeGreaterThan(0);
  });
});

describe('écritures sur les projets : l’admin seulement, avec journal', () => {
  it('un prospecteur reçoit 403 sur chaque écriture et rien ne change', async () => {
    const avant = JSON.stringify(repo().projets.all());
    expect((await creerProjetRoute(appel('/api/agence/projets', chef, 'POST', { nom: 'Projet pirate' }))).status).toBe(403);
    expect((await majProjet(appel('/api/agence/projets', chef, 'PATCH', { id: 'demo-p01', etape: 'production' }))).status).toBe(403);
    expect((await creerJalonRoute(appel('/api/agence/projets/jalons', chef, 'POST', { projetId: 'demo-p01', titre: 'x' }))).status).toBe(403);
    expect((await cocher(appel('/api/agence/projets/jalons', chef, 'PATCH', { id: 'demo-j02', fait: true }))).status).toBe(403);
    expect(JSON.stringify(repo().projets.all())).toBe(avant);
  });

  it('401 sans session', async () => {
    expect((await majProjet(appel('/api/agence/projets', undefined, 'PATCH', { id: 'demo-p01', etape: 'tests' }))).status).toBe(401);
  });

  it('crée un projet à « Prérequis », puis chaque changement d’étape laisse une ligne du journal des étapes et du journal d’activité', async () => {
    const res = await creerProjetRoute(appel('/api/agence/projets', admin, 'POST', { nom: 'Projet de test (fictif)', entrepriseId: 'demo-e04', opportuniteId: null }));
    expect(res.status).toBe(201);
    const { projet } = await corps(res);
    expect(projet).toMatchObject({ etape: 'prerequis', bloque: false });
    for (const vers of ['plan', 'prototype']) {
      const r = await majProjet(appel('/api/agence/projets', admin, 'PATCH', { id: projet.id, etape: vers }));
      expect(r.status).toBe(200);
    }
    expect(repo().etapesProjet.all('WHERE projet_id = ?', projet.id).map((e) => `${e.de ?? '∅'}>${e.vers}`)).toEqual(['∅>prerequis', 'prerequis>plan', 'plan>prototype']);
    expect(repo().etapesProjet.all('WHERE projet_id = ?', projet.id).every((e) => e.par === 'directeur')).toBe(true);
    expect(repo().journal.all('WHERE objet_id = ?', projet.id).map((j) => j.action).sort()).toEqual(['projet_cree', 'projet_etape', 'projet_etape']);
    // re-demander la même étape ne fait rien
    await majProjet(appel('/api/agence/projets', admin, 'PATCH', { id: projet.id, etape: 'prototype' }));
    expect(repo().etapesProjet.all('WHERE projet_id = ?', projet.id)).toHaveLength(3);
  });

  it('le blocage demande son motif (400), se pose et se lève avec journal ; une étape inconnue ou un champ inattendu sont refusés', async () => {
    const id = 'demo-p01';
    expect((await majProjet(appel('/api/agence/projets', admin, 'PATCH', { id, bloque: true }))).status).toBe(400);
    expect((await majProjet(appel('/api/agence/projets', admin, 'PATCH', { id, bloque: true, motifBlocage: 'Accès client manquant' }))).status).toBe(200);
    expect(repo().projets.get(id)).toMatchObject({ bloque: true, motifBlocage: 'Accès client manquant' });
    expect((await majProjet(appel('/api/agence/projets', admin, 'PATCH', { id, bloque: false }))).status).toBe(200);
    expect(repo().projets.get(id)).toMatchObject({ bloque: false, motifBlocage: null });
    expect(repo().journal.all("WHERE action = 'projet_maj' AND objet_id = ?", id)).toHaveLength(2);
    expect((await majProjet(appel('/api/agence/projets', admin, 'PATCH', { id, etape: 'lune' }))).status).toBe(400);
    expect((await majProjet(appel('/api/agence/projets', admin, 'PATCH', { id, nom: 'autre' }))).status).toBe(400);
    expect((await majProjet(appel('/api/agence/projets', admin, 'PATCH', { id: 'inconnu', etape: 'plan' }))).status).toBe(404);
  });

  it('les jalons : ajout, coche et décoche sont au journal', async () => {
    const res = await creerJalonRoute(appel('/api/agence/projets/jalons', admin, 'POST', { projetId: 'demo-p01', titre: 'Jalon de test', echeance: null }));
    expect(res.status).toBe(201);
    const { jalon } = await corps(res);
    expect((await cocher(appel('/api/agence/projets/jalons', admin, 'PATCH', { id: jalon.id, fait: true }))).status).toBe(200);
    expect(repo().jalons.get(jalon.id)!.fait).toBe(true);
    expect(repo().journal.all("WHERE action = 'jalon' AND objet_id = ?", jalon.id)).toHaveLength(2); // création + coche
    expect((await creerJalonRoute(appel('/api/agence/projets/jalons', admin, 'POST', { projetId: 'inconnu', titre: 'x' }))).status).toBe(404);
  });

  it('les étapes proposées sont exactement celles de la mission (prérequis → … → maintenance ou transfert)', () => {
    expect([...ETAPES_LIVRAISON]).toEqual(['prerequis', 'plan', 'prototype', 'tests', 'recette', 'production', 'stabilisation', 'maintenance', 'transfert']);
  });
});

describe('les six vues de suivi, filtrées par le périmètre du rôle', () => {
  it('chaque vue est une fonction des lignes : sans action, réponses, devis, paiements, projets bloqués, incidents', () => {
    const d = donneesSuivi(repo(), { identifiant: 'directeur', role: 'admin' });
    expect(VUES_SUIVI.map((v) => v.label)).toEqual(['Sans prochaine action', 'Réponses non traitées', 'Devis en attente', 'Paiements à vérifier', 'Projets bloqués', 'Incidents ouverts']);
    const c = compterVues(d);
    expect(c['paiements']).toBe(repo().paiements.all().filter((p) => p.aVerifier).length);
    expect(c['incidents']).toBe(repo().incidents.all().filter((i) => !i.closLe).length);
    expect(c['devis']).toBe(repo().opportunites.all().filter((o) => o.etape === 'proposition').length);
    expect(FILTRES_SUIVI['sans-action'](d).length).toBeGreaterThan(0);
    for (const o of FILTRES_SUIVI['sans-action'](d) as { etape: string; prochaineAction: string | null }[]) {
      expect(['gagne', 'perdu', 'pas_maintenant']).not.toContain(o.etape);
      expect(o.prochaineAction).toBeFalsy();
    }
  });

  it('un prospecteur n’a ni paiements ni projets des autres ; l’admin peut regarder une personne', () => {
    const chefD = donneesSuivi(repo(), { identifiant: 'chef-projet', role: 'prospection-rdv' });
    expect(chefD.paiements).toEqual([]);
    expect(chefD.projets.map((p) => p.id)).toEqual(['demo-p01']);
    for (const o of chefD.opportunites) expect(o.proprietaire === 'chef-projet' || o.auteur === 'chef-projet').toBe(true);
    // « Prospection et RDV » ne peut pas se faire passer pour un autre (le paramètre est ignoré au profit de soi)
    expect(donneesSuivi(repo(), { identifiant: 'chef-projet', role: 'prospection-rdv' }, 'commercial').projets.map((p) => p.id)).toEqual(['demo-p01']);
    expect(donneesSuivi(repo(), { identifiant: 'directeur', role: 'admin' }, 'commercial').projets.map((p) => p.id)).toContain('demo-p02');
    expect(donneesSuivi(repo(), { identifiant: 'directeur', role: 'admin' }, 'commercial').projets.map((p) => p.id)).not.toContain('demo-p01');
    expect(projetsVisibles(repo(), { identifiant: 'directeur', role: 'admin' }).projets).toHaveLength(repo().projets.count());
  });

  it('GET /api/agence/vues : 401 sans session, compteurs par rôle, 403 sur « paiements » pour un prospecteur', async () => {
    expect((await lireVues(appel('/api/agence/vues', undefined))).status).toBe(401);
    const compteursAdmin = (await corps(await lireVues(appel('/api/agence/vues', admin)))).compteurs;
    expect(Object.keys(compteursAdmin).sort()).toEqual(VUES_SUIVI.map((v) => v.id).sort());
    const compteursChef = (await corps(await lireVues(appel('/api/agence/vues', chef)))).compteurs;
    expect(Object.keys(compteursChef)).not.toContain('paiements');
    expect((await lireVues(appel('/api/agence/vues?vue=paiements', chef))).status).toBe(403);
    expect((await lireVues(appel('/api/agence/vues?vue=nimporte', admin))).status).toBe(400);
    const paiements = await corps(await lireVues(appel('/api/agence/vues?vue=paiements', admin)));
    expect(paiements.lignes.length).toBe(compteursAdmin['paiements']);
  });

  it('les lignes d’une vue sont bornées au prospecteur et sans montant estimé', async () => {
    for (const vue of ['sans-action', 'reponses', 'devis']) {
      const b = await corps(await lireVues(appel(`/api/agence/vues?vue=${vue}`, chef)));
      for (const o of b.lignes) {
        expect(o.proprietaire === 'chef-projet' || o.auteur === 'chef-projet', vue).toBe(true);
        expect(o.montantEstime, vue).toBeNull();
      }
    }
    const bloques = await corps(await lireVues(appel('/api/agence/vues?vue=projets-bloques', chef)));
    expect(bloques.lignes).toEqual([]); // le seul projet bloqué est au commercial
    const bloquesCommercial = await corps(await lireVues(appel('/api/agence/vues?vue=projets-bloques', commercial)));
    expect(bloquesCommercial.lignes.map((p: { id: string }) => p.id)).toEqual(['demo-p02']);
    const incidents = await corps(await lireVues(appel('/api/agence/vues?vue=incidents', commercial)));
    expect(incidents.lignes).toHaveLength(1);
    expect((await corps(await lireVues(appel('/api/agence/vues?vue=incidents', chef)))).lignes).toEqual([]);
  });

  it('les actions de la phase A2 écrites par ce fichier sont toutes au journal (projets et jalons)', () => {
    const vues = new Set(repo().journal.all().map((j) => j.action));
    for (const a of ACTIONS_A2.filter((x) => x.startsWith('projet_') || x === 'jalon')) expect(vues.has(a), a).toBe(true);
  });
});
