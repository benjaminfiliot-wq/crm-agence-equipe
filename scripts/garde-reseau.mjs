/**
 * La garde réseau du démarrage (scripts/serve.mjs), isolée pour être testée.
 *
 * Règle : le CRM n'écoute ailleurs que sur la boucle locale QUE s'il existe un moyen de se connecter, c'est-à-dire le mot de passe
 * opérateur d'origine de FounderOS OU au moins un compte actif de l'équipe (lib/comptes.ts, base `.crm-comptes/comptes.db`).
 * Sans cela, un serveur joignable depuis le réseau serait ouvert à tous : il refuse de démarrer.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';

export function isLoopback(host) {
  const h = String(host).trim().toLowerCase();
  return h === 'localhost' || h.endsWith('.localhost') || h === '::1' || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h);
}

/** Nombre de comptes actifs dans la base des comptes ; 0 si elle n'existe pas ou n'est pas lisible (échec fermé). Ne la crée jamais. */
export function comptesActifs(chemin) {
  try {
    if (!chemin || !fs.existsSync(chemin)) return 0;
    const Database = createRequire(import.meta.url)('better-sqlite3');
    const db = new Database(chemin, { readonly: true, fileMustExist: true });
    try {
      return db.prepare('SELECT COUNT(*) AS n FROM comptes WHERE actif = 1').get().n;
    } finally {
      db.close();
    }
  } catch {
    return 0;
  }
}

/** { ok: true } ou { ok: false, message } : peut-on écouter sur `host` ? */
export function verdictEcoute({ host, motDePasseOperateur, comptes }) {
  if (isLoopback(host) || motDePasseOperateur || comptes > 0) return { ok: true };
  return {
    ok: false,
    message: [
      `Le CRM refuse d'écouter sur ${host} : aucun compte ni mot de passe n'existe, il serait ouvert à tout le réseau.`,
      "Créez d'abord les comptes (npm run comptes:init, ou la même commande dans le conteneur) puis relancez.",
    ].join('\n'),
  };
}
