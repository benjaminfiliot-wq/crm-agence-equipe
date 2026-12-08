import { z } from 'zod';
import { exiger } from '@/lib/agence/session';
import { acteurDe, corps, ok, personneDeRequete, traiter } from '@/lib/agence/api';
import { exigerPropre, journaliser, nouvelId, repo, RefusMetier } from '@/lib/agence/service';
import { StatutProspectionSchema } from '@/lib/agence/schemas';
import { trouverContact } from '@/lib/agence/doublons';
import { contactEstA, dePersonne, estAdmin } from '@/lib/agence/perimetre';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** « Mes clients » : les contacts de la personne connectée. L'admin voit toute l'équipe, ou une personne (`?personne=`). */
export async function GET(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(() => ok({ contacts: dePersonne(repo().contacts.all(), personneDeRequete(req, g.utilisateur), contactEstA) }));
}

const Nouveau = z.object({
  prenom: z.string().max(120).default(''), nom: z.string().min(1).max(120), entrepriseId: z.string().max(80).nullable().default(null),
  fonction: z.string().max(120).nullable().default(null), telephone: z.string().max(40).nullable().default(null),
  email: z.string().max(200).nullable().default(null), proprietaire: z.string().max(80).nullable().optional(),
  sourceListe: z.string().max(200).nullable().default(null), notes: z.string().max(4000).default(''),
});

/** Crée un contact. Refuse un doublon (même e-mail, même téléphone, ou même nom dans l'entreprise) et dit à qui il est. */
export async function POST(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Nouveau);
    const a = acteurDe(g.utilisateur);
    const r = repo();
    const entreprise = b.entrepriseId ? r.entreprises.get(b.entrepriseId) : null;
    if (b.entrepriseId && !entreprise) throw new RefusMetier('entreprise inconnue', 404);
    if (entreprise) exigerPropre(a, 'entreprise', entreprise);
    const existant = trouverContact(r.contacts.all(), b);
    if (existant) {
      throw new RefusMetier('ce contact existe déjà : pas de doublon d’appel', 409, {
        doublon: { type: 'contact', id: existant.id, nom: `${existant.prenom} ${existant.nom}`.trim(), proprietaire: existant.proprietaire },
      });
    }
    if (!estAdmin(a) && b.proprietaire && b.proprietaire !== a.identifiant) throw new RefusMetier('l’attribution à quelqu’un d’autre est réservée à l’admin', 403);
    const now = new Date().toISOString();
    const { proprietaire, ...champs } = b;
    const c = r.transaction(() => {
      const ligne = r.contacts.upsert({
        id: nouvelId('ct'), ...champs, proprietaire: proprietaire ?? entreprise?.proprietaire ?? a.identifiant, statutProspection: 'a_appeler', tentatives: 0,
        prochainRappel: null, demo: false, creeLe: now, majLe: now,
      });
      journaliser(r, { acteur: a.identifiant, action: 'contact_cree', objetType: 'contact', objetId: ligne.id, resume: `Contact ${`${ligne.prenom} ${ligne.nom}`.trim()} créé`, demo: ligne.demo });
      return ligne;
    });
    return ok({ contact: c }, 201);
  });
}

const Maj = z.object({
  id: z.string().min(1).max(80),
  statutProspection: StatutProspectionSchema.optional(), proprietaire: z.string().max(80).nullable().optional(),
  prochainRappel: z.string().max(40).nullable().optional(), notes: z.string().max(4000).optional(),
  telephone: z.string().max(40).nullable().optional(), email: z.string().max(200).nullable().optional(),
  fonction: z.string().max(120).nullable().optional(),
});

/** Mise à jour d'un contact (dont « ne plus appeler », définitif côté liste d'appels). Seul l'admin réattribue. */
export async function PATCH(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const { id, ...patch } = await corps(req, Maj);
    const a = acteurDe(g.utilisateur);
    const r = repo();
    const courant = r.contacts.get(id);
    if (!courant) throw new RefusMetier('contact inconnu', 404);
    exigerPropre(a, 'contact', courant);
    if (patch.proprietaire !== undefined && patch.proprietaire !== courant.proprietaire && !estAdmin(a)) {
      throw new RefusMetier('la réattribution est réservée à l’admin', 403);
    }
    const c = r.transaction(() => {
      const ligne = r.contacts.update(id, { ...patch, majLe: new Date().toISOString() })!;
      journaliser(r, { acteur: a.identifiant, action: 'contact_maj', objetType: 'contact', objetId: id, resume: `${`${ligne.prenom} ${ligne.nom}`.trim()} modifié (${Object.keys(patch).join(', ')})`, demo: ligne.demo });
      return ligne;
    });
    return ok({ contact: c });
  });
}
