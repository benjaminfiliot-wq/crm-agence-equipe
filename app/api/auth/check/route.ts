import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/auth-gate';
import { cookieFromHeader } from '@/lib/auth';
import { authConfiguree, resoudreUtilisateur } from '@/lib/agence/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The middleware's eyes. Answers whether sign-in is configured (the operator
 * password of lib/auth.ts, or at least one CRM account of lib/comptes.ts),
 * whether the presented cookie is a valid session, and for the CRM role gate
 * the role and whether the initial password must still be changed. Open path
 * by design: it reveals no secret and cannot change state.
 */
export async function GET(req: Request) {
  const configured = authConfiguree();
  const cookie = cookieFromHeader(req.headers.get('cookie'), SESSION_COOKIE);
  const u = configured ? resoudreUtilisateur(cookie) : null;
  return NextResponse.json(
    { configured, authed: !!u, role: u?.role ?? null, mustChange: u?.doitChanger ?? false },
    { headers: { 'cache-control': 'no-store' } },
  );
}
