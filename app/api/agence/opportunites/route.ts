import { z } from 'zod';
import { exiger } from '@/lib/agence/session';
import { acteurDe, corps, ok, personneDeRequete, traiter } from '@/lib/agence/api';
import { adminParDefaut, changerEtape, creerOpportunite, exigerPropre, journaliser, opportunitePour, repo, RefusMetier } from '@/lib/agence/service';
import { EtapeVenteSchema } from '@/lib/agence/schemas';
import { aPermission } from '@/lib/agence/droits';
import { dePersonne, estAdmin, opportuniteEstA } from '@/lib/agence/perimetre';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Les opportunités de la personne connectée (auteur ou responsable). L'admin voit toute l'équipe, ou une personne
 * (`?personne=`). Le montant estimé interne n'est rendu qu'à l'admin (permission « fourchettes »).
 */
export async function GET(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(() => {
    const lignes = dePersonne(repo().opportunites.all(), personneDeRequete(req, g.utilisateur), opportuniteEstA);
    return ok({ opportunites: lignes.map((o) => opportunitePour(g.utilisateur.role, o)) });
  });
}

const Nouvelle = z.object({
  titre: z.string().min(1).max(200), entrepriseId: z.string().max(80).nullable().default(null), contactId: z.string().max(80).nullable().default(null),
  offreCode: z.string().max(80).nullable().default(null), etape: EtapeVenteSchema.default('qualification'),
  prochaineAction: z.string().max(300).nullable().default(null), prochaineActionLe: z.string().max(40).nullable().default(null),
  montantEstime: z.number().nonnegative().nullable().default(null), source: z.string().max(120).nullable().default(null),
  proprietaire: z.string().max(80).nullable().optional(),
});

/** Auteur = la personne connectée ; responsable = l'admin par défaut (le dossier de l'admin), sauf si l'admin en choisit un autre. */
export async function POST(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Nouvelle);
    const a = acteurDe(g.utilisateur);
    if (b.montantEstime != null && !aPermission(a.role, 'fourchettes')) throw new RefusMetier('montant réservé à l’admin', 403);
    if (!estAdmin(a) && b.proprietaire && b.proprietaire !== adminParDefaut()) throw new RefusMetier('l’attribution est réservée à l’admin', 403);
    const r = repo();
    if (b.contactId) {
      const c = r.contacts.get(b.contactId);
      if (!c) throw new RefusMetier('contact inconnu', 404);
      exigerPropre(a, 'contact', c);
    }
    if (b.entrepriseId) {
      const e = r.entreprises.get(b.entrepriseId);
      if (!e) throw new RefusMetier('entreprise inconnue', 404);
      exigerPropre(a, 'entreprise', e);
    }
    const { proprietaire, ...champs } = b;
    const o = creerOpportunite(r, { ...champs, proprietaire: proprietaire ?? (estAdmin(a) ? a.identifiant : adminParDefaut()), auteur: a.identifiant });
    return ok({ opportunite: opportunitePour(a.role, o) }, 201);
  });
}

const Maj = z.object({
  id: z.string().min(1).max(80), etape: EtapeVenteSchema.optional(), prochaineAction: z.string().max(300).nullable().optional(),
  prochaineActionLe: z.string().max(40).nullable().optional(), reponseEnAttente: z.boolean().optional(),
  offreCode: z.string().max(80).nullable().optional(), montantEstime: z.number().nonnegative().nullable().optional(),
});

/** Un changement d'étape laisse sa ligne dans le journal des étapes (c'est ce que lit le funnel). */
export async function PATCH(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const { id, etape, ...patch } = await corps(req, Maj);
    const a = acteurDe(g.utilisateur);
    if (patch.montantEstime !== undefined && !aPermission(a.role, 'fourchettes')) throw new RefusMetier('montant réservé à l’admin', 403);
    const r = repo();
    const courante = r.opportunites.get(id);
    if (!courante) throw new RefusMetier('opportunité inconnue', 404);
    exigerPropre(a, 'opportunite', courante);
    const o = r.transaction(() => {
      let ligne = courante;
      if (etape && etape !== courante.etape) ligne = changerEtape(r, courante, etape, a.identifiant);
      if (Object.keys(patch).length > 0) {
        ligne = r.opportunites.update(id, { ...patch, majLe: new Date().toISOString() })!;
        journaliser(r, { acteur: a.identifiant, action: 'opportunite_maj', objetType: 'opportunite', objetId: id, resume: `« ${ligne.titre} » modifiée (${Object.keys(patch).join(', ')})`, demo: ligne.demo });
      }
      return ligne;
    });
    return ok({ opportunite: opportunitePour(a.role, o) });
  });
}
