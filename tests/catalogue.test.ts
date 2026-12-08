import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CATALOGUE_EXEMPLE, SUR_DEVIS, lireCatalogue, offrePublique } from '@/lib/agence/catalogue';
import { catalogueActif, nichesDuCatalogue, reinitialiserCatalogue } from '@/lib/agence/catalogue-source';
import { migrateAgence } from '@/lib/db-ext/agence';

/** Le catalogue d'exemple est générique et fictif ; le vrai catalogue vient d'un fichier hors du dépôt (CRM_CATALOGUE). */

const MARQUE = ['pres', 'ti'].join(''); // la marque de l'agence ne doit apparaître dans aucune offre du dépôt
let dossier: string;
const avant = process.env.CRM_CATALOGUE;

beforeEach(() => {
  dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-catalogue-'));
  delete process.env.CRM_CATALOGUE;
  reinitialiserCatalogue();
});
afterEach(() => {
  if (avant === undefined) delete process.env.CRM_CATALOGUE;
  else process.env.CRM_CATALOGUE = avant;
  reinitialiserCatalogue();
  fs.rmSync(dossier, { recursive: true, force: true });
});

const ecrire = (nom: string, contenu: string) => {
  const f = path.join(dossier, nom);
  fs.writeFileSync(f, contenu, 'utf8');
  return f;
};
const unique = (code: string) => ({
  code, palier: 'sur_mesure', niche: 'Niche réelle', niveau: 'Offre phare', nom: 'Offre de l’agence', version: 'v1', validation: 'hypothese',
  source: 'fichier', fourchettes: { initialMin: 4000, initialMax: 6000, mensuelMin: null, mensuelMax: null, note: null },
});

describe('catalogue d’exemple', () => {
  it('est générique : 14 offres, aucun nom de marque, montants manifestement fictifs, signalé exemple', () => {
    expect(CATALOGUE_EXEMPLE).toHaveLength(14);
    expect(new Set(CATALOGUE_EXEMPLE.map((o) => o.code)).size).toBe(14);
    expect(JSON.stringify(CATALOGUE_EXEMPLE).toLowerCase()).not.toContain(MARQUE);
    expect(CATALOGUE_EXEMPLE.every((o) => o.source.includes('Exemple') && o.validation === 'hypothese')).toBe(true);
    const montants = CATALOGUE_EXEMPLE.flatMap((o) => Object.values(o.fourchettes).filter((v): v is number => typeof v === 'number' && v > 0));
    expect(montants.length).toBeGreaterThan(0);
    // 111, 222… 1 111, 4 444 : des chiffres répétés, jamais un tarif réel
    expect(montants.every((m) => /^(\d)\1*$/.test(String(m)))).toBe(true);
  });

  it('le sur mesure n’a aucune fourchette : « sur devis selon le besoin » ; le rôle prospecteur ne reçoit jamais de montant', () => {
    const surMesure = CATALOGUE_EXEMPLE.filter((o) => o.niveau === 'Sur mesure');
    expect(surMesure).toHaveLength(2);
    for (const o of surMesure) expect(o.fourchettes).toMatchObject({ initialMin: null, mensuelMin: null, note: SUR_DEVIS });
    for (const o of CATALOGUE_EXEMPLE) {
      const p = offrePublique(o);
      expect(p).not.toHaveProperty('fourchettes');
      expect(JSON.stringify(p)).not.toMatch(/\d{3}/);
    }
  });
});

describe('CRM_CATALOGUE : catalogue de l’agence hors du dépôt', () => {
  it('sans variable : l’exemple, et le message le dit', () => {
    const c = catalogueActif();
    expect(c.origine).toBe('exemple');
    expect(c.offres).toBe(CATALOGUE_EXEMPLE);
    expect(c.message).toMatch(/exemple/i);
    expect(nichesDuCatalogue()).toEqual(['Niche A', 'Niche B']);
  });

  it('fichier valide : il est utilisé, sans message', () => {
    process.env.CRM_CATALOGUE = ecrire('ok.json', JSON.stringify({ offres: [unique('x-1'), unique('x-2')] }));
    const c = catalogueActif();
    expect(c).toMatchObject({ origine: 'fichier', message: null });
    expect(c.offres.map((o) => o.code)).toEqual(['x-1', 'x-2']);
    expect(nichesDuCatalogue()).toEqual(['Niche réelle']);
  });

  it('fichier absent, illisible ou invalide : retour à l’exemple avec une raison honnête, sans le chemin', () => {
    process.env.CRM_CATALOGUE = path.join(dossier, 'absent.json');
    expect(catalogueActif()).toMatchObject({ origine: 'exemple' });
    expect(catalogueActif().message).toMatch(/introuvable/);
    expect(catalogueActif().message).not.toContain(dossier);

    process.env.CRM_CATALOGUE = ecrire('pas-json.json', '{ pas du json');
    expect(catalogueActif()).toMatchObject({ origine: 'exemple', message: expect.stringMatching(/invalide.*JSON/) });

    process.env.CRM_CATALOGUE = ecrire('mauvais-palier.json', JSON.stringify({ offres: [{ ...unique('y'), palier: 'autre' }] }));
    expect(catalogueActif()).toMatchObject({ origine: 'exemple', message: expect.stringMatching(/invalide.*palier/) });

    process.env.CRM_CATALOGUE = ecrire('doublons.json', JSON.stringify({ offres: [unique('z'), unique('z')] }));
    expect(catalogueActif()).toMatchObject({ origine: 'exemple', message: expect.stringMatching(/en double/) });

    process.env.CRM_CATALOGUE = ecrire('vide.json', JSON.stringify({ offres: [] }));
    expect(catalogueActif().origine).toBe('exemple');
  });

  it('lireCatalogue accepte un BOM et refuse un montant négatif', () => {
    expect(lireCatalogue('\uFEFF' + JSON.stringify({ offres: [unique('b')] })).ok).toBe(true);
    const neg = { ...unique('n'), fourchettes: { initialMin: -1, initialMax: null, mensuelMin: null, mensuelMax: null, note: null } };
    expect(lireCatalogue(JSON.stringify({ offres: [neg] })).ok).toBe(false);
  });
});

describe('le catalogue en service est écrit dans la base', () => {
  const codes = (db: Database.Database) => (db.prepare('SELECT code FROM agence_offres ORDER BY code').all() as { code: string }[]).map((r) => r.code);

  it('l’exemple par défaut ; le catalogue de l’agence le remplace, sauf les offres encore citées', () => {
    const db = new Database(':memory:');
    migrateAgence(db);
    expect(codes(db)).toHaveLength(14);
    db.prepare("INSERT INTO agence_opportunites (id, titre, etape, offre_code, cree_le, maj_le) VALUES ('o1', 'Opp', 'cadrage', 'a-2-v1', 'x', 'x')").run();

    process.env.CRM_CATALOGUE = ecrire('vrai.json', JSON.stringify({ offres: [unique('x-1')] }));
    reinitialiserCatalogue();
    migrateAgence(db);
    expect(codes(db)).toEqual(['a-2-v1', 'x-1']); // a-2-v1 reste : une opportunité la cite encore
    expect(db.prepare("SELECT palier FROM agence_offres WHERE code = 'x-1'").get()).toEqual({ palier: 'sur_mesure' });
  });

  it('reprend les bases créées avec les anciens identifiants de palier', () => {
    const db = new Database(':memory:');
    migrateAgence(db);
    db.prepare("UPDATE agence_offres SET palier = 'entreprise' WHERE code = 'a-2-v1'").run();
    db.prepare("UPDATE agence_offres SET palier = 'ancien-outil' WHERE code = 'outil-phare-v1'").run();
    db.prepare("INSERT INTO agence_entreprises (id, nom, palier, cree_le, maj_le) VALUES ('e1', 'E', 'entreprise', 'x', 'x')").run();
    migrateAgence(db);
    expect(db.prepare("SELECT palier FROM agence_offres WHERE code IN ('a-2-v1', 'outil-phare-v1') ORDER BY code").all()).toEqual([{ palier: 'sur_mesure' }, { palier: 'outil' }]);
    expect(db.prepare("SELECT palier FROM agence_entreprises WHERE id = 'e1'").get()).toEqual({ palier: 'sur_mesure' });
  });
});
