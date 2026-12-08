/**
 * Contexte commun des pages de l'agence (composants serveur). Le middleware a
 * déjà filtré la requête ; la page revérifie la permission (défense en
 * profondeur) et renvoie vers /interdit sinon.
 */
import { redirect } from 'next/navigation';
import { listerComptes } from '@/lib/comptes';
import { isFilming } from '@/lib/demo-mode';
import { aPermission, type Permission } from './droits';
import { repo } from './service';
import { HorsPerimetre, personneVisee } from './perimetre';
import { utilisateurCourant, type Utilisateur } from './session';

export function contextePage(permission: Permission): { u: Utilisateur; demo: boolean; r: ReturnType<typeof repo> } {
  const u = utilisateurCourant();
  if (!u) redirect('/login');
  if (!aPermission(u.role, permission)) redirect('/interdit');
  return { u, demo: isFilming(), r: repo() };
}

const NOMS_CONNUS: Record<string, string> = { directeur: 'Directeur', 'chef-projet': 'Chef de projet', commercial: 'Commercial', calcom: 'Cal.com', site: 'Site (demande entrante)', systeme: 'Automatique' };

/** Nom affiché d'un identifiant (compte connu, sinon un nom par défaut). */
export function nomsPersonnes(): (identifiant: string | null | undefined) => string {
  const comptes = new Map(listerComptes().map((c) => [c.identifiant, c.nom]));
  return (id) => (id ? comptes.get(id) ?? NOMS_CONNUS[id] ?? id : '—');
}

/** Les propriétaires possibles d'un contact : les comptes du CRM, sinon l'équipe de la démo. */
export function proprietaires(): string[] {
  const c = listerComptes().map((x) => x.identifiant);
  return c.length ? c : ['directeur', 'chef-projet', 'commercial'];
}

/** L'équipe affichable (filtres par personne de l'admin) : les comptes actifs, sinon l'équipe de la démo. */
export function equipeAffichee(): { identifiant: string; nom: string }[] {
  const comptes = listerComptes().filter((c) => c.actif);
  if (comptes.length) return comptes.map((c) => ({ identifiant: c.identifiant, nom: c.nom }));
  return ['directeur', 'chef-projet', 'commercial'].map((identifiant) => ({ identifiant, nom: NOMS_CONNUS[identifiant] }));
}

/**
 * La personne dont une page montre les données (`?personne=`) : libre pour l'admin (vide = toute l'équipe),
 * toujours soi-même pour les autres ; demander quelqu'un d'autre renvoie à la page d'accès refusé.
 */
export function personneDePage(u: Utilisateur, searchParams: Record<string, string | string[] | undefined> = {}): string | null {
  const demandee = typeof searchParams.personne === 'string' ? searchParams.personne : null;
  try {
    return personneVisee({ identifiant: u.identifiant, role: u.role }, demandee);
  } catch (e) {
    if (e instanceof HorsPerimetre) redirect('/interdit');
    throw e;
  }
}
