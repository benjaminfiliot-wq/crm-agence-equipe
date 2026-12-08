import { z } from 'zod';
import { exiger } from '@/lib/agence/session';
import { acteurDe, corps, ok, personneDeRequete, traiter } from '@/lib/agence/api';
import { repo, RefusMetier } from '@/lib/agence/service';
import { creerProjet, modifierProjet, projetsVisibles } from '@/lib/agence/livraison';
import { EtapeLivraisonSchema } from '@/lib/agence/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Projets, jalons, incidents et journal des changements d'étape (pipeline de livraison), en lecture, bornés au périmètre : l'admin voit
 * tout (ou une personne, `?personne=`), un prospecteur seulement les projets de ses dossiers. Aucun montant ici (paiements et coûts :
 * /api/agence/finances). Les écritures (POST, PATCH) sont réservées à l'admin : le rôle « Prospection et RDV » est en lecture seule.
 */
export async function GET(req: Request) {
  const g = exiger(req, 'projets');
  if (g.refus) return g.refus;
  return traiter(() => {
    const r = repo();
    const v = projetsVisibles(r, acteurDe(g.utilisateur), personneDeRequete(req, g.utilisateur));
    const ids = new Set(v.projets.map((p) => p.id));
    return ok({ ...v, etapes: r.etapesProjet.all().filter((e) => ids.has(e.projetId)) });
  });
}

const Nouveau = z.object({
  nom: z.string().trim().min(1).max(200), entrepriseId: z.string().max(80).nullable().default(null), opportuniteId: z.string().max(80).nullable().default(null),
  offreCode: z.string().max(80).nullable().default(null), debut: z.string().max(40).nullable().default(null), finPrevue: z.string().max(40).nullable().default(null),
}).strict();

/** Crée un projet à l'étape « Prérequis » (admin). */
export async function POST(req: Request) {
  const g = exiger(req, 'projets');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Nouveau);
    const r = repo();
    if (b.entrepriseId && !r.entreprises.get(b.entrepriseId)) throw new RefusMetier('entreprise inconnue', 404);
    if (b.opportuniteId && !r.opportunites.get(b.opportuniteId)) throw new RefusMetier('opportunité inconnue', 404);
    if (b.offreCode && !r.offres.get(b.offreCode)) throw new RefusMetier('offre inconnue', 404);
    return ok({ projet: creerProjet(r, { ...b, par: g.utilisateur.identifiant }) }, 201);
  });
}

const Maj = z.object({
  id: z.string().min(1).max(80), etape: EtapeLivraisonSchema.optional(), bloque: z.boolean().optional(), motifBlocage: z.string().trim().max(400).nullable().optional(),
}).strict();

/** Change l'étape ou le blocage d'un projet (admin) ; chaque changement est une ligne du journal des étapes et du journal d'activité. */
export async function PATCH(req: Request) {
  const g = exiger(req, 'projets');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const { id, ...patch } = await corps(req, Maj);
    const r = repo();
    const p = r.projets.get(id);
    if (!p) throw new RefusMetier('projet inconnu', 404);
    return ok({ projet: modifierProjet(r, p, patch, g.utilisateur.identifiant) });
  });
}
