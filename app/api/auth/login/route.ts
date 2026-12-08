import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SESSION_COOKIE } from '@/lib/auth-gate';
import {
  checkPassword,
  clearFailures,
  clientKey,
  readAuthState,
  recordFailure,
  sessionCookieOptions,
  throttled,
} from '@/lib/auth';
import { nombreComptes, ouvrirSession, verifierConnexion } from '@/lib/comptes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Sign in. With an `identifiant`: a CRM account (lib/comptes.ts), and the
 * cookie carries a fresh session token. Without one: FounderOS's original
 * operator password (lib/auth.ts), and the cookie carries the session secret.
 */
export async function POST(req: Request) {
  const state = readAuthState();
  const legacy = state.configured && !!state.sessionSecret;
  if (!legacy && nombreComptes() === 0) {
    return NextResponse.json(
      { error: 'no password is set — open the console on the machine it runs on and set one in Setup' },
      { status: 409 },
    );
  }

  const key = clientKey(req);
  if (throttled(key)) {
    return NextResponse.json({ error: 'too many attempts — wait a minute' }, { status: 429 });
  }

  const parsed = z
    .object({ identifiant: z.string().trim().toLowerCase().min(1).max(40).optional(), password: z.string().min(1).max(512) })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'bad request' }, { status: 400 });

  if (parsed.data.identifiant) {
    const compte = verifierConnexion(parsed.data.identifiant, parsed.data.password);
    if (!compte) {
      recordFailure(key);
      return NextResponse.json({ error: 'identifiant ou mot de passe incorrect' }, { status: 401 });
    }
    clearFailures(key);
    const res = NextResponse.json({ ok: true, doitChanger: compte.doitChanger });
    res.cookies.set(SESSION_COOKIE, ouvrirSession(compte.identifiant), sessionCookieOptions());
    return res;
  }

  if (!legacy || !checkPassword(parsed.data.password)) {
    recordFailure(key);
    return NextResponse.json({ error: 'wrong password' }, { status: 401 });
  }

  clearFailures(key);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, state.sessionSecret!, sessionCookieOptions());
  return res;
}
