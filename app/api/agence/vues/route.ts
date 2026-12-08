import { exiger } from '@/lib/agence/session';
import { acteurDe, ok, personneDeRequete, traiter } from '@/lib/agence/api';
import { repo, opportunitePour, RefusMetier } from '@/lib/agence/service';
import { aPermission } from '@/lib/agence/droits';
import { donneesSuivi } from '@/lib/agence/livraison';
import { compterVues, estVueSuivi, FILTRES_SUIVI, VUES_SUIVI } from '@/lib/agence/suivi';
import type { Opportunite } from '@/lib/agence/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Les vues de suivi : sans-action, reponses, devis, paiements, projets-bloques, incidents. `?vue=` rend les lignes d'une vue ;
 * sans `vue`, le nombre de lignes de chacune. Tout est borné au périmètre du rôle ; « paiements » demande la permission « finances »
 * (403 sinon) et les montants estimés des opportunités sont retirés sans la permission « fourchettes ».
 */
export async function GET(req: Request) {
  const g = exiger(req, 'crm');
  if (g.refus) return g.refus;
  return traiter(() => {
    const role = g.utilisateur.role;
    const d = donneesSuivi(repo(), acteurDe(g.utilisateur), personneDeRequete(req, g.utilisateur));
    const visibles = VUES_SUIVI.filter((v) => aPermission(role, v.permission));
    const vue = new URL(req.url).searchParams.get('vue');
    if (!vue) return ok({ vues: visibles.map((v) => ({ id: v.id, label: v.label })), compteurs: compterVues(d, visibles.map((v) => v.id)) });
    if (!estVueSuivi(vue)) throw new RefusMetier('vue inconnue', 400);
    const def = VUES_SUIVI.find((v) => v.id === vue)!;
    if (!aPermission(role, def.permission)) throw new RefusMetier('accès refusé pour ce rôle', 403);
    const lignes = FILTRES_SUIVI[vue](d).map((l) => (vue === 'sans-action' || vue === 'reponses' || vue === 'devis' ? opportunitePour(role, l as Opportunite) : l));
    return ok({ vue, label: def.label, lignes });
  });
}
