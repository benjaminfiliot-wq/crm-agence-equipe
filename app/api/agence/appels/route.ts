import { z } from 'zod';
import { exiger } from '@/lib/agence/session';
import { acteurDe, corps, limiteDeRequete, ok, personneDeRequete, traiter } from '@/lib/agence/api';
import { enregistrerAppel, repo } from '@/lib/agence/service';
import { ResultatAppelSchema } from '@/lib/agence/schemas';
import { activiteEstA, dePersonne } from '@/lib/agence/perimetre';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** « Mes appels » : les appels passés par la personne (ou pour ses contacts). L'admin voit toute l'équipe, ou une personne (`?personne=`). */
export async function GET(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(() => {
    const appels = repo().activites.all("WHERE type = 'appel'");
    return ok({ appels: dePersonne(appels, personneDeRequete(req, g.utilisateur), activiteEstA).slice(0, limiteDeRequete(req, 200, 1000)) });
  });
}

const Corps = z.object({
  contactId: z.string().min(1).max(80),
  resultat: ResultatAppelSchema,
  notes: z.string().max(4000).optional(),
  rappelLe: z.string().max(40).nullable().optional(),
  rdvDebut: z.string().max(40).nullable().optional(),
  dureeMinutes: z.number().int().min(0).max(600).nullable().optional(),
});

/** Résultat d'appel en un clic (liste du jour, fiche contact) : activité « Appel » + statut + RDV éventuel. Un prospecteur n'appelle que ses contacts. */
export async function POST(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Corps);
    const a = acteurDe(g.utilisateur);
    const res = enregistrerAppel({ ...b, auteur: a.identifiant, role: a.role });
    return ok(res, 201);
  });
}
