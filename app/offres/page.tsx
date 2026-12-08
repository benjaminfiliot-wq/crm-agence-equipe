import { Badge, Chip, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { contextePage } from '@/lib/agence/page';
import { aPermission } from '@/lib/agence/droits';
import { fourchetteTexte, SUR_DEVIS } from '@/lib/agence/catalogue';
import { catalogueActif } from '@/lib/agence/catalogue-source';
import { PALIERS_LABELS } from '@/lib/agence/referentiel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Catalogue d'offres : celui de l'agence (fichier désigné par CRM_CATALOGUE, hors du dépôt) ou, à défaut, l'exemple fictif
 * du dépôt, signalé « exemple » avec la raison. Toutes les offres sont « hypothèse ». Les fourchettes sont internes et ne
 * s'affichent qu'à l'admin ; le sur mesure est « sur devis selon le besoin ». Les montants d'une proposition viendront du
 * Code Engine (V4:36), jamais d'un modèle.
 */
export default function OffresPage() {
  const { u, r, demo } = contextePage('offres');
  const admin = aPermission(u.role, 'fourchettes');
  const offres = r.offres.all();
  const { origine, message } = catalogueActif();
  const cols = admin
    ? 'minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 0.9fr) 100px minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.2fr)'
    : 'minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 0.9fr) 100px minmax(0, 1.2fr)';
  return (
    <div data-l="Offres" className="l-page">
      <SlabTitle
        eyebrow="VENTES · CATALOGUE"
        title="Offres"
        meta={`${offres.length} offres · l’outil et le sur mesure, par niche · toutes au statut « hypothèse »`}
        right={
          <>
            {demo && <LSampleChip label="DÉMO" />}
            {origine === 'exemple' && <LSampleChip label="EXEMPLE" />}
            <Chip tone={admin ? 'warn' : 'ok'}>{admin ? 'Fourchettes internes visibles (admin)' : 'Sans fourchettes'}</Chip>
          </>
        }
      />
      <div className="l-stack">
        {origine === 'exemple' && (
          <p className="l-muted" data-catalogue-exemple>
            {message} Les offres et les montants ci-dessous sont fictifs : ils ne décrivent aucune offre réelle.
          </p>
        )}
        <SlabCard title="Catalogue" sub={admin ? 'fourchettes historiques, jamais publiques, non validées' : 'on s’adapte à l’interlocuteur : aucun prix ici'} i={1}>
          <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: cols }}>
            <div className="l-ag-tr l-ag-th">
              <span>Offre</span>
              <span>Niche</span>
              <span>Niveau</span>
              <span>Statut</span>
              {admin && <span>Initial</span>}
              {admin && <span>Mensuel</span>}
              <span>Source</span>
            </div>
            {offres.map((o) => {
              const surDevis = o.noteChiffrage === SUR_DEVIS;
              return (
                <div key={o.code} className="l-ag-tr" data-offre={o.code}>
                  <span className="l-ag-cell">
                    {o.nom}
                    <span className="l-sub-line">{PALIERS_LABELS[o.palier]} · {o.code}</span>
                  </span>
                  <span className="l-ag-cell">{o.niche}</span>
                  <span className="l-ag-cell">{o.niveau}</span>
                  <span>
                    <Badge tone="warn">{o.validation === 'hypothese' ? 'Hypothèse' : 'Validée'}</Badge>
                  </span>
                  {admin && <span className="l-ag-cell">{surDevis ? 'Sur devis selon le besoin' : fourchetteTexte(o.initialMin, o.initialMax) ?? o.noteChiffrage ?? '—'}</span>}
                  {admin && <span className="l-ag-cell">{surDevis ? '—' : fourchetteTexte(o.mensuelMin, o.mensuelMax, ' / mois') ?? '—'}</span>}
                  <span className="l-ag-cell l-muted" title={o.source}>{!admin && surDevis ? 'Sur devis selon le besoin' : o.source}</span>
                </div>
              );
            })}
          </div>
        </SlabCard>
      </div>
    </div>
  );
}
