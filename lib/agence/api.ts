/** Petits outils communs aux routes /api/agence/* (réponses JSON, erreurs métier, périmètre de l'appelant). */
import { NextResponse } from 'next/server';
import { ZodError, type ZodTypeAny, type z } from 'zod';
import { RefusMetier } from './service';
import { HorsPerimetre, personneVisee, type Acteur } from './perimetre';
import type { Utilisateur } from './session';

export const ok = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function corps<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  const raw = await req.json().catch(() => null);
  return schema.parse(raw);
}

/** Qui fait la requête, au format du périmètre. */
export const acteurDe = (u: Utilisateur): Acteur => ({ identifiant: u.identifiant, role: u.role });

/** La personne dont on lit les données (`?personne=`) : libre pour l'admin, refusée (403) si ce n'est pas soi pour les autres. */
export const personneDeRequete = (req: Request, u: Utilisateur): string | null =>
  personneVisee(acteurDe(u), new URL(req.url).searchParams.get('personne'));

/** Limite de lignes demandée (`?limite=`), bornée. */
export function limiteDeRequete(req: Request, defaut = 100, max = 500): number {
  const n = Number(new URL(req.url).searchParams.get('limite'));
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : defaut;
}

/** Exécute la route ; une erreur métier, de périmètre ou de validation devient une réponse JSON lisible. */
export async function traiter(fn: () => Promise<Response> | Response): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof RefusMetier) return ok({ error: e.message, ...(e.details ?? {}) }, e.status);
    if (e instanceof HorsPerimetre) return ok({ error: e.message }, 403);
    if (e instanceof ZodError) return ok({ error: 'requête invalide', details: e.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    throw e;
  }
}
