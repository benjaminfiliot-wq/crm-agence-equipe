import { LEmpty, Pressable, SlabCard, SlabTitle } from '@/components/legacy';
import { utilisateurCourant } from '@/lib/agence/session';
import { ROLES_LABELS } from '@/lib/agence/droits';

export const dynamic = 'force-dynamic';

/** Ce que voit un rôle qui ouvre une page hors de ses droits (le middleware répond 403). */
export default function InterditPage({ searchParams = {} }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const u = utilisateurCourant();
  const depuis = typeof searchParams.depuis === 'string' ? searchParams.depuis : null;
  return (
    <div data-l="Interdit" className="l-page">
      <SlabTitle eyebrow="ACCÈS REFUSÉ · 403" title="Accès refusé" meta={u ? `${u.nom} · rôle ${ROLES_LABELS[u.role]}` : 'Non connecté'} />
      <div className="l-stack">
        <SlabCard title="Cette page n’est pas ouverte à votre rôle" sub={depuis ?? undefined} i={1}>
          <LEmpty>
            Les finances, les coûts, les paiements, les abonnements, les fourchettes d’offres, les marges, les réglages et les intégrations sont réservés à
            l’admin. Le refus est appliqué par le serveur, pas seulement par le menu.
          </LEmpty>
          <div className="l-ag-form">
            <Pressable tone="primary" href="/">Revenir à Aujourd’hui</Pressable>
            <Pressable href="/prospection">Ma liste d’appels</Pressable>
          </div>
        </SlabCard>
      </div>
    </div>
  );
}
