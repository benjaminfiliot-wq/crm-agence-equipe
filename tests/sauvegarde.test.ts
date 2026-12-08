import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, describe, expect, it } from 'vitest';
import { cheminsBases, restaurer, sauvegarder, verifier } from '../scripts/sauvegarde-lib.mjs';

const racine = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-sauvegarde-'));
afterAll(() => fs.rmSync(racine, { recursive: true, force: true }));

function creerBase(chemin: string, valeurs: string[]) {
  fs.mkdirSync(path.dirname(chemin), { recursive: true });
  const db = new Database(chemin);
  db.pragma('journal_mode = WAL');
  db.exec('CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, texte TEXT)');
  const ins = db.prepare('INSERT INTO notes (texte) VALUES (?)');
  for (const v of valeurs) ins.run(v);
  return db;
}
const lire = (chemin: string) => {
  const db = new Database(chemin, { readonly: true });
  try {
    return (db.prepare('SELECT texte FROM notes ORDER BY id').all() as { texte: string }[]).map((r) => r.texte);
  } finally {
    db.close();
  }
};

describe('chemins des bases', () => {
  it('suivent l’application : GLADOS_DB et CRM_COMPTES_DB, sinon data/glados.db et .crm-comptes/comptes.db', () => {
    expect(cheminsBases({}, '/w')).toEqual({ donnees: path.join('/w', 'data', 'glados.db'), comptes: path.join('/w', '.crm-comptes', 'comptes.db') });
    expect(cheminsBases({ GLADOS_DB: '/x/a.db', CRM_COMPTES_DB: '/x/c.db' }, '/w')).toEqual({ donnees: '/x/a.db', comptes: '/x/c.db' });
  });
});

describe('sauvegarde à chaud, vérification, restauration', () => {
  const bases = { donnees: path.join(racine, 'data', 'glados.db'), comptes: path.join(racine, '.crm-comptes', 'comptes.db') };

  it('copie les deux bases pendant qu’une connexion écrit, avec manifeste et empreintes', async () => {
    const d = creerBase(bases.donnees, ['entreprise fictive A', 'entreprise fictive B']);
    const c = creerBase(bases.comptes, ['compte fictif']);
    d.prepare('INSERT INTO notes (texte) VALUES (?)').run('écrit avant la copie, encore dans le journal WAL');
    const { dossier, manifeste } = await sauvegarder({ sortie: path.join(racine, 'sorties'), bases, maintenant: new Date('2026-12-08T10:00:00Z') });
    d.close();
    c.close();
    expect(path.basename(dossier)).toBe('sauvegarde-20261208-100000');
    expect(Object.keys(manifeste.fichiers).sort()).toEqual(['comptes', 'donnees']);
    expect(lire(path.join(dossier, 'donnees.db'))).toEqual(['entreprise fictive A', 'entreprise fictive B', 'écrit avant la copie, encore dans le journal WAL']);
    expect(lire(path.join(dossier, 'comptes.db'))).toEqual(['compte fictif']);
    expect(verifier(dossier).fichiers.donnees.sha256).toBe(manifeste.fichiers.donnees.sha256);
    // chaque base tient dans un seul fichier : rien d'autre que les deux bases et le manifeste, même après le contrôle
    expect(fs.readdirSync(dossier).sort()).toEqual(['MANIFESTE.json', 'comptes.db', 'donnees.db']);
  });

  it('refuse de restaurer sans confirmation, ou une sauvegarde altérée, et ne touche alors à rien', async () => {
    const [dossier] = fs.readdirSync(path.join(racine, 'sorties')).map((n) => path.join(racine, 'sorties', n));
    const avant = lire(bases.donnees);
    expect(() => restaurer({ dossier, bases })).toThrow(/non confirmée/);
    const copie = path.join(racine, 'alteree');
    fs.cpSync(dossier, copie, { recursive: true });
    fs.appendFileSync(path.join(copie, 'donnees.db'), 'x');
    expect(() => verifier(copie)).toThrow(/empreinte/);
    expect(() => restaurer({ dossier: copie, bases, confirme: true })).toThrow(/empreinte/);
    expect(() => verifier(path.join(racine, 'vide'))).toThrow(/MANIFESTE/);
    expect(lire(bases.donnees)).toEqual(avant);
    expect(fs.existsSync(path.join(path.dirname(bases.donnees), 'avant-restauration-x'))).toBe(false);
  });

  it('restaure après une perte : l’ancien contenu est gardé à côté, les fichiers -wal et -shm sont retirés', async () => {
    const [dossier] = fs.readdirSync(path.join(racine, 'sorties')).map((n) => path.join(racine, 'sorties', n));
    // « catastrophe » : la base des données est remplacée par autre chose
    fs.rmSync(bases.donnees, { force: true });
    const x = creerBase(bases.donnees, ['contenu perdu']);
    x.close();
    fs.writeFileSync(`${bases.donnees}-wal`, 'reste du journal de l’ancienne base');
    const { remplacees, gardees } = restaurer({ dossier, bases, confirme: true, maintenant: new Date('2026-12-08T11:00:00Z') });
    expect(remplacees.sort()).toEqual([bases.comptes, bases.donnees].sort());
    expect(fs.existsSync(`${bases.donnees}-wal`)).toBe(false); // vérifié avant toute ouverture, qui peut recréer un journal vide
    expect(lire(bases.donnees)).toEqual(['entreprise fictive A', 'entreprise fictive B', 'écrit avant la copie, encore dans le journal WAL']);
    expect(lire(bases.comptes)).toEqual(['compte fictif']);
    const refuge = gardees.find((g) => g.startsWith(path.dirname(bases.donnees)))!;
    expect(lire(path.join(refuge, 'glados.db'))).toEqual(['contenu perdu']);
  });

  it('sauvegarder sans aucune base est une erreur claire, et ne laisse pas de dossier vide', async () => {
    const sortie = path.join(racine, 'rien');
    await expect(sauvegarder({ sortie, bases: { donnees: path.join(racine, 'nope.db'), comptes: path.join(racine, 'nope2.db') } })).rejects.toThrow(/Aucune base/);
    expect(fs.existsSync(sortie) ? fs.readdirSync(sortie) : []).toEqual([]);
  });
});
