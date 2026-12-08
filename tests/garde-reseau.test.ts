import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, describe, expect, it } from 'vitest';
import { comptesActifs, isLoopback, verdictEcoute } from '../scripts/garde-reseau.mjs';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-garde-'));
afterAll(() => fs.rmSync(dossier, { recursive: true, force: true }));

function baseDeComptes(actifs: number, inactifs = 0): string {
  const chemin = path.join(dossier, `comptes-${actifs}-${inactifs}.db`);
  const db = new Database(chemin);
  db.exec('CREATE TABLE comptes (identifiant TEXT PRIMARY KEY, nom TEXT, role TEXT, hash TEXT, doit_changer INTEGER, actif INTEGER, cree_le TEXT, maj_le TEXT)');
  const ins = db.prepare("INSERT INTO comptes VALUES (?, 'x', 'admin', 'h', 1, ?, 't', 't')");
  for (let i = 0; i < actifs; i += 1) ins.run(`a${i}`, 1);
  for (let i = 0; i < inactifs; i += 1) ins.run(`i${i}`, 0);
  db.close();
  return chemin;
}

describe('garde réseau du démarrage (scripts/garde-reseau.mjs)', () => {
  it('reconnaît la boucle locale', () => {
    for (const h of ['127.0.0.1', 'localhost', '::1', '127.1.2.3']) expect(isLoopback(h), h).toBe(true);
    for (const h of ['0.0.0.0', '192.168.1.5', '100.64.0.1', 'crm.example']) expect(isLoopback(h), h).toBe(false);
  });

  it('compte les comptes actifs, jamais les désactivés ; 0 si la base manque ou est illisible ; ne crée aucun fichier', () => {
    expect(comptesActifs(baseDeComptes(3, 2))).toBe(3);
    expect(comptesActifs(baseDeComptes(0, 2))).toBe(0);
    const absent = path.join(dossier, 'absent', 'comptes.db');
    expect(comptesActifs(absent)).toBe(0);
    expect(fs.existsSync(absent)).toBe(false);
    const casse = path.join(dossier, 'casse.db');
    fs.writeFileSync(casse, 'pas une base');
    expect(comptesActifs(casse)).toBe(0);
    expect(comptesActifs(undefined)).toBe(0);
  });

  it('refuse d’écouter sur le réseau sans mot de passe ni compte, et l’accepte avec l’un ou l’autre', () => {
    const refus = verdictEcoute({ host: '0.0.0.0', motDePasseOperateur: false, comptes: 0 });
    expect(refus.ok).toBe(false);
    expect(refus.message).toContain('0.0.0.0');
    expect(verdictEcoute({ host: '0.0.0.0', motDePasseOperateur: false, comptes: 1 })).toEqual({ ok: true });
    expect(verdictEcoute({ host: '100.64.0.1', motDePasseOperateur: true, comptes: 0 })).toEqual({ ok: true });
    expect(verdictEcoute({ host: '127.0.0.1', motDePasseOperateur: false, comptes: 0 })).toEqual({ ok: true });
  });
});
