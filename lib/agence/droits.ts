/**
 * Rôles et droits du CRM (idée de rôle « custom sans marges »
prise à Twenty comme concept seulement, rien n'en est repris).
 *
 * Variante d'équipe : le rôle ne dit pas seulement QUELLES pages et routes, il dit aussi DE QUI
 * on voit les données (lib/agence/perimetre.ts) : prospection-rdv ne lit que ses propres appels, RDV,
 * clients, opportunités et notes ; l'admin voit tout, avec un filtre par personne.
 *
 * Pur et sûr pour le runtime edge : le middleware l'appelle sur CHAQUE requête,
 * et chaque route d'API sensible le rappelle côté serveur (lib/agence/session.ts).
 *
 *   admin            le responsable de l'agence : tout.
 *   prospection-rdv  les prospecteurs : lecture et écriture sur Entreprises, Contacts,
 *                    Opportunités, Activités, RDV et Tâches ; lecture des offres
 *                    sans fourchettes et des projets. Rien d'autre : aucune page ni
 *                    route qui n'est pas sur la liste blanche (refus par défaut),
 *                    donc ni Finances, Coûts, Paiements, Abonnements, fourchettes,
 *                    marges, Réglages ni Intégrations.
 */

export const ROLES = ['admin', 'prospection-rdv'] as const;
export type Role = (typeof ROLES)[number];
export const ROLES_LABELS: Record<Role, string> = { admin: 'Admin', 'prospection-rdv': 'Prospection et RDV' };

export const isRole = (v: unknown): v is Role => typeof v === 'string' && (ROLES as readonly string[]).includes(v);

/** Ce qu'une route ou une page exige. */
export type Permission =
  | 'crm' // entreprises, contacts, opportunités, activités, RDV, tâches, liste d'appels
  | 'offres' // catalogue sans fourchettes
  | 'projets' // projets et jalons en lecture
  | 'fourchettes' // fourchettes internes des offres, montants estimés
  | 'finances' // paiements, abonnements, coûts, marges
  | 'equipe' // répartition de l'équipe, réattribution des prospects, journal complet
  | 'configuration'; // réglages, intégrations, comptes, clés

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: ['crm', 'offres', 'projets', 'fourchettes', 'finances', 'equipe', 'configuration'],
  'prospection-rdv': ['crm', 'offres', 'projets'],
};

export function aPermission(role: Role | null | undefined, p: Permission): boolean {
  return !!role && ROLE_PERMISSIONS[role].includes(p);
}

/** Pages ouvertes au rôle prospection-rdv (préfixes exacts ou sous-chemins). */
export const PAGES_PROSPECTION: readonly string[] = [
  '/', '/prospection', '/appels', '/entreprises', '/contacts', '/opportunites', '/rdv', '/journal', '/tasks', '/funnel', '/offres', '/projets', '/suivi', '/compte', '/interdit',
];

/** Routes d'API ouvertes au rôle prospection-rdv (toutes méthodes, sauf `LECTURE_SEULE`). */
export const API_PROSPECTION: readonly string[] = [
  '/api/agence/entreprises', '/api/agence/contacts', '/api/agence/opportunites', '/api/agence/activites', '/api/agence/rdv',
  '/api/agence/appels', '/api/agence/journal', '/api/agence/offres', '/api/agence/projets', '/api/agence/taches', '/api/agence/brief', '/api/agence/vues',
  '/api/tasks', '/api/compte', '/api/auth/logout',
];

/** Sous-ensemble en lecture seule pour prospection-rdv. */
export const LECTURE_SEULE: readonly string[] = ['/api/agence/offres', '/api/agence/projets'];

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

const sous = (pathname: string, prefix: string) => (prefix === '/' ? pathname === '/' : pathname === prefix || pathname.startsWith(`${prefix}/`));

/**
 * La décision de droits pour une requête authentifiée. L'admin passe partout ;
 * prospection-rdv seulement sur sa liste blanche, et en lecture sur les routes
 * en lecture seule. Tout le reste est refusé (403).
 */
export function peutAcceder(role: Role | null | undefined, pathname: string, method = 'GET'): boolean {
  if (role === 'admin') return true;
  if (role !== 'prospection-rdv') return false;
  const p = (pathname.split(/[?#]/)[0] || '/').replace(/(.)\/+$/, '$1');
  if (p.startsWith('/api/')) {
    if (!API_PROSPECTION.some((a) => sous(p, a))) return false;
    if (LECTURE_SEULE.some((a) => sous(p, a)) && !SAFE.has(method.toUpperCase())) return false;
    return true;
  }
  return PAGES_PROSPECTION.some((a) => sous(p, a));
}

/** Les entrées de navigation visibles pour un rôle (le menu suit les droits, mais ne les remplace pas). */
export function hrefVisible(role: Role | null | undefined, href: string): boolean {
  return peutAcceder(role, href, 'GET');
}
