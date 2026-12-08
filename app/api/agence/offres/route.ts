import { exiger } from '@/lib/agence/session';
import { ok } from '@/lib/agence/api';
import { repo } from '@/lib/agence/service';
import { aPermission } from '@/lib/agence/droits';
import { catalogueActif } from '@/lib/agence/catalogue-source';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Le catalogue en service (celui de CRM_CATALOGUE, sinon l'exemple du dépôt : `origine` le dit). Les fourchettes internes et
 * notes de chiffrage ne partent qu'à l'admin ; prospection-rdv reçoit l'offre
 * sans aucun montant (seulement « sur devis » pour le sur mesure).
 */
export async function GET(req: Request) {
  const g = exiger(req, 'offres');
  if (g.refus) return g.refus;
  const offres = repo().offres.all();
  const { origine, message } = catalogueActif();
  if (aPermission(g.utilisateur.role, 'fourchettes')) return ok({ offres, origine, message });
  return ok({
    origine, message,
    offres: offres.map(({ initialMin, initialMax, mensuelMin, mensuelMax, noteChiffrage, ...o }) => ({
      ...o, surDevis: noteChiffrage === 'sur devis selon le besoin',
    })),
  });
}
