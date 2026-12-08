import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SESSION_COOKIE } from '@/lib/auth-gate';
import { clearFailures, clientKey, recordFailure, sessionCookieOptions, throttled } from '@/lib/auth';
import { changerMotDePasse, verifierConnexion } from '@/lib/comptes';
import { utilisateurDeRequete } from '@/lib/agence/session';
import { journaliser, repo } from '@/lib/agence/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Changement de son propre mot de passe (comptes du CRM). Imposé à la première
 * connexion : tant qu'il n'est pas fait, le middleware ne laisse passer que cette
 * route et sa page. L'ancien mot de passe est redemandé, même avec une session.
 */
const Corps = z.object({ actuel: z.string().min(1).max(512), nouveau: z.string().max(512) });

export async function POST(req: Request) {
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return NextResponse.json({ error: 'JSON attendu' }, { status: 415 });
  }
  const u = utilisateurDeRequete(req);
  if (!u) return NextResponse.json({ error: 'non connecté' }, { status: 401 });
  if (u.origine !== 'compte') return NextResponse.json({ error: 'réservé aux comptes du CRM (le mot de passe opérateur se gère dans Réglages)' }, { status: 409 });
  const parsed = Corps.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'requête invalide' }, { status: 400 });
  const key = clientKey(req);
  if (throttled(key)) return NextResponse.json({ error: 'trop d’essais — patientez une minute' }, { status: 429 });
  if (!verifierConnexion(u.identifiant, parsed.data.actuel)) {
    recordFailure(key);
    return NextResponse.json({ error: 'mot de passe actuel incorrect' }, { status: 401 });
  }
  clearFailures(key);
  if (parsed.data.nouveau === parsed.data.actuel) return NextResponse.json({ error: 'le nouveau mot de passe doit être différent' }, { status: 400 });
  try {
    const jeton = changerMotDePasse(u.identifiant, parsed.data.nouveau);
    try {
      journaliser(repo(), { acteur: u.identifiant, action: 'mot_de_passe', objetType: 'compte', objetId: u.identifiant, resume: 'Mot de passe changé' });
    } catch {
      // le journal ne doit jamais empêcher de changer son mot de passe
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, jeton, sessionCookieOptions());
    return res;
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'refusé' }, { status: 400 });
  }
}
