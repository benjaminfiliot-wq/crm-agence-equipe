import { NextResponse } from 'next/server';
import { getDb } from '@/lib/data';
import { CRON_HEADER } from '@/lib/cron-loop';
import { defaultJobRunner, runDue } from '@/lib/cron-runner';
import { cronEnabled } from '@/lib/gates';
import { jetonValide } from '@/lib/agence/jeton';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Le tic de la boucle de planification (lib/cron-loop.ts), tel que le CRM d'équipe le reçoit.
 *
 * Route ouverte au middleware, fermée par le secret que la boucle crée au démarrage du processus (`CRM_CRON_INTERNE`) : avec des
 * comptes, la boucle n'a pas de cookie de session à présenter. Sans ce secret (boucle non démarrée), tout est refusé (401).
 * Désactivée aussi tant que GLADOS_CRON n'est pas à 1 (403). Un administrateur lance toujours un tic à la main par /api/cron/tick.
 */
export async function POST(req: Request) {
  if (!jetonValide(process.env.CRM_CRON_INTERNE, req.headers.get(CRON_HEADER))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!cronEnabled()) return NextResponse.json({ error: 'The cron runner is off on this instance.', gate: 'GLADOS_CRON' }, { status: 403 });
  const db = getDb();
  return NextResponse.json(await runDue(db, await defaultJobRunner(db)));
}
