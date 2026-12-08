import { z } from 'zod';
import { exiger } from '@/lib/agence/session';
import { acteurDe, corps, ok, personneDeRequete, traiter } from '@/lib/agence/api';
import { adminParDefaut, exigerPropre, journaliser, nouvelId, repo, RefusMetier } from '@/lib/agence/service';
import { dePersonne, estAdmin, tacheEstA } from '@/lib/agence/perimetre';
import { listerComptes } from '@/lib/comptes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Les tâches de la personne connectée (responsable) ; l'admin voit toute l'équipe, ou une personne (`?personne=`). `?etat=ouvertes` (défaut) ou `toutes`. */
export async function GET(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(() => {
    const toutes = new URL(req.url).searchParams.get('etat') === 'toutes';
    const lignes = dePersonne(repo().taches.all(), personneDeRequete(req, g.utilisateur), tacheEstA);
    return ok({ taches: toutes ? lignes : lignes.filter((t) => !t.faiteLe) });
  });
}

const Nouvelle = z.object({
  titre: z.string().trim().min(1).max(300), opportuniteId: z.string().max(80).nullable().default(null), echeance: z.string().max(40).nullable().default(null),
  responsable: z.string().max(80).optional(),
}).strict();

/** Crée une tâche à la main. Pour soi seulement, sauf l'admin qui peut la confier à un compte actif. */
export async function POST(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Nouvelle);
    const a = acteurDe(g.utilisateur);
    const r = repo();
    const responsable = b.responsable ?? a.identifiant;
    if (!estAdmin(a) && responsable !== a.identifiant) throw new RefusMetier('une tâche ne se confie à quelqu’un d’autre que par l’admin', 403);
    const comptes = listerComptes();
    if (estAdmin(a) && b.responsable && comptes.length > 0 && !comptes.some((c) => c.identifiant === b.responsable && c.actif)) throw new RefusMetier('compte inconnu ou désactivé', 400);
    let demo = false;
    if (b.opportuniteId) {
      const o = r.opportunites.get(b.opportuniteId);
      if (!o) throw new RefusMetier('opportunité inconnue', 404);
      exigerPropre(a, 'opportunite', o);
      demo = o.demo;
    }
    const now = new Date();
    const t = r.transaction(() => {
      const ligne = r.taches.upsert({ id: nouvelId('tch'), titre: b.titre, responsable, opportuniteId: b.opportuniteId, origine: 'manuelle', creeLe: now.toISOString(), echeance: b.echeance, faiteLe: null, demo });
      journaliser(r, { acteur: a.identifiant, action: 'tache_cree', objetType: 'tache', objetId: ligne.id, resume: `Tâche « ${ligne.titre} » pour ${responsable}`, now, demo });
      return ligne;
    });
    return ok({ tache: t }, 201);
  });
}

const Maj = z.object({ id: z.string().min(1).max(80), faite: z.boolean() }).strict();

/** Marque une tâche faite (ou la rouvre) : son responsable, ou l'admin. */
export async function PATCH(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(async () => {
    const b = await corps(req, Maj);
    const a = acteurDe(g.utilisateur);
    const r = repo();
    const t = r.taches.get(b.id);
    if (!t) throw new RefusMetier('tâche inconnue', 404);
    if (!estAdmin(a) && t.responsable !== a.identifiant) throw new RefusMetier('cette tâche est confiée à quelqu’un d’autre', 403);
    if (!!t.faiteLe === b.faite) return ok({ tache: t });
    const now = new Date();
    const maj = r.transaction(() => {
      const ligne = r.taches.update(t.id, { faiteLe: b.faite ? now.toISOString() : null })!;
      journaliser(r, { acteur: a.identifiant, action: 'tache_faite', objetType: 'tache', objetId: t.id, resume: `Tâche « ${t.titre} » ${b.faite ? 'faite' : 'rouverte'}`, now, demo: t.demo });
      return ligne;
    });
    return ok({ tache: maj });
  });
}
