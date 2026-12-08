import { z } from 'zod';
import { exiger } from '@/lib/agence/session';
import { acteurDe, corps, ok, traiter } from '@/lib/agence/api';
import { reattribuer, repo } from '@/lib/agence/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Corps = z.object({
  objet: z.enum(['contact', 'entreprise', 'opportunite']),
  ids: z.array(z.string().min(1).max(80)).min(1).max(200),
  proprietaire: z.string().min(1).max(40),
});

/**
 * Réattribue des prospects à une autre personne (admin seulement : permission « equipe », vérifiée ici ET dans
 * le middleware). Réattribuer une entreprise emmène tous ses contacts : une entreprise, un prospecteur.
 */
export async function POST(req: Request) {
  const g = exiger(req, 'equipe');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Corps);
    const res = reattribuer(repo(), { ...b, acteur: acteurDe(g.utilisateur).identifiant });
    return ok(res);
  });
}
