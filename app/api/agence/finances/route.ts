import { exiger } from '@/lib/agence/session';
import { ok } from '@/lib/agence/api';
import { repo } from '@/lib/agence/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Paiements, abonnements et coûts de l'agence : admin seulement (vérifié ici ET dans le middleware). */
export async function GET(req: Request) {
  const g = exiger(req, 'finances');
  if (g.refus) return g.refus;
  const r = repo();
  return ok({ paiements: r.paiements.all(), abonnements: r.abonnements.all(), couts: r.couts.all() });
}
