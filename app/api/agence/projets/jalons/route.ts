import { z } from 'zod';
import { exiger } from '@/lib/agence/session';
import { corps, ok, traiter } from '@/lib/agence/api';
import { repo, RefusMetier } from '@/lib/agence/service';
import { cocherJalon, creerJalon } from '@/lib/agence/livraison';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Nouveau = z.object({ projetId: z.string().min(1).max(80), titre: z.string().trim().min(1).max(200), echeance: z.string().max(40).nullable().default(null) }).strict();

/** Ajoute un jalon à un projet (admin : le rôle « Prospection et RDV » est en lecture seule sur /api/agence/projets). */
export async function POST(req: Request) {
  const g = exiger(req, 'projets');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Nouveau);
    const r = repo();
    const p = r.projets.get(b.projetId);
    if (!p) throw new RefusMetier('projet inconnu', 404);
    return ok({ jalon: creerJalon(r, p, b, g.utilisateur.identifiant) }, 201);
  });
}

const Coche = z.object({ id: z.string().min(1).max(80), fait: z.boolean() }).strict();

/** Coche ou décoche un jalon (admin). */
export async function PATCH(req: Request) {
  const g = exiger(req, 'projets');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Coche);
    const r = repo();
    const j = r.jalons.get(b.id);
    if (!j) throw new RefusMetier('jalon inconnu', 404);
    return ok({ jalon: cocherJalon(r, j, b.fait, g.utilisateur.identifiant) });
  });
}
