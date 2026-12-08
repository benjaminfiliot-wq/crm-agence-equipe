import { exiger } from '@/lib/agence/session';
import { limiteDeRequete, ok, personneDeRequete, traiter } from '@/lib/agence/api';
import { repo } from '@/lib/agence/service';
import { dePersonne, journalEstA } from '@/lib/agence/perimetre';
import { ACTIONS_JOURNAL } from '@/lib/agence/referentiel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Journal d'activité de l'équipe : qui a fait quoi, et quand. L'admin voit toute l'équipe, ou une personne
 * (`?personne=`) ; un prospecteur ne voit que ses propres lignes. `?action=` filtre, `?limite=` borne (100 par défaut).
 */
export async function GET(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(() => {
    const action = new URL(req.url).searchParams.get('action');
    const toutes = repo().journal.all();
    const filtrees = dePersonne(toutes, personneDeRequete(req, g.utilisateur), journalEstA).filter(
      (j) => !action || ((ACTIONS_JOURNAL as readonly string[]).includes(action) && j.action === action),
    );
    return ok({ journal: filtrees.slice(0, limiteDeRequete(req)), total: filtrees.length });
  });
}
