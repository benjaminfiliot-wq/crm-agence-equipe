#!/usr/bin/env node
/**
 * Sauvegarde et restauration des bases du CRM. Voir docs/HEBERGEMENT.md (procédure) et scripts/sauvegarde-lib.mjs (ce que ça garantit).
 *
 *   node scripts/sauvegarde.mjs sauvegarder <dossier-de-sortie>     copie à chaud, cohérente, vérifiée ; peut tourner pendant que le CRM sert
 *   node scripts/sauvegarde.mjs verifier <dossier-de-sauvegarde>    contrôle empreintes et intégrité, n'écrit rien
 *   node scripts/sauvegarde.mjs restaurer <dossier-de-sauvegarde> --oui    remplace les bases ; le CRM doit être ARRÊTÉ
 *
 * Les chemins des bases suivent l'application : GLADOS_DB (sinon data/glados.db) et CRM_COMPTES_DB (sinon .crm-comptes/comptes.db).
 */
import { restaurer, sauvegarder, verifier, cheminsBases } from './sauvegarde-lib.mjs';

const [commande, argument, ...reste] = process.argv.slice(2);

function aide(code) {
  console.error('Usage : sauvegarde.mjs sauvegarder <sortie> | verifier <sauvegarde> | restaurer <sauvegarde> --oui');
  process.exit(code);
}

try {
  if (commande === 'sauvegarder' && argument) {
    const { dossier, manifeste } = await sauvegarder({ sortie: argument });
    console.log(`Sauvegarde écrite dans ${dossier}`);
    for (const [nom, f] of Object.entries(manifeste.fichiers)) console.log(`  ${nom} : ${f.octets} octets, sha256 ${f.sha256.slice(0, 16)}…`);
    if (manifeste.absentes.length) console.log(`  ignorée (base absente) : ${manifeste.absentes.join(', ')}`);
  } else if (commande === 'verifier' && argument) {
    const m = verifier(argument);
    console.log(`Sauvegarde valide (${Object.keys(m.fichiers).join(', ')}), créée le ${m.creeLe}.`);
  } else if (commande === 'restaurer' && argument) {
    const r = restaurer({ dossier: argument, confirme: reste.includes('--oui') });
    console.log(`Restauré : ${r.remplacees.join(', ')}`);
    for (const g of r.gardees) console.log(`  ancienne version gardée dans ${g}`);
    console.log(`Bases visées : ${JSON.stringify(cheminsBases())}. Relancez le CRM.`);
  } else {
    aide(2);
  }
} catch (e) {
  console.error(`Erreur : ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
