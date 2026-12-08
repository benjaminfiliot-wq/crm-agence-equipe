import { z } from 'zod';
import { exiger } from '@/lib/agence/session';
import { acteurDe, corps, ok, personneDeRequete, traiter } from '@/lib/agence/api';
import { adminParDefaut, exigerPropre, journaliser, nouvelId, repo, RefusMetier } from '@/lib/agence/service';
import { StatutRdvSchema } from '@/lib/agence/schemas';
import { dePersonne, estAdmin, peutToucher, rdvEstA } from '@/lib/agence/perimetre';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** « Mes RDV » : ceux que la personne a pris ou qu'elle tient. L'admin voit toute l'équipe, ou une personne (`?personne=`). */
export async function GET(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(() => ok({ rdv: dePersonne(repo().rdv.all(), personneDeRequete(req, g.utilisateur), rdvEstA) }));
}

const Nouveau = z.object({
  contactId: z.string().max(80).nullable().default(null), opportuniteId: z.string().max(80).nullable().default(null),
  titre: z.string().max(200).default('Rendez-vous'), debut: z.string().min(10).max(40), notes: z.string().max(4000).default(''),
});

/** Un RDV garde qui l'a pris (l'utilisateur connecté), qui le tient (le responsable de l'opportunité) et quand. */
export async function POST(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Nouveau);
    const a = acteurDe(g.utilisateur);
    if (Number.isNaN(Date.parse(b.debut))) throw new RefusMetier('date de début invalide', 400);
    const r = repo();
    const contact = b.contactId ? r.contacts.get(b.contactId) : null;
    if (b.contactId && !contact) throw new RefusMetier('contact inconnu', 404);
    if (contact) exigerPropre(a, 'contact', contact);
    const opp = b.opportuniteId ? r.opportunites.get(b.opportuniteId) : null;
    if (b.opportuniteId && !opp) throw new RefusMetier('opportunité inconnue', 404);
    if (opp) exigerPropre(a, 'opportunite', opp);
    const rdv = r.transaction(() => {
      const ligne = r.rdv.upsert({
        id: nouvelId('rdv'), ...b, debut: new Date(b.debut).toISOString(), statut: 'prevu', prisPar: a.identifiant,
        prisLe: new Date().toISOString(), responsable: opp?.proprietaire ?? (estAdmin(a) ? a.identifiant : adminParDefaut()), source: 'manuel', uidCalcom: null, demo: false,
      });
      journaliser(r, { acteur: a.identifiant, action: 'rdv_cree', objetType: 'rdv', objetId: ligne.id, resume: `RDV « ${ligne.titre} » le ${ligne.debut.slice(0, 10)}`, demo: ligne.demo });
      return ligne;
    });
    return ok({ rdv }, 201);
  });
}

const Maj = z.object({ id: z.string().min(1).max(80), statut: StatutRdvSchema.optional(), debut: z.string().max(40).optional(), notes: z.string().max(4000).optional() });

export async function PATCH(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const { id, ...patch } = await corps(req, Maj);
    const a = acteurDe(g.utilisateur);
    const r = repo();
    const courant = r.rdv.get(id);
    if (!courant) throw new RefusMetier('rendez-vous inconnu', 404);
    if (!peutToucher(a, courant, rdvEstA)) throw new RefusMetier('ce rendez-vous appartient à un autre membre de l’équipe', 403);
    const rdv = r.transaction(() => {
      const ligne = r.rdv.update(id, patch)!;
      journaliser(r, { acteur: a.identifiant, action: 'rdv_maj', objetType: 'rdv', objetId: id, resume: `RDV « ${ligne.titre} » modifié (${Object.keys(patch).join(', ')})`, demo: ligne.demo });
      return ligne;
    });
    return ok({ rdv });
  });
}
