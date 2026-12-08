import { exiger } from '@/lib/agence/session';
import { acteurDe, ok, personneDeRequete, traiter } from '@/lib/agence/api';
import { opportunitePour, repo } from '@/lib/agence/service';
import { briefDe } from '@/lib/agence/automatisations';
import { resumeBrief } from '@/lib/agence/suivi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Brief du matin de la personne connectée : rappels en retard, RDV du jour, opportunités sans prochaine action, demandes reçues du site,
 * tâches ouvertes. Borné au périmètre : un prospecteur ne reçoit que le sien (`?personne=` d'un autre : 403), l'admin celui de l'équipe
 * ou d'une personne. Des comptes, aucun modèle de langage.
 */
export async function GET(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(() => {
    const b = briefDe(repo(), acteurDe(g.utilisateur), personneDeRequete(req, g.utilisateur));
    const role = g.utilisateur.role;
    return ok({
      brief: {
        ...b, resume: resumeBrief(b), sansProchaineAction: b.sansProchaineAction.map((o) => opportunitePour(role, o)),
        demandes: b.demandes.map((l) => ({ ...l, opportunite: opportunitePour(role, l.opportunite) })),
      },
    });
  });
}
