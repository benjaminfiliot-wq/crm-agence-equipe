/**
 * Crée les comptes du CRM s'ils n'existent pas. Sans configuration,
 * trois comptes de démonstration : `directeur` (admin), `chef-projet` et `commercial` (prospection-rdv). Pour une vraie équipe,
 * donnez la liste dans CRM_COMPTES, sous la forme `identifiant:Nom:rôle`, séparés par des virgules (rôle
 * `admin` ou `prospection-rdv`) :
 *
 *   CRM_COMPTES="direction:Direction:admin,equipe-1:Commercial:prospection-rdv" npm run comptes:init
 *
 * Les mots de passe initiaux sont générés ici et écrits UNIQUEMENT hors du dépôt,
 * dans ~/.crm-agence-secrets/comptes-initiaux.txt (ou CRM_SECRETS_DIR). Ils ne
 * sont jamais affichés. Chaque compte doit changer le sien à la première connexion.
 *
 *   npm run comptes:init
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { comptesDbPath, compte, creerCompte, motDePasseInitial } from '@/lib/comptes';
import { ROLES, isRole, type Role } from '@/lib/agence/droits';

const DEMO: { identifiant: string; nom: string; role: Role }[] = [
  { identifiant: 'directeur', nom: 'Directeur', role: 'admin' },
  { identifiant: 'chef-projet', nom: 'Chef de projet', role: 'prospection-rdv' },
  { identifiant: 'commercial', nom: 'Commercial', role: 'prospection-rdv' },
];

function comptesVoulus(): { identifiant: string; nom: string; role: Role }[] {
  const brut = process.env.CRM_COMPTES?.trim();
  if (!brut) return DEMO;
  return brut.split(',').map((morceau) => {
    const [identifiant, nom, role] = morceau.split(':').map((x) => x.trim());
    if (!identifiant || !nom || !isRole(role)) {
      console.error(`CRM_COMPTES : « ${morceau} » n'est pas de la forme identifiant:Nom:rôle (rôle : ${ROLES.join(' ou ')}).`);
      process.exit(1);
    }
    return { identifiant, nom, role };
  });
}
const COMPTES = comptesVoulus();

const dir = process.env.CRM_SECRETS_DIR ?? path.join(os.homedir(), '.crm-agence-secrets');
const fichier = path.join(dir, 'comptes-initiaux.txt');
const racine = path.resolve(process.cwd());
if (path.resolve(fichier).startsWith(racine + path.sep)) {
  console.error('Refus : le fichier des mots de passe initiaux doit être hors du dépôt.');
  process.exit(1);
}

const crees: string[] = [];
const lignes: string[] = [];
for (const c of COMPTES) {
  if (compte(c.identifiant)) continue;
  const motDePasse = motDePasseInitial();
  creerCompte({ ...c, motDePasse });
  crees.push(c.identifiant);
  lignes.push(`${c.identifiant}\t${c.role}\t${motDePasse}`);
}

if (lignes.length > 0) {
  fs.mkdirSync(dir, { recursive: true });
  const entete = `# CRM de l'agence : mots de passe initiaux (${new Date().toISOString()}), à changer à la première connexion.\n# Base des comptes : ${comptesDbPath()}\n`;
  fs.appendFileSync(fichier, `${entete}${lignes.join('\n')}\n`, { mode: 0o600 });
}
console.log(crees.length ? `Comptes créés : ${crees.join(', ')}. Mots de passe initiaux écrits dans ${fichier}.` : 'Les comptes existent déjà ; rien à faire.');
