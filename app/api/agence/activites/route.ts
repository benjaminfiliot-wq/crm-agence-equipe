import { z } from 'zod';
import { exiger } from '@/lib/agence/session';
import { acteurDe, corps, limiteDeRequete, ok, personneDeRequete, traiter } from '@/lib/agence/api';
import { exigerPropre, journaliser, nouvelId, repo, RefusMetier } from '@/lib/agence/service';
import { activiteEstA, dePersonne } from '@/lib/agence/perimetre';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Les activités (appels, notes) de la personne : auteur ou responsable. L'admin voit toute l'équipe, ou une personne (`?personne=`). */
export async function GET(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(() => {
    const contactId = new URL(req.url).searchParams.get('contact');
    const r = repo();
    const toutes = contactId ? r.activites.all('WHERE contact_id = ?', contactId) : r.activites.all();
    return ok({ activites: dePersonne(toutes, personneDeRequete(req, g.utilisateur), activiteEstA).slice(0, limiteDeRequete(req, 500, 2000)) });
  });
}

const Note = z.object({
  contactId: z.string().max(80).nullable().default(null), entrepriseId: z.string().max(80).nullable().default(null),
  opportuniteId: z.string().max(80).nullable().default(null), type: z.enum(['note', 'email']).default('note'), notes: z.string().min(1).max(4000),
});

/** Une note ou un e-mail consigné à la main (les appels passent par /api/agence/appels). Auteur = soi, responsable = le propriétaire de l'objet. */
export async function POST(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Note);
    const a = acteurDe(g.utilisateur);
    const r = repo();
    const contact = b.contactId ? r.contacts.get(b.contactId) : null;
    if (b.contactId && !contact) throw new RefusMetier('contact inconnu', 404);
    const entreprise = b.entrepriseId ? r.entreprises.get(b.entrepriseId) : null;
    if (b.entrepriseId && !entreprise) throw new RefusMetier('entreprise inconnue', 404);
    const opp = b.opportuniteId ? r.opportunites.get(b.opportuniteId) : null;
    if (b.opportuniteId && !opp) throw new RefusMetier('opportunité inconnue', 404);
    if (contact) exigerPropre(a, 'contact', contact);
    if (entreprise) exigerPropre(a, 'entreprise', entreprise);
    if (opp) exigerPropre(a, 'opportunite', opp);
    const act = r.transaction(() => {
      const ligne = r.activites.upsert({
        id: nouvelId('act'), ...b, auteur: a.identifiant, responsable: contact?.proprietaire ?? entreprise?.proprietaire ?? opp?.proprietaire ?? a.identifiant,
        resultat: null, dureeMinutes: null, rappelLe: null, le: new Date().toISOString(), demo: false,
      });
      journaliser(r, {
        acteur: a.identifiant, action: 'note', objetType: contact ? 'contact' : entreprise ? 'entreprise' : 'opportunite',
        objetId: contact?.id ?? entreprise?.id ?? opp?.id ?? null, resume: `${b.type === 'note' ? 'Note ajoutée' : 'E-mail consigné'}`, demo: ligne.demo,
      });
      return ligne;
    });
    return ok({ activite: act }, 201);
  });
}
