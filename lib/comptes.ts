/**
 * Comptes du CRM : plusieurs utilisateurs, chacun avec un identifiant, un mot de
 * passe haché, des sessions et un rôle. Étend le mot de passe opérateur unique
 * de FounderOS (lib/auth.ts, Réglages → Sécurité) : même hachage scrypt, même
 * cookie `glados_session` ; le cookie porte ici un jeton de session aléatoire
 * dont seule l'empreinte SHA-256 est stockée.
 *
 * Les comptes vivent HORS des deux répertoires de données (data/ et demo-data/),
 * pour que la bascule démo/réel ne change pas qui peut se connecter :
 * `.crm-comptes/comptes.db` à la racine du projet (ignoré par git), ou
 * CRM_COMPTES_DB. Lire ne crée jamais le fichier : sans comptes, FounderOS garde
 * son comportement d'origine (ouvert sur cette machine seulement).
 */
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword, passwordShapeError, verifyPassword } from '@/lib/auth';
import { isRole, type Role } from '@/lib/agence/droits';

export type Compte = { identifiant: string; nom: string; role: Role; doitChanger: boolean; actif: boolean; creeLe: string };

const SESSION_JOURS = 30;

export function comptesDbPath(): string {
  return process.env.CRM_COMPTES_DB ?? path.join(process.cwd(), '.crm-comptes', 'comptes.db');
}

const DDL = `
CREATE TABLE IF NOT EXISTS comptes (
  identifiant TEXT PRIMARY KEY, nom TEXT NOT NULL, role TEXT NOT NULL, hash TEXT NOT NULL,
  doit_changer INTEGER NOT NULL DEFAULT 1, actif INTEGER NOT NULL DEFAULT 1, cree_le TEXT NOT NULL, maj_le TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  empreinte TEXT PRIMARY KEY, identifiant TEXT NOT NULL, cree_le TEXT NOT NULL, expire_le TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_par_compte ON sessions (identifiant);
`;

let cache: { path: string; db: InstanceType<typeof Database> } | null = null;

function ouvrir(creer: boolean): InstanceType<typeof Database> | null {
  const p = comptesDbPath();
  if (cache && cache.path === p) return cache.db;
  if (!creer && p !== ':memory:' && !fs.existsSync(p)) return null;
  if (p !== ':memory:') fs.mkdirSync(path.dirname(p), { recursive: true });
  const db = new Database(p);
  db.pragma('journal_mode = WAL');
  db.exec(DDL);
  cache = { path: p, db };
  return db;
}

/** Pour les tests : oublie la connexion ouverte (après changement de CRM_COMPTES_DB). */
export function fermerComptes(): void {
  cache?.db.close();
  cache = null;
}

type Ligne = { identifiant: string; nom: string; role: string; hash: string; doit_changer: number; actif: number; cree_le: string };
const versCompte = (r: Ligne): Compte => ({
  identifiant: r.identifiant, nom: r.nom, role: isRole(r.role) ? r.role : 'prospection-rdv', doitChanger: r.doit_changer === 1,
  actif: r.actif === 1, creeLe: r.cree_le,
});

export const IDENTIFIANT_RE = /^[a-z][a-z0-9._-]{1,39}$/;

export function nombreComptes(): number {
  const db = ouvrir(false);
  if (!db) return 0;
  return (db.prepare('SELECT COUNT(*) AS n FROM comptes WHERE actif = 1').get() as { n: number }).n;
}

export function listerComptes(): Compte[] {
  const db = ouvrir(false);
  if (!db) return [];
  return (db.prepare('SELECT * FROM comptes ORDER BY CASE role WHEN \'admin\' THEN 0 ELSE 1 END, identifiant').all() as Ligne[]).map(versCompte);
}

export function compte(identifiant: string): Compte | null {
  const db = ouvrir(false);
  if (!db) return null;
  const r = db.prepare('SELECT * FROM comptes WHERE identifiant = ?').get(identifiant) as Ligne | undefined;
  return r ? versCompte(r) : null;
}

/** Mot de passe initial lisible et robuste (24 caractères base64url). */
export function motDePasseInitial(): string {
  return randomBytes(18).toString('base64url');
}

/** Crée un compte ; le changement de mot de passe est imposé à la première connexion. */
export function creerCompte(input: { identifiant: string; nom: string; role: Role; motDePasse: string }, now = new Date()): Compte {
  if (!IDENTIFIANT_RE.test(input.identifiant)) throw new Error('identifiant invalide (minuscules, chiffres, . _ -)');
  const forme = passwordShapeError(input.motDePasse);
  if (forme) throw new Error(forme);
  const db = ouvrir(true)!;
  const at = now.toISOString();
  db.prepare(
    'INSERT INTO comptes (identifiant, nom, role, hash, doit_changer, actif, cree_le, maj_le) VALUES (?, ?, ?, ?, 1, 1, ?, ?)',
  ).run(input.identifiant, input.nom, input.role, hashPassword(input.motDePasse), at, at);
  return compte(input.identifiant)!;
}

/** Le compte si l'identifiant et le mot de passe concordent, sinon null. */
export function verifierConnexion(identifiant: string, motDePasse: string): Compte | null {
  const db = ouvrir(false);
  if (!db) return null;
  const r = db.prepare('SELECT * FROM comptes WHERE identifiant = ? AND actif = 1').get(identifiant) as Ligne | undefined;
  if (!r) {
    // Même coût qu'un vrai essai, pour ne pas révéler quels identifiants existent.
    verifyPassword(motDePasse, 'scrypt:16384:8:1:00:00');
    return null;
  }
  return verifyPassword(motDePasse, r.hash) ? versCompte(r) : null;
}

const empreinte = (jeton: string) => createHash('sha256').update(jeton).digest('hex');

/** Ouvre une session ; renvoie le jeton à poser dans le cookie (jamais stocké en clair). */
export function ouvrirSession(identifiant: string, now = new Date()): string {
  const db = ouvrir(true)!;
  const jeton = randomBytes(32).toString('hex');
  const expire = new Date(now.getTime() + SESSION_JOURS * 86_400_000).toISOString();
  db.prepare('DELETE FROM sessions WHERE expire_le < ?').run(now.toISOString());
  db.prepare('INSERT INTO sessions (empreinte, identifiant, cree_le, expire_le) VALUES (?, ?, ?, ?)').run(empreinte(jeton), identifiant, now.toISOString(), expire);
  return jeton;
}

/** Le compte d'un jeton de session valide (non expiré, compte actif), sinon null. */
export function compteDeSession(jeton: string | null | undefined, now = new Date()): Compte | null {
  if (!jeton || !/^[0-9a-f]{64}$/.test(jeton)) return null;
  const db = ouvrir(false);
  if (!db) return null;
  const r = db
    .prepare('SELECT c.* FROM sessions s JOIN comptes c ON c.identifiant = s.identifiant WHERE s.empreinte = ? AND s.expire_le > ? AND c.actif = 1')
    .get(empreinte(jeton), now.toISOString()) as Ligne | undefined;
  return r ? versCompte(r) : null;
}

export function fermerSession(jeton: string | null | undefined): void {
  if (!jeton) return;
  ouvrir(false)?.prepare('DELETE FROM sessions WHERE empreinte = ?').run(empreinte(jeton));
}

/**
 * Change le mot de passe, lève l'obligation de changement et ferme toutes les
 * autres sessions du compte. Renvoie un nouveau jeton pour l'appareil courant.
 */
export function changerMotDePasse(identifiant: string, nouveau: string, now = new Date()): string {
  const forme = passwordShapeError(nouveau);
  if (forme) throw new Error(forme);
  const db = ouvrir(true)!;
  const res = db.prepare('UPDATE comptes SET hash = ?, doit_changer = 0, maj_le = ? WHERE identifiant = ?').run(hashPassword(nouveau), now.toISOString(), identifiant);
  if (res.changes === 0) throw new Error('compte inconnu');
  db.prepare('DELETE FROM sessions WHERE identifiant = ?').run(identifiant);
  return ouvrirSession(identifiant, now);
}

/** Réinitialisation par l'admin : nouveau mot de passe temporaire, changement imposé, sessions fermées. */
export function reinitialiserMotDePasse(identifiant: string, now = new Date()): string {
  const db = ouvrir(true)!;
  const mdp = motDePasseInitial();
  const res = db.prepare('UPDATE comptes SET hash = ?, doit_changer = 1, maj_le = ? WHERE identifiant = ?').run(hashPassword(mdp), now.toISOString(), identifiant);
  if (res.changes === 0) throw new Error('compte inconnu');
  db.prepare('DELETE FROM sessions WHERE identifiant = ?').run(identifiant);
  return mdp;
}
