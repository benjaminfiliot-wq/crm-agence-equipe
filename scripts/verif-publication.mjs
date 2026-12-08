#!/usr/bin/env node
/**
 * Contrôle de publication : le dépôt peut-il devenir public sans rien divulguer ?
 *
 *   node scripts/verif-publication.mjs               fichiers suivis + historique Git
 *   node scripts/verif-publication.mjs --fichiers    fichiers suivis seulement (rapide)
 *   node scripts/verif-publication.mjs --json        sortie JSON
 *   node scripts/verif-publication.mjs --tout        historique entier, FounderOS compris
 *
 * Code de sortie : 0 = rien trouvé, 1 = au moins une trouvaille.
 *
 * Ce qui fait échouer le contrôle :
 *   - une adresse e-mail qui n'est ni en `example.*` (example.com, example.org…)
 *     ni en `*.invalid` (ni en `*.example`, TLD réservé par la RFC 2606) ;
 *   - un motif de clé ou de jeton (clés d'API, jetons GitHub / Slack / Stripe,
 *     clé privée PEM, JWT, affectation littérale d'un secret) ;
 *   - un numéro de téléphone français ou international hors de la plage fictive
 *     01 99 00 xx xx (réservée à la fiction par l'ARCEP) ;
 *   - un chemin personnel Windows, macOS ou Linux (dossier utilisateur) ;
 *   - un fichier d'environnement ou de secrets suivi par Git.
 *
 * L'historique est contrôlé de la même façon (contenu de chaque révision des
 * fichiers), à partir du commit de départ de FounderOS (BASE_FOUNDEROS) : les
 * commits d'avant sont ceux du dépôt d'origine, déjà publics sous licence MIT,
 * et portent les signatures, chemins et exemples de leurs auteurs. Ils restent
 * dans l'historique pour créditer leur travail ; `--tout` les contrôle aussi.
 * Les identités d'auteur sont seulement listées.
 *
 * Aucune dépendance : Node 22 et Git suffisent. Aucun secret n'est affiché en
 * entier : chaque trouvaille est tronquée.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const AVEC_HISTORIQUE = !args.has('--fichiers');
const JSON_OUT = args.has('--json');
/** Dernier commit de FounderOS (amont public, MIT) sur lequel crm-agence est bâti. */
const BASE_FOUNDEROS = 'e26392ca2558eca8287b09a48bd04060b4003fb5';

const j = (...p) => p.join('');
const git = (a, opts = {}) => execFileSync('git', a, { cwd: RACINE, maxBuffer: 1 << 28, encoding: 'utf8', ...opts });

/* ── Motifs ─────────────────────────────────────────────────────────────── */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
/**
 * Domaines acceptés : example.<tld>, tout sous-domaine de example.<tld>, tout *.invalid,
 * et le TLD `.example` (RFC 2606 : réservé à la documentation, jamais routé).
 */
const domaineAutorise = (d) => {
  const parts = d.toLowerCase().split('.');
  const tld = parts[parts.length - 1];
  if (tld === 'invalid' || tld === 'example') return true;
  return parts.length >= 2 && parts[parts.length - 2] === 'example';
};
/** Identifiants WhatsApp (`123@s.whatsapp.net`, `123@g.us`) : ce ne sont pas des adresses e-mail. */
const JID = new Set(['s.whatsapp.net', 'g.us', 'c.us']);
/** « logo@2x.png » n'est pas une adresse : l'extension d'un fichier n'est pas un domaine. */
const FAUX_TLD = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'ico', 'avif', 'css', 'js', 'mjs', 'ts', 'tsx', 'json', 'md', 'woff', 'woff2', 'ttf']);

const CLES = [
  ['clé OpenAI / Anthropic', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/],
  ['jeton GitHub', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/],
  ['jeton GitHub (fin)', /\bgithub_pat_[A-Za-z0-9_]{30,}/],
  ['clé AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['jeton Slack', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['clé Google', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['clé Stripe', /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/],
  ['secret de webhook', /\bwhsec_[A-Za-z0-9]{16,}/],
  ['clé Cal.com', /\bcal_(?:live|test)_[A-Za-z0-9]{16,}/],
  ['clé privée', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY(?: BLOCK)?-----/],
  ['jeton JWT', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['jeton Bearer littéral', /\bBearer\s+[A-Za-z0-9._~+/-]{32,}={0,2}/],
  [
    'secret affecté en clair',
    /\b[A-Z][A-Z0-9_]*(?:API_?KEY|SECRET|TOKEN|PASSWORD|PASSWD)[A-Z0-9_]*\s*[:=]\s*['"][A-Za-z0-9+/_=.-]{24,}['"]/,
  ],
];

const TEL = /(?<![\d.\w-])(?:\+33|0033|\+\d{1,3}[ .-]?|0)\s?[1-9](?:[ .-]?\d{2}){4}(?![\d\w-])/g;
/** Plage fictive : 01 99 00 xx xx (ARCEP) et ses formes internationales. */
const telFictif = (t) => {
  const c = t.replace(/\D/g, '');
  if (/^(?:\+33\s?|0033\s?|0)\s?1[ .-]?99[ .-]?00[ .-]?\d{2}[ .-]?\d{2}$/.test(t.trim())) return true;
  if (/^\+?1[ .-]?555[ .-]?01\d\d/.test(t.trim()) || /^\+?1[ .-]?555/.test(t.trim())) return true; // 555 : plage fictive nord-américaine
  if (c === '0102030405' || c === '0123456789') return true; // suites évidentes
  return false;
};

const CHEMINS = [
  ['chemin Windows personnel', new RegExp(j('[A-Za-z]:[\\\\/]', 'Us', 'ers[\\\\/]', '(?!Public\\b|Default\\b|<|%|\\$|\\{|name\\b|you\\b|user\\b|me\\b|x\\b)[A-Za-z0-9._-]+'), 'i')],
  ['chemin macOS personnel', new RegExp(j('(?<![A-Za-z0-9_.@~-])/', 'Us', 'ers/', '(?!Public\\b|Shared\\b|<|\\$|\\{|name\\b|you\\b|user\\b|me\\b|x\\b)[A-Za-z0-9._-]+'))],
  ['chemin Linux personnel', new RegExp(j('(?<![A-Za-z0-9_.@~-])/ho', 'me/', '(?!runner\\b|node\\b|user\\b|you\\b|name\\b|<|\\$|\\{|x\\b)[A-Za-z0-9._-]+'))],
];

const FICHIERS_INTERDITS = [/(^|\/)\.env(\.(?!example$)[^/]*)?$/, /(^|\/)\.crm-comptes\//, /(^|\/)\.crm-agence-secrets\//, /comptes-initiaux/i, /\.(pem|key|p12|pfx)$/i];

const BINAIRES = /\.(png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|eot|mp3|mp4|mov|webm|pdf|zip|gz|db|sqlite)$/i;
const TAILLE_MAX = 3_000_000;

/* ── Analyse d'un texte ─────────────────────────────────────────────────── */

const tronque = (s) => (s.length > 14 ? `${s.slice(0, 6)}…${s.slice(-3)}` : s.slice(0, 4) + '…');

/** @returns {{ type: string; ligne: number; extrait: string }[]} */
export function analyser(texte) {
  const trouvailles = [];
  const lignes = texte.split('\n');
  lignes.forEach((l, i) => {
    if (l.length > 4000) l = l.slice(0, 4000);
    for (const m of l.matchAll(EMAIL)) {
      const domaine = m[0].slice(m[0].lastIndexOf('@') + 1);
      const tld = domaine.split('.').pop().toLowerCase();
      if (FAUX_TLD.has(tld) || JID.has(domaine.toLowerCase()) || domaineAutorise(domaine)) continue;
      trouvailles.push({ type: 'e-mail', ligne: i + 1, extrait: `${m[0].slice(0, 2)}…@${domaine}` });
    }
    for (const [nom, re] of CLES) {
      const m = re.exec(l);
      if (m) trouvailles.push({ type: `clé : ${nom}`, ligne: i + 1, extrait: tronque(m[0]) });
    }
    for (const m of l.matchAll(TEL)) {
      const chiffres = m[0].replace(/\D/g, '');
      if (chiffres.length < 9 || telFictif(m[0])) continue;
      trouvailles.push({ type: 'téléphone', ligne: i + 1, extrait: `${m[0].slice(0, 5)}…` });
    }
    for (const [nom, re] of CHEMINS) {
      if (re.test(l)) trouvailles.push({ type: nom, ligne: i + 1, extrait: '(chemin masqué)' });
    }
  });
  return trouvailles;
}

/* ── Fichiers suivis ────────────────────────────────────────────────────── */

const resultats = [];
const ajoute = (portee, fichier, t) => resultats.push({ portee, fichier, ...t });

const suivis = git(['ls-files', '-z']).split('\0').filter(Boolean);
for (const f of suivis) {
  for (const re of FICHIERS_INTERDITS) if (re.test(f)) ajoute('fichiers', f, { type: 'fichier interdit', ligne: 0, extrait: f });
  if (BINAIRES.test(f)) continue;
  const p = path.join(RACINE, f);
  if (!existsSync(p)) continue; // supprimé dans l'arbre de travail, pas encore indexé
  if (statSync(p).size > TAILLE_MAX) continue;
  for (const t of analyser(readFileSync(p, 'utf8'))) ajoute('fichiers', f, t);
}

/* ── Historique ─────────────────────────────────────────────────────────── */

const auteurs = new Map();
let revisions = 0;
let plage = ['--all'];
if (AVEC_HISTORIQUE && !args.has('--tout')) {
  try {
    git(['cat-file', '-e', `${BASE_FOUNDEROS}^{commit}`], { stdio: 'ignore' });
    plage = ['HEAD', '--not', BASE_FOUNDEROS]; // la CI le lance sur chaque branche poussée
  } catch {
    // Clone superficiel sans le commit de départ : on contrôle tout ce qui est là.
  }
}
if (AVEC_HISTORIQUE) {
  const log = git(['log', ...plage, '--format=%H%x1f%an%x1f%ae%x1f%cn%x1f%ce%x1f%s%x1f%b%x1e']).split('\x1e').map((s) => s.trim()).filter(Boolean);
  for (const e of log) {
    const [h, an, ae, cn, ce, sujet, corps = ''] = e.split('\x1f');
    revisions += 1;
    for (const [n, a] of [[an, ae], [cn, ce]]) auteurs.set(`${n} <${a}>`, (auteurs.get(`${n} <${a}>`) ?? 0) + 1);
    for (const t of analyser(`${sujet}\n${corps}`)) ajoute('historique', `message ${h.slice(0, 7)}`, t);
  }
  // Chaque version de chaque fichier texte : `git log -p` ne sort que les lignes ajoutées ou retirées.
  const flux = git(['log', ...plage, '-p', '--no-color', '--no-ext-diff', '--format=commit %h', '--diff-filter=AMR', '-U0'], { maxBuffer: 1 << 30 });
  let revision = '';
  let fichier = '';
  let ligneNum = 0;
  for (const l of flux.split('\n')) {
    if (l.startsWith('commit ')) { revision = l.slice(7); continue; }
    if (l.startsWith('+++ b/')) { fichier = l.slice(6); continue; }
    if (l.startsWith('@@')) { const m = /\+(\d+)/.exec(l); ligneNum = m ? Number(m[1]) - 1 : 0; continue; }
    if (!l.startsWith('+') || l.startsWith('+++')) continue;
    ligneNum += 1;
    if (BINAIRES.test(fichier)) continue;
    for (const re of FICHIERS_INTERDITS) if (re.test(fichier)) ajoute('historique', `${fichier}@${revision}`, { type: 'fichier interdit', ligne: 0, extrait: fichier });
    for (const t of analyser(l.slice(1))) ajoute('historique', `${fichier}@${revision}`, { ...t, ligne: ligneNum });
  }
}

/* ── Rapport ────────────────────────────────────────────────────────────── */

const uniques = [...new Map(resultats.map((r) => [`${r.portee}|${r.fichier}|${r.type}|${r.ligne}|${r.extrait}`, r])).values()];
const parType = new Map();
for (const r of uniques) parType.set(r.type, (parType.get(r.type) ?? 0) + 1);

if (JSON_OUT) {
  console.log(JSON.stringify({ ok: uniques.length === 0, fichiersSuivis: suivis.length, revisions, auteurs: Object.fromEntries(auteurs), trouvailles: uniques }, null, 2));
} else {
  console.log(`verif-publication : ${suivis.length} fichiers suivis${AVEC_HISTORIQUE ? `, ${revisions} révisions` : ''}`);
  if (AVEC_HISTORIQUE) {
    console.log('Identités d’auteur dans l’historique (information, ne fait pas échouer) :');
    for (const [a, n] of auteurs) console.log(`  ${n} × ${a.replace(/^(.{2})[^<]*@/, '$1…@')}`);
  }
  if (uniques.length === 0) console.log('OK : aucune adresse e-mail réelle, clé, numéro ni chemin personnel.');
  else {
    console.log(`ÉCHEC : ${uniques.length} trouvaille(s)`);
    for (const [t, n] of parType) console.log(`  ${n} × ${t}`);
    for (const r of uniques.slice(0, 80)) console.log(`  [${r.portee}] ${r.fichier}${r.ligne ? `:${r.ligne}` : ''}  ${r.type}  ${r.extrait}`);
    if (uniques.length > 80) console.log(`  … et ${uniques.length - 80} autres (utiliser --json)`);
  }
}
process.exit(uniques.length === 0 ? 0 : 1);
