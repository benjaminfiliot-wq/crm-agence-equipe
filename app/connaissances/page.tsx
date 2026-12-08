import { Badge, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { contextePage } from '@/lib/agence/page';
import { STATUTS_CONNAISSANCE_LABELS, dateCourte } from '@/lib/agence/referentiel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Connaissances de l'agence : chacune garde sa provenance, sa date, sa
 * couverture, son statut (déclaration, hypothèse, décision) et sa révision
 *. Le graphe de FounderOS reste sur /knowledge.
 */
export default function ConnaissancesPage() {
  const { r, demo } = contextePage('configuration');
  const items = r.connaissances.all();
  const partenaires = r.partenaires.all();
  const diagnostics = r.diagnostics.all();
  const cols = 'minmax(0, 1.5fr) minmax(0, 1.4fr) 110px 110px 70px';
  return (
    <div data-l="Connaissances" className="l-page">
      <SlabTitle
        eyebrow="CONNAISSANCES · PROVENANCE"
        title="Connaissances"
        meta={`${items.length} connaissance(s) · ${diagnostics.length} diagnostic(s) · ${partenaires.length} partenaire(s)`}
        right={demo ? <LSampleChip label="DÉMO" /> : undefined}
      />
      <div className="l-stack">
        <SlabCard title="Ce que l’agence sait" sub="provenance, date, statut, révision" i={1}>
          {items.length === 0 ? (
            <LEmpty>Aucune connaissance consignée.</LEmpty>
          ) : (
            <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: cols }}>
              <div className="l-ag-tr l-ag-th"><span>Connaissance</span><span>Provenance</span><span>Date</span><span>Statut</span><span>Rév.</span></div>
              {items.map((k) => (
                <div key={k.id} className="l-ag-tr">
                  <span className="l-ag-cell">{k.titre}<span className="l-sub-line">{k.contenu}</span></span>
                  <span className="l-ag-cell l-muted" title={k.provenance}>{k.provenance}</span>
                  <span className="l-muted">{dateCourte(k.observeLe)}</span>
                  <span><Badge tone={k.statut === 'decision' ? 'ok' : k.statut === 'hypothese' ? 'warn' : 'default'}>{STATUTS_CONNAISSANCE_LABELS[k.statut]}</Badge></span>
                  <span className="l-num">{k.revision}</span>
                </div>
              ))}
            </div>
          )}
        </SlabCard>
        <div className="l-row l-row-hero">
          <SlabCard title="Diagnostics" sub="conclusions par opportunité" i={2}>
            {diagnostics.length === 0 ? <LEmpty>Aucun diagnostic.</LEmpty> : (
              <ul className="l-rows l-card-body">{diagnostics.map((d) => <li key={d.id} className="l-ag-tile">{d.conclusions}<span className="l-sub-line">{dateCourte(d.le)}</span></li>)}</ul>
            )}
          </SlabCard>
          <SlabCard title="Partenaires" sub="intégrateurs et sous-traitants" i={3}>
            {partenaires.length === 0 ? <LEmpty>Aucun partenaire.</LEmpty> : (
              <ul className="l-rows l-card-body">{partenaires.map((p) => <li key={p.id} className="l-ag-tile">{p.nom}<span className="l-sub-line">{p.type}{p.notes ? ` · ${p.notes}` : ''}</span></li>)}</ul>
            )}
          </SlabCard>
        </div>
      </div>
    </div>
  );
}
