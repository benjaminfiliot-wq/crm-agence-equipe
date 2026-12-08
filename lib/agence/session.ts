/**
 * Qui fait la requête, côté serveur (node). Utilisé par /api/auth/check (pour le
 * middleware), par chaque route d'API de l'agence et par les pages.
 *
 * Trois cas, dans l'ordre :
 *   1. le cookie est le secret du mot de passe opérateur d'origine (lib/auth.ts) :
 *      l'opérateur, admin ;
 *   2. le cookie est un jeton de session d'un compte (lib/comptes.ts) : ce compte ;
 *   3. aucun mot de passe ni compte n'existe : FounderOS d'origine, ouvert sur
 *      cette machine seulement (le middleware refuse tout autre hôte) : admin local.
 * Sinon : personne (401 sur l'API, page de connexion ailleurs).
 */
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { SESSION_COOKIE } from '@/lib/auth-gate';
import { cookieFromHeader, readAuthState, sameSecret } from '@/lib/auth';
import { compteDeSession, nombreComptes } from '@/lib/comptes';
import { aPermission, peutAcceder, type Permission, type Role } from '@/lib/agence/droits';

export type Utilisateur = { identifiant: string; nom: string; role: Role; doitChanger: boolean; origine: 'compte' | 'operateur' | 'local' };

export const OPERATEUR: Utilisateur = { identifiant: 'operateur', nom: 'Opérateur', role: 'admin', doitChanger: false, origine: 'operateur' };
export const LOCAL: Utilisateur = { identifiant: 'local', nom: 'Opérateur local', role: 'admin', doitChanger: false, origine: 'local' };

export function authConfiguree(): boolean {
  return readAuthState().configured || nombreComptes() > 0;
}

export function resoudreUtilisateur(cookie: string | null | undefined): Utilisateur | null {
  const legacy = readAuthState();
  if (cookie && legacy.configured && legacy.sessionSecret && sameSecret(cookie, legacy.sessionSecret)) return OPERATEUR;
  const c = compteDeSession(cookie);
  if (c) return { identifiant: c.identifiant, nom: c.nom, role: c.role, doitChanger: c.doitChanger, origine: 'compte' };
  if (!legacy.configured && nombreComptes() === 0) return LOCAL;
  return null;
}

export function utilisateurDeRequete(req: Request): Utilisateur | null {
  return resoudreUtilisateur(cookieFromHeader(req.headers.get('cookie'), SESSION_COOKIE));
}

/** Dans une page ou un composant serveur. Hors requête (tests de rendu), lit « pas de cookie ». */
export function utilisateurCourant(): Utilisateur | null {
  let cookie: string | undefined;
  try {
    cookie = cookies().get(SESSION_COOKIE)?.value;
  } catch {
    cookie = undefined;
  }
  return resoudreUtilisateur(cookie);
}

/**
 * Garde d'une route d'API : 401 sans utilisateur, 403 si le rôle n'a pas la
 * permission OU si la route n'est pas sur sa liste (double vérification avec le
 * middleware), 403 aussi tant que le mot de passe initial n'est pas changé.
 */
export function exiger(req: Request, permission: Permission): { utilisateur: Utilisateur; refus?: never } | { utilisateur?: never; refus: NextResponse } {
  const u = utilisateurDeRequete(req);
  if (!u) return { refus: NextResponse.json({ error: 'non connecté' }, { status: 401 }) };
  if (u.doitChanger) return { refus: NextResponse.json({ error: 'changez d’abord votre mot de passe initial' }, { status: 403 }) };
  const path = new URL(req.url, 'http://localhost').pathname;
  if (!aPermission(u.role, permission) || !peutAcceder(u.role, path, req.method)) {
    return { refus: NextResponse.json({ error: 'accès refusé pour ce rôle' }, { status: 403 }) };
  }
  return { utilisateur: u };
}

/**
 * Garde côté serveur des routes d'origine de FounderOS réservées à l'admin
 * (finances, clés, réglages, connexions, sécurité). Le middleware les refuse déjà
 * au rôle prospection-rdv ; ceci est la seconde vérification, dans la route.
 * Null quand la requête peut passer.
 */
export function gardeAdmin(req: Request | undefined, permission: Permission = 'configuration'): NextResponse | null {
  // Sans Request (handlers d'origine sans paramètre), le cookie se lit par next/headers.
  const u = req ? utilisateurDeRequete(req) : utilisateurCourant();
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!aPermission(u.role, permission)) return NextResponse.json({ error: 'accès refusé pour ce rôle' }, { status: 403 });
  return null;
}
