import { exiger } from '@/lib/agence/session';
import { ok, traiter } from '@/lib/agence/api';
import { repo } from '@/lib/agence/service';
import { listerComptes } from '@/lib/comptes';
import { statsEquipe } from '@/lib/agence/equipe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Ce que chaque personne a en main et ce qu'elle a fait ces 7 derniers jours. Admin seulement. */
export async function GET(req: Request) {
  const g = exiger(req, 'equipe');
  if (g.refus) return g.refus;
  return traiter(() => {
    const r = repo();
    const comptes = listerComptes().filter((c) => c.actif).map((c) => ({ identifiant: c.identifiant, nom: c.nom, role: c.role }));
    return ok({
      equipe: statsEquipe(
        { comptes, contacts: r.contacts.all(), entreprises: r.entreprises.all(), activites: r.activites.all(), rdv: r.rdv.all(), opportunites: r.opportunites.all() },
        new Date(),
      ),
    });
  });
}
