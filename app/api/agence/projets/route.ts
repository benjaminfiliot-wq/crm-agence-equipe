import { exiger } from '@/lib/agence/session';
import { ok } from '@/lib/agence/api';
import { repo } from '@/lib/agence/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Projets et jalons (pipeline de livraison) en lecture ; aucun montant ici (paiements et coûts : /api/agence/finances). */
export async function GET(req: Request) {
  const g = exiger(req, 'projets');
  if (g.refus) return g.refus;
  const r = repo();
  return ok({ projets: r.projets.all(), jalons: r.jalons.all(), incidents: r.incidents.all() });
}
