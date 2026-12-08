import { exiger } from '@/lib/agence/session';
import { ok, traiter } from '@/lib/agence/api';
import { appliquerReservations } from '@/lib/agence/service';
import { calcomKey, pullReservations, reservationsDemo } from '@/lib/connectors/calcom';
import { isFilming } from '@/lib/demo-mode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Lecture des réservations Cal.com → RDV du CRM (admin, configuration). Aucun
 * webhook : cette route est appelée à la main depuis Intégrations ou par un
 * planificateur local. En démo : des réservations fictives, aucun appel réseau.
 */
export async function POST(req: Request) {
  const g = exiger(req, 'configuration');
  if (g.refus) return g.refus;
  return traiter(async () => {
    if (isFilming()) return ok({ demo: true, ...appliquerReservations(reservationsDemo(), { demo: true, acteur: g.utilisateur.identifiant }) });
    if (!calcomKey()) return ok({ error: 'Cal.com non configuré : CALCOM_API_KEY absente' }, 409);
    const reservations = await pullReservations();
    return ok({ demo: false, ...appliquerReservations(reservations, { demo: false, acteur: g.utilisateur.identifiant }) });
  });
}
