/**
 * Sauvegarde et restauration des deux bases SQLite du CRM (M5 §1) :
 *   - la base des données du CRM (entreprises, contacts, opportunités, journal…) : data/glados.db ;
 *   - la base des comptes (hachages de mots de passe, sessions) : .crm-comptes/comptes.db.
 *
 * Copie À CHAUD et cohérente : l'API de sauvegarde de SQLite (`db.backup`) copie une image cohérente même pendant que le
 * CRM écrit (mode WAL), contrairement à une copie de fichier. Chaque copie est vérifiée (`PRAGMA integrity_check`) et décrite
 * dans MANIFESTE.json (taille, SHA-256, date). La restauration refuse une sauvegarde dont l'empreinte ne concorde pas ou qui
 * échoue au contrôle d'intégrité, et garde toujours une copie de ce qu'elle remplace.
 *
 * Aucune dépendance au reste de l'application : seulement better-sqlite3. Testé dans tests/sauvegarde.test.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

const Database = createRequire(import.meta.url)('better-sqlite3');

export const FORMAT = 'crm-agence-sauvegarde-1';

/**
 * Les deux bases, résolues comme le fait l'application (lib/data.ts, lib/comptes.ts).
 * @param {Record<string, string | undefined>} [env]
 * @param {string} [cwd]
 */
export function cheminsBases(env = process.env, cwd = process.cwd()) {
  const dataDir = env.GLADOS_DATA_DIR ? path.resolve(cwd, env.GLADOS_DATA_DIR) : path.join(cwd, 'data');
  let donnees = env.GLADOS_DB ?? env.FOUNDER_OS_DB ?? path.join(dataDir, 'glados.db');
  if (!env.GLADOS_DB && !env.FOUNDER_OS_DB && !fs.existsSync(donnees) && fs.existsSync(path.join(dataDir, 'founder-os.db'))) donnees = path.join(dataDir, 'founder-os.db');
  const comptes = env.CRM_COMPTES_DB ?? path.join(cwd, '.crm-comptes', 'comptes.db');
  return { donnees, comptes };
}

const sha256 = (fichier) => createHash('sha256').update(fs.readFileSync(fichier)).digest('hex');

function integrite(fichier) {
  const db = new Database(fichier, { readonly: true, fileMustExist: true });
  try {
    const lignes = db.pragma('integrity_check');
    return lignes.length === 1 && lignes[0].integrity_check === 'ok';
  } finally {
    db.close();
  }
}

const horodatage = (d = new Date()) => d.toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');

/**
 * Sauvegarde les bases qui existent dans `<dossierSortie>/sauvegarde-<date>/`. Renvoie le dossier créé et le manifeste.
 * Une base absente est ignorée et le dit dans le manifeste ; aucune des deux = erreur (rien à sauvegarder).
 */
export async function sauvegarder({ sortie, bases = cheminsBases(), maintenant = new Date() }) {
  const dossier = path.join(path.resolve(sortie), `sauvegarde-${horodatage(maintenant)}`);
  fs.mkdirSync(dossier, { recursive: true });
  /** @type {{ format: string, creeLe: string, fichiers: Record<string, { fichier: string, octets: number, sha256: string }>, absentes: string[] }} */
  const manifeste = { format: FORMAT, creeLe: maintenant.toISOString(), fichiers: {}, absentes: [] };
  for (const [nom, source] of Object.entries(bases)) {
    if (source === ':memory:' || !fs.existsSync(source)) {
      manifeste.absentes.push(nom);
      continue;
    }
    const cible = path.join(dossier, `${nom}.db`);
    const db = new Database(source, { readonly: true, fileMustExist: true });
    try {
      await db.backup(cible);
    } finally {
      db.close();
    }
    // La copie hérite du mode WAL : on la passe en journal classique pour qu'elle tienne dans UN fichier (pas de -wal ni de -shm à côté,
    // y compris quand on la contrôle ou qu'on la lit depuis un support en lecture seule).
    const copie = new Database(cible, { fileMustExist: true });
    try {
      copie.pragma('journal_mode = DELETE');
    } finally {
      copie.close();
    }
    if (!integrite(cible)) throw new Error(`La copie de la base « ${nom} » échoue au contrôle d'intégrité : sauvegarde abandonnée (${cible}).`);
    manifeste.fichiers[nom] = { fichier: `${nom}.db`, octets: fs.statSync(cible).size, sha256: sha256(cible) };
  }
  if (Object.keys(manifeste.fichiers).length === 0) {
    fs.rmSync(dossier, { recursive: true, force: true });
    throw new Error(`Aucune base à sauvegarder (cherché : ${Object.values(bases).join(', ')}).`);
  }
  fs.writeFileSync(path.join(dossier, 'MANIFESTE.json'), `${JSON.stringify(manifeste, null, 2)}\n`);
  return { dossier, manifeste };
}

/** Vérifie une sauvegarde sans rien écrire : manifeste lisible, empreintes et intégrité. Renvoie le manifeste ou lève une erreur. */
export function verifier(dossier) {
  const chemin = path.join(path.resolve(dossier), 'MANIFESTE.json');
  if (!fs.existsSync(chemin)) throw new Error(`Pas de MANIFESTE.json dans ${dossier} : ce n'est pas une sauvegarde du CRM.`);
  const manifeste = JSON.parse(fs.readFileSync(chemin, 'utf8'));
  if (manifeste.format !== FORMAT) throw new Error(`Format de sauvegarde inconnu : ${manifeste.format}.`);
  for (const [nom, f] of Object.entries(manifeste.fichiers)) {
    const fichier = path.join(path.resolve(dossier), f.fichier);
    if (!fs.existsSync(fichier)) throw new Error(`Fichier manquant dans la sauvegarde : ${f.fichier}.`);
    if (sha256(fichier) !== f.sha256) throw new Error(`L'empreinte de « ${nom} » ne concorde pas : la sauvegarde est altérée, restauration refusée.`);
    if (!integrite(fichier)) throw new Error(`La base « ${nom} » de la sauvegarde échoue au contrôle d'intégrité.`);
  }
  return manifeste;
}

/**
 * Restaure : vérifie d'abord TOUT, garde ensuite l'existant dans `<dossier de la base>/avant-restauration-<date>/`, puis remplace
 * (en retirant les fichiers -wal et -shm qui appartiennent à l'ancienne base). L'application doit être ARRÊTÉE : on ne remplace pas
 * une base ouverte. `confirme` doit être vrai (c'est un geste qu'on ne fait pas par accident).
 */
export function restaurer({ dossier, bases = cheminsBases(), confirme = false, maintenant = new Date() }) {
  if (!confirme) throw new Error('Restauration non confirmée : relancez avec --oui, application arrêtée.');
  const manifeste = verifier(dossier);
  const gardees = [];
  const remplacees = [];
  for (const [nom, f] of Object.entries(manifeste.fichiers)) {
    const cible = bases[nom];
    if (!cible || cible === ':memory:') throw new Error(`Pas de destination connue pour « ${nom} ».`);
    fs.mkdirSync(path.dirname(cible), { recursive: true });
    if (fs.existsSync(cible)) {
      const refuge = path.join(path.dirname(cible), `avant-restauration-${horodatage(maintenant)}`);
      fs.mkdirSync(refuge, { recursive: true });
      for (const suffixe of ['', '-wal', '-shm']) {
        if (fs.existsSync(cible + suffixe)) fs.copyFileSync(cible + suffixe, path.join(refuge, path.basename(cible) + suffixe));
      }
      gardees.push(refuge);
    }
    for (const suffixe of ['-wal', '-shm']) fs.rmSync(cible + suffixe, { force: true });
    const temporaire = `${cible}.restauration`;
    fs.copyFileSync(path.join(path.resolve(dossier), f.fichier), temporaire);
    fs.renameSync(temporaire, cible);
    remplacees.push(cible);
  }
  return { remplacees, gardees };
}
