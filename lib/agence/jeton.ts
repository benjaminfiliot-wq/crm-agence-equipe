/** Jetons partagés des routes ouvertes à une machine (le site, la boucle de planification). Comparaison à temps constant ; échec fermé. */
import { sameSecret } from '@/lib/auth';

/** Le jeton présenté : `Authorization: Bearer <jeton>` ou `x-crm-jeton`. */
export function jetonPresente(req: Request): string | null {
  const auth = req.headers.get('authorization') ?? '';
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  return (m?.[1] ?? req.headers.get('x-crm-jeton') ?? '').trim() || null;
}

/** Vrai seulement si un jeton attendu existe, est assez long et que le jeton présenté lui est égal. */
export function jetonValide(attendu: string | undefined, present: string | null): boolean {
  if (!attendu || attendu.length < 16 || !present) return false;
  return sameSecret(present, attendu);
}
