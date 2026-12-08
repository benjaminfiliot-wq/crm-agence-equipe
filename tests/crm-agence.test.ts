import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GET as finances } from '@/app/api/agence/finances/route';
import { POST as appel } from '@/app/api/agence/appels/route';
import { POST as lireCalcom } from '@/app/api/agence/calcom/route';
import { SESSION_COOKIE } from '@/lib/auth-gate';
import { changerMotDePasse, creerCompte, fermerComptes, ouvrirSession } from '@/lib/comptes';
import { getDb } from '@/lib/data';
import { listeDuJour, rappelsEnRetard } from '@/lib/agence/prospection';
import { seedAgenceDemo } from '@/lib/demo/agence';

const now = new Date('2026-12-07T16:00:00Z');
const motDePasseTest = 'Mot de passe fictif pour Vitest';
let admin: string;
let chef: string;
let initial: string;

function requete(path: string, token?: string, data?: object) {
  const headers = new Headers();
  if (token) headers.set('cookie', `${SESSION_COOKIE}=${token}`);
  if (data) headers.set('content-type', 'application/json');
  return new Request(`http://localhost${path}`, { headers, ...(data ? { method: 'POST', body: JSON.stringify(data) } : {}) });
}

beforeAll(() => {
  vi.stubEnv('GLADOS_DB', ':memory:');
  vi.stubEnv('CRM_COMPTES_DB', ':memory:');
  for (const [identifiant, role] of [['directeur', 'admin'], ['chef-projet', 'prospection-rdv'], ['commercial', 'prospection-rdv']] as const) {
    creerCompte({ identifiant, nom: identifiant, role, motDePasse: motDePasseTest });
  }
  initial = ouvrirSession('commercial');
  admin = changerMotDePasse('directeur', motDePasseTest);
  chef = changerMotDePasse('chef-projet', motDePasseTest);
  seedAgenceDemo(getDb(), now);
});

afterAll(() => {
  fermerComptes();
  getDb().close();
  vi.unstubAllEnvs();
});

describe('CRM agence', () => {
  it('protège les finances dans le handler même sans middleware', async () => {
    const path = '/api/agence/finances';
    expect((await finances(requete(path))).status).toBe(401);
    expect((await finances(requete(path, chef))).status).toBe(403);
    const autorise = await finances(requete(path, admin));
    expect(autorise.status).toBe(200);
    expect((await autorise.json()).paiements).toHaveLength(4);
  });

  it('bloque une écriture avant le changement du mot de passe initial', async () => {
    expect((await appel(requete('/api/agence/appels', initial, { contactId: 'demo-c05', resultat: 'echange' }))).status).toBe(403);
  });

  it('sépare les listes d’appels par propriétaire et exclut les deux formes d’opposition', () => {
    const r = getDb().agence;
    const entreprises = r.entreprises.all();
    expect(r.entreprises.all()).toHaveLength(20);
    expect(r.projets.all()).toHaveLength(2);
    expect([...entreprises, ...r.contacts.all(), ...r.rdv.all(), ...r.paiements.all()].every((x) => x.demo)).toBe(true);
    r.contacts.update('demo-c09', { statutProspection: 'rappel', prochainRappel: new Date(now.getTime() - 1000).toISOString() });
    const contacts = r.contacts.all();
    const ids = listeDuJour(contacts, entreprises, 'chef-projet', now).map(({ contact }) => contact.id);
    expect(ids).toEqual(expect.arrayContaining(['demo-c02', 'demo-c03']));
    for (const interdit of ['demo-c05', 'demo-c09', 'demo-c10', 'demo-c19']) expect(ids).not.toContain(interdit);
    expect(rappelsEnRetard(contacts, entreprises, now).map((c) => c.id)).not.toContain('demo-c09');
  });

  it('persiste le résultat d’appel et le rappel et refuse un appel sur opposition', async () => {
    const path = '/api/agence/appels';
    const r = getDb().agence;
    const refus = await appel(requete(path, chef, { contactId: 'demo-c10', resultat: 'echange' }));
    expect(refus.status).toBe(409);
    const res = await appel(requete(path, chef, { contactId: 'demo-c02', resultat: 'messagerie' }));
    expect(res.status).toBe(201);
    const rows = await res.json();
    expect(r.contacts.get('demo-c02')).toMatchObject({ statutProspection: 'rappel', tentatives: 1, prochainRappel: expect.any(String) });
    expect(r.activites.get(rows.activite.id)).toMatchObject({ type: 'appel', resultat: 'messagerie', auteur: 'chef-projet', contactId: 'demo-c02', demo: true });
  });

  it('lie le RDV à l’opportunité, au contact et au prospecteur', async () => {
    const res = await appel(requete('/api/agence/appels', chef, { contactId: 'demo-c12', resultat: 'rdv', rdvDebut: '2026-12-14T09:00:00.000Z' }));
    expect(res.status).toBe(201);
    const { rdv } = await res.json();
    const r = getDb().agence;
    expect(r.rdv.get(rdv.id)).toMatchObject({ statut: 'prevu', prisPar: 'chef-projet', contactId: 'demo-c12' });
    expect(r.opportunites.get(rdv.opportuniteId)).toMatchObject({ etape: 'decouverte', contactId: 'demo-c12' });
  });

  it('importe les RDV Cal.com fictifs avec leur contact, sans réseau ni doublon', async () => {
    vi.stubEnv('DEMO_MODE', '1');
    const fetch = vi.spyOn(globalThis, 'fetch');
    try {
      const path = '/api/agence/calcom';
      expect((await lireCalcom(requete(path, chef, {}))).status).toBe(403);
      expect(await (await lireCalcom(requete(path, admin, {}))).json()).toMatchObject({ demo: true, crees: 2, majs: 0 });
      expect(await (await lireCalcom(requete(path, admin, {}))).json()).toMatchObject({ demo: true, crees: 0, majs: 2, contactsCrees: 0, opportunitesCreees: 0 });
      const rdv = getDb().agence.rdv.all('WHERE uid_calcom = ?', 'demo-cal-1');
      expect(rdv).toHaveLength(1);
      expect(rdv[0]).toMatchObject({ contactId: 'demo-c01', prisPar: 'chef-projet', demo: true });
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });
});
