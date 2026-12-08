import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/auth-gate';
import { cookieFromHeader } from '@/lib/auth';
import { fermerSession } from '@/lib/comptes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  // A CRM account's session token is revoked on the server too, not only forgotten by the browser.
  fermerSession(cookieFromHeader(req.headers.get('cookie'), SESSION_COOKIE));
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
