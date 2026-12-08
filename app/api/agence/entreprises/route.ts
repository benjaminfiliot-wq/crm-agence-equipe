import { z } from 'zod';
import { exiger } from '@/lib/agence/session';
import { acteurDe, corps, ok, personneDeRequete, traiter } from '@/lib/agence/api';
import { exigerPropre, journaliser, nouvelId, repo, RefusMetier } from '@/lib/agence/service';
import { PalierSchema, StatutProspectionSchema, type Entreprise } from '@/lib/agence/schemas';
import { appelsParEntreprise, trouverEntreprise } from '@/lib/agence/doublons';
import { dePersonne, entrepriseEstA, estAdmin } from '@/lib/agence/perimetre';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * « Mes clients » : les entreprises de la personne connectée (l'admin voit toute l'équipe, ou une personne
 * avec `?personne=`). `?annuaire=1` donne à tous les rôles la liste de TOUTES les entreprises, réduite à ce qu'il
 * faut pour ne pas faire un doublon d'appel : nom, ville, statut, qui l'a, qui l'a déjà appelée.
 */
export async function GET(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(() => {
    const a = acteurDe(g.utilisateur);
    const r = repo();
    const appels = appelsParEntreprise(r.activites.all());
    const avecAppel = (e: Entreprise) => {
      const d = appels.get(e.id);
      return { dernierAppel: d ? { par: d.dernierPar, le: d.dernierLe, total: d.total, parPersonne: d.parPersonne } : null };
    };
    if (new URL(req.url).searchParams.get('annuaire') === '1') {
      const toutes = r.entreprises.all().map((e) =>
        estAdmin(a) || entrepriseEstA(e, a.identifiant)
          ? { ...e, ...avecAppel(e), restreint: false }
          : {
            id: e.id, nom: e.nom, niche: e.niche, ville: e.ville, statutProspection: e.statutProspection, proprietaire: e.proprietaire,
            ...avecAppel(e), restreint: true,
          });
      return ok({ entreprises: toutes });
    }
    const mes = dePersonne(r.entreprises.all(), personneDeRequete(req, g.utilisateur), entrepriseEstA);
    return ok({ entreprises: mes.map((e) => ({ ...e, ...avecAppel(e), restreint: false })) });
  });
}

const Nouvelle = z.object({
  nom: z.string().min(1).max(200), niche: z.string().max(120).nullable().default(null), taille: z.string().max(60).nullable().default(null),
  ville: z.string().max(120).nullable().default(null), telephone: z.string().max(40).nullable().default(null),
  site: z.string().max(300).nullable().default(null), palier: PalierSchema.nullable().default(null),
  sourceListe: z.string().max(200).nullable().default(null), notes: z.string().max(4000).default(''),
  proprietaire: z.string().max(80).nullable().optional(),
});

/** Crée une entreprise. Refuse un doublon (même nom, ou même téléphone) et dit à qui elle est attribuée. */
export async function POST(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Nouvelle);
    const a = acteurDe(g.utilisateur);
    const r = repo();
    const existante = trouverEntreprise(r.entreprises.all(), b);
    if (existante) {
      const d = appelsParEntreprise(r.activites.all()).get(existante.id);
      throw new RefusMetier('cette entreprise existe déjà : pas de doublon d’appel', 409, {
        doublon: { type: 'entreprise', id: existante.id, nom: existante.nom, proprietaire: existante.proprietaire, dernierAppelPar: d?.dernierPar ?? null, dernierAppelLe: d?.dernierLe ?? null },
      });
    }
    if (!estAdmin(a) && b.proprietaire && b.proprietaire !== a.identifiant) {
      throw new RefusMetier('l’attribution à quelqu’un d’autre est réservée à l’admin', 403);
    }
    const now = new Date().toISOString();
    const { proprietaire, ...champs } = b;
    const e = r.transaction(() => {
      const ligne = r.entreprises.upsert({
        id: nouvelId('ent'), ...champs, statutProspection: 'a_appeler', proprietaire: proprietaire ?? a.identifiant, tentatives: 0,
        prochainRappel: null, demo: false, creeLe: now, majLe: now,
      });
      journaliser(r, { acteur: a.identifiant, action: 'entreprise_cree', objetType: 'entreprise', objetId: ligne.id, resume: `Entreprise « ${ligne.nom} » créée`, demo: ligne.demo });
      return ligne;
    });
    return ok({ entreprise: e }, 201);
  });
}

const Maj = z.object({
  id: z.string().min(1).max(80), statutProspection: StatutProspectionSchema.optional(),
  proprietaire: z.string().max(80).nullable().optional(), notes: z.string().max(4000).optional(),
});

/** « Ne plus appeler » posé sur l'entreprise vaut pour tous ses contacts (lib/agence/prospection.ts enOpposition). */
export async function PATCH(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const { id, ...patch } = await corps(req, Maj);
    const a = acteurDe(g.utilisateur);
    const r = repo();
    const courante = r.entreprises.get(id);
    if (!courante) throw new RefusMetier('entreprise inconnue', 404);
    exigerPropre(a, 'entreprise', courante);
    if (patch.proprietaire !== undefined && patch.proprietaire !== courante.proprietaire && !estAdmin(a)) {
      throw new RefusMetier('la réattribution est réservée à l’admin', 403);
    }
    const e = r.transaction(() => {
      const ligne = r.entreprises.update(id, { ...patch, majLe: new Date().toISOString() })!;
      const champs = Object.keys(patch).join(', ');
      journaliser(r, { acteur: a.identifiant, action: 'entreprise_maj', objetType: 'entreprise', objetId: id, resume: `« ${ligne.nom} » modifiée (${champs})`, demo: ligne.demo });
      return ligne;
    });
    return ok({ entreprise: e });
  });
}
