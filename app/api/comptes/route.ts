import { NextResponse } from 'next/server';
import { z } from 'zod';
import { listerComptes, reinitialiserMotDePasse } from '@/lib/comptes';
import { exiger } from '@/lib/agence/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Comptes du CRM : liste (sans hachage) et réinitialisation d'un mot de passe. Admin seulement (configuration). */
export async function GET(req: Request) {
  const g = exiger(req, 'configuration');
  if (g.refus) return g.refus;
  return NextResponse.json({ comptes: listerComptes() });
}

/**
 * Réinitialise le mot de passe d'un compte : un mot de passe temporaire est
 * renvoyé UNE fois à l'admin (jamais journalisé ni stocké en clair) ; le
 * changement est imposé à la connexion suivante et ses sessions sont fermées.
 */
export async function POST(req: Request) {
  const g = exiger(req, 'configuration');
  if (g.refus) return g.refus;
  const parsed = z.object({ action: z.literal('reinitialiser'), identifiant: z.string().min(1).max(40) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'requête invalide' }, { status: 400 });
  try {
    const temporaire = reinitialiserMotDePasse(parsed.data.identifiant);
    return NextResponse.json({ ok: true, temporaire }, { headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'refusé' }, { status: 404 });
  }
}
