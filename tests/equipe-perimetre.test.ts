import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { AGENCE_TABLES, migrateAgence } from '@/lib/db-ext/agence';
import { HorsPerimetre, activiteEstA, contactEstA, dePersonne, opportuniteEstA, personneVisee, peutToucher, rdvEstA } from '@/lib/agence/perimetre';
import { appelsParEntreprise, chiffres, normaliser, trouverContact, trouverEntreprise } from '@/lib/agence/doublons';
import { calculerFunnel } from '@/lib/agence/funnel';
import { statsEquipe } from '@/lib/agence/equipe';
import { peutAcceder } from '@/lib/agence/droits';
import type { Activite, Contact, Entreprise, EtapeOpp, Opportunite, Rdv } from '@/lib/agence/schemas';

const T = '2026-12-01T10:00:00.000Z';
const base = { demo: true, creeLe: T, majLe: T };

const contact = (id: string, proprietaire: string | null, extra: Partial<Contact> = {}): Contact => ({
  id, entrepriseId: null, prenom: 'Prénom', nom: id, fonction: null, telephone: null, email: null, notes: '', statutProspection: 'a_appeler',
  proprietaire, tentatives: 0, prochainRappel: null, sourceListe: null, ...base, ...extra,
});
const entreprise = (id: string, nom: string, extra: Partial<Entreprise> = {}): Entreprise => ({
  id, nom, niche: null, taille: null, ville: null, telephone: null, site: null, palier: null, notes: '', statutProspection: 'a_appeler',
  proprietaire: null, tentatives: 0, prochainRappel: null, sourceListe: null, ...base, ...extra,
});
const opp = (id: string, etape: Opportunite['etape'], extra: Partial<Opportunite> = {}): Opportunite => ({
  id, titre: id, entrepriseId: null, contactId: null, offreCode: null, etape, montantEstime: null, prochaineAction: null, prochaineActionLe: null,
  reponseEnAttente: false, proprietaire: 'directeur', auteur: 'chef-projet', source: null, ...base, ...extra,
});
const etape = (id: string, opportuniteId: string, de: EtapeOpp['de'], vers: EtapeOpp['vers'], le: string, origine: EtapeOpp['origine'] = 'reel'): EtapeOpp => ({
  id, opportuniteId, de, vers, par: 'chef-projet', le, origine, demo: true,
});

describe('périmètre : de qui voit-on les données', () => {
  it('l’admin choisit la personne, les autres ne peuvent demander qu’eux-mêmes (403 sinon)', () => {
    expect(personneVisee({ identifiant: 'directeur', role: 'admin' }, null)).toBeNull();
    expect(personneVisee({ identifiant: 'directeur', role: 'admin' }, 'commercial')).toBe('commercial');
    expect(personneVisee({ identifiant: 'chef-projet', role: 'prospection-rdv' }, null)).toBe('chef-projet');
    expect(personneVisee({ identifiant: 'chef-projet', role: 'prospection-rdv' }, 'chef-projet')).toBe('chef-projet');
    expect(() => personneVisee({ identifiant: 'chef-projet', role: 'prospection-rdv' }, 'commercial')).toThrow(HorsPerimetre);
  });

  it('chaque objet appartient à son auteur ou à son responsable', () => {
    expect(contactEstA(contact('c', 'chef-projet'), 'chef-projet')).toBe(true);
    expect(contactEstA(contact('c', 'chef-projet'), 'commercial')).toBe(false);
    expect(opportuniteEstA(opp('o', 'echange', { proprietaire: 'directeur', auteur: 'chef-projet' }), 'chef-projet')).toBe(true);
    expect(opportuniteEstA(opp('o', 'echange', { proprietaire: 'directeur', auteur: 'chef-projet' }), 'commercial')).toBe(false);
    const rdv = { prisPar: 'chef-projet', responsable: 'directeur' } as Pick<Rdv, 'prisPar' | 'responsable'>;
    expect(rdvEstA(rdv, 'chef-projet')).toBe(true);
    expect(rdvEstA(rdv, 'directeur')).toBe(true);
    expect(rdvEstA(rdv, 'commercial')).toBe(false);
    expect(activiteEstA({ auteur: 'chef-projet', responsable: 'commercial' } as Pick<Activite, 'auteur' | 'responsable'>, 'commercial')).toBe(true);
  });

  it('dePersonne filtre, peutToucher laisse passer l’admin', () => {
    const cs = [contact('a', 'chef-projet'), contact('b', 'commercial'), contact('c', null)];
    expect(dePersonne(cs, null, contactEstA)).toHaveLength(3);
    expect(dePersonne(cs, 'chef-projet', contactEstA).map((c) => c.id)).toEqual(['a']);
    expect(peutToucher({ identifiant: 'directeur', role: 'admin' }, cs[1], contactEstA)).toBe(true);
    expect(peutToucher({ identifiant: 'chef-projet', role: 'prospection-rdv' }, cs[1], contactEstA)).toBe(false);
  });

  it('les nouvelles pages et routes d’équipe suivent les droits : journal pour tous, équipe et attributions pour l’admin seul', () => {
    for (const chemin of ['/appels', '/journal', '/api/agence/journal']) expect(peutAcceder('prospection-rdv', chemin), chemin).toBe(true);
    for (const chemin of ['/equipe', '/api/agence/equipe', '/api/agence/attributions', '/finances']) {
      expect(peutAcceder('prospection-rdv', chemin, 'GET'), chemin).toBe(false);
      expect(peutAcceder('admin', chemin, 'GET'), chemin).toBe(true);
    }
  });
});

describe('doublons d’appel', () => {
  it('reconnaît une entreprise malgré les accents, la casse, la forme juridique et le marquage démo', () => {
    expect(normaliser('Électricité Fabre SARL (DÉMO)')).toBe('electricite fabre');
    const liste = [entreprise('e1', 'Menuiserie Delorme (DÉMO)', { ville: 'Annecy' })];
    expect(trouverEntreprise(liste, { nom: 'MENUISERIE DELORME sarl', ville: 'annecy' })?.id).toBe('e1');
    expect(trouverEntreprise(liste, { nom: 'Menuiserie Delorme', ville: 'Lyon' })).toBeNull();
    expect(trouverEntreprise(liste, { nom: 'Autre nom' })).toBeNull();
  });

  it('reconnaît une entreprise ou un contact par le même numéro, quelle que soit l’écriture', () => {
    expect(chiffres('+33 1 99 00 12 34')).toBe('0199001234');
    expect(chiffres('01 99 00 12 34')).toBe('0199001234');
    const e = [entreprise('e1', 'A', { telephone: '01 99 00 12 34' })];
    expect(trouverEntreprise(e, { nom: 'Tout autre', telephone: '+33199001234' })?.id).toBe('e1');
    const c = [contact('c1', 'chef-projet', { telephone: '01 99 00 55 66', email: 'Gerant@Exemple.invalid', entrepriseId: 'e1', prenom: 'Gérant', nom: 'Entreprise Test' })];
    expect(trouverContact(c, { nom: 'X', telephone: '0199005566' })?.id).toBe('c1');
    expect(trouverContact(c, { nom: 'X', email: 'gerant@exemple.invalid' })?.id).toBe('c1');
    expect(trouverContact(c, { nom: 'entreprise test', prenom: 'gérant', entrepriseId: 'e1' })?.id).toBe('c1');
    expect(trouverContact(c, { nom: 'entreprise test', prenom: 'gérant', entrepriseId: 'e2' })).toBeNull();
  });

  it('dit qui a déjà appelé chaque entreprise', () => {
    const a = (id: string, auteur: string, le: string, type: Activite['type'] = 'appel') =>
      ({ id, type, entrepriseId: 'e1', auteur, le }) as Activite;
    const m = appelsParEntreprise([a('1', 'chef-projet', '2026-12-01T09:00:00Z'), a('2', 'commercial', '2026-12-03T09:00:00Z'), a('3', 'commercial', '2026-12-04T09:00:00Z', 'note')]);
    expect(m.get('e1')).toMatchObject({ total: 2, dernierPar: 'commercial', parPersonne: { 'chef-projet': 1, commercial: 1 } });
  });
});

describe('funnel : le journal des étapes, pas une projection', () => {
  const opps = [opp('o1', 'proposition'), opp('o2', 'gagne'), opp('o3', 'perdu'), opp('o4', 'cadrage'), opp('reprise', 'decision')];
  const journal: EtapeOpp[] = [
    etape('1', 'o1', null, 'qualification', '2026-11-01T10:00:00Z'), etape('2', 'o1', 'qualification', 'echange', '2026-11-03T10:00:00Z'),
    etape('3', 'o1', 'echange', 'cadrage', '2026-11-05T10:00:00Z'), etape('4', 'o1', 'cadrage', 'proposition', '2026-11-09T10:00:00Z'),
    etape('5', 'o2', null, 'qualification', '2026-10-01T10:00:00Z'), etape('6', 'o2', 'qualification', 'decouverte', '2026-10-03T10:00:00Z'),
    etape('7', 'o2', 'decouverte', 'gagne', '2026-10-13T10:00:00Z'),
    etape('8', 'o3', null, 'qualification', '2026-11-01T10:00:00Z'), etape('9', 'o3', 'qualification', 'perdu', '2026-11-02T10:00:00Z'),
    etape('10', 'o4', null, 'qualification', '2026-11-10T10:00:00Z'), etape('11', 'o4', 'qualification', 'cadrage', '2026-11-12T10:00:00Z'),
    etape('r', 'reprise', null, 'decision', '2026-11-20T10:00:00Z', 'reprise'),
  ];
  const f = calculerFunnel(opps, journal, { montants: false });

  it('compte les opportunités qui ont atteint chaque étape ou une plus avancée', () => {
    const n = Object.fromEntries(f.lignes.map((l) => [l.etape, l.atteintes]));
    expect(n.qualification).toBe(4);
    expect(n.echange).toBe(3); // o1, o2 (qui a dépassé l'échange), o4 (cadrage)
    expect(n.cadrage).toBe(3);
    expect(n.proposition).toBe(2);
    expect(n.gagne).toBe(1);
    for (let i = 1; i < f.lignes.length; i += 1) expect(f.lignes[i].atteintes).toBeLessThanOrEqual(f.lignes[i - 1].atteintes);
  });

  it('calcule le taux de passage et la durée médiane sur les passages terminés', () => {
    const par = Object.fromEntries(f.lignes.map((l) => [l.etape, l]));
    expect(par.qualification.passage).toBeNull();
    expect(par.contact.passage).toBe(75); // 3 sur les 4 opportunités avec historique
    expect(par.echange.passage).toBe(100);
    expect(par.qualification.joursMedian).toBe(2); // o1 2 j, o2 2 j, o3 1 j, o4 2 j : médiane 2
    expect(par.decouverte.joursMedian).toBe(10);
    expect(par.proposition.joursMedian).toBeNull(); // nul passage terminé : on le dit, on n'invente pas
  });

  it('met à part les opportunités reprises sans historique, sans les compter dans les taux', () => {
    expect(f).toMatchObject({ sansHistorique: 1, avecHistorique: 4, gagnees: 1, perdues: 1, ouvertes: 3 });
    expect(f.lignes.find((l) => l.etape === 'decision')!.atteintes).toBe(1); // seule la gagnée a dépassé la décision : la reprise (étape « décision ») n'est pas comptée
    expect(f.journalDepuis).toBe('2026-10-01T10:00:00Z');
    expect(f.recentes[0]).toMatchObject({ id: '11', vers: 'cadrage' }); // la plus récente ligne réelle ; la reprise n'y est pas
    expect(f.recentes.some((t) => t.id === 'r')).toBe(false);
  });

  it('ne montre le montant estimé qu’à qui en a le droit', () => {
    const avec = [opp('m', 'echange', { montantEstime: 1000 }), opp('n', 'cadrage', { montantEstime: 500 })];
    expect(calculerFunnel(avec, [], { montants: true }).montantOuvert).toBe(1500);
    expect(calculerFunnel(avec, [], { montants: false }).montantOuvert).toBeNull();
  });
});

describe('vue d’équipe', () => {
  it('résume ce que chacun a en main', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    const lignes = statsEquipe(
      {
        comptes: [{ identifiant: 'chef-projet', nom: 'Chef de projet', role: 'prospection-rdv' }, { identifiant: 'commercial', nom: 'Commercial', role: 'prospection-rdv' }],
        contacts: [contact('a', 'chef-projet'), contact('b', 'chef-projet', { statutProspection: 'rappel', prochainRappel: '2026-12-01T09:00:00Z' }), contact('c', 'commercial')],
        entreprises: [entreprise('e1', 'E', { proprietaire: 'chef-projet' })],
        activites: [{ id: 'x', type: 'appel', auteur: 'chef-projet', le: '2026-12-07T09:00:00Z' } as Activite, { id: 'y', type: 'appel', auteur: 'chef-projet', le: '2026-11-01T09:00:00Z' } as Activite],
        rdv: [],
        opportunites: [opp('o', 'echange', { proprietaire: 'chef-projet' })],
      },
      now,
    );
    expect(lignes[0]).toMatchObject({ identifiant: 'chef-projet', contacts: 2, entreprises: 1, aAppeler: 1, rappelsEnRetard: 1, appels7j: 1, opportunitesOuvertes: 1 });
    expect(lignes[1]).toMatchObject({ identifiant: 'commercial', contacts: 1, appels7j: 0, derniereActivite: null });
  });
});

describe('migration d’équipe (M3) : reprise des lignes d’avant', () => {
  it('crée les nouvelles tables vides, puis reprend auteur, responsable et étape actuelle sans rien inventer', () => {
    const db = new Database(':memory:');
    migrateAgence(db);
    for (const t of AGENCE_TABLES) expect((db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n, t).toBe(t === 'agence_offres' ? 14 : 0);
    db.exec(`
      INSERT INTO agence_contacts (id, prenom, nom, proprietaire, cree_le, maj_le) VALUES ('c1', 'A', 'B', 'chef-projet', '${T}', '${T}');
      INSERT INTO agence_opportunites (id, titre, etape, proprietaire, cree_le, maj_le) VALUES ('o1', 'Opp', 'cadrage', 'directeur', '${T}', '${T}');
      INSERT INTO agence_activites (id, type, contact_id, auteur, le) VALUES ('a1', 'appel', 'c1', 'commercial', '${T}');
      INSERT INTO agence_rdv (id, opportunite_id, debut, statut, pris_par, pris_le) VALUES ('r1', 'o1', '${T}', 'prevu', 'chef-projet', '${T}');
    `);
    migrateAgence(db);
    migrateAgence(db); // idempotent
    expect(db.prepare('SELECT auteur FROM agence_opportunites WHERE id = ?').get('o1')).toEqual({ auteur: 'directeur' });
    expect(db.prepare('SELECT responsable FROM agence_activites WHERE id = ?').get('a1')).toEqual({ responsable: 'chef-projet' });
    expect(db.prepare('SELECT responsable FROM agence_rdv WHERE id = ?').get('r1')).toEqual({ responsable: 'directeur' });
    expect(db.prepare('SELECT vers, origine, de FROM agence_etapes').all()).toEqual([{ vers: 'cadrage', origine: 'reprise', de: null }]);
    db.close();
  });
});
