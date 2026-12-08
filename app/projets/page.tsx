import { Badge, Chip, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { contextePage } from '@/lib/agence/page';
import { ETAPES_LIVRAISON, ETAPES_LIVRAISON_LABELS, dateCourte } from '@/lib/agence/referentiel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Livraison : prérequis → plan → prototype → tests →
 * recette → production → stabilisation → maintenance / transfert. Projets,
 * jalons, blocages et incidents ; aucun montant ici (les paiements et coûts sont
 * dans Finances, réservées à l'admin).
 */
export default function ProjetsPage() {
  const { r, demo } = contextePage('projets');
  const projets = r.projets.all();
  const jalons = r.jalons.all();
  const incidents = r.incidents.all();
  const entreprises = new Map(r.entreprises.all().map((e) => [e.id, e]));
  const bloques = projets.filter((p) => p.bloque);
  return (
    <div data-l="Projets" className="l-page">
      <SlabTitle
        eyebrow="LIVRAISON · PROJETS"
        title="Projets"
        meta={`${projets.length} projet${projets.length > 1 ? 's' : ''} · ${bloques.length} bloqué${bloques.length > 1 ? 's' : ''} · ${incidents.filter((i) => !i.closLe).length} incident(s) ouvert(s)`}
        right={demo ? <LSampleChip label="DÉMO" /> : undefined}
      />
      <div className="l-stack">
        <SlabCard title="Pipeline de livraison" sub="une colonne par étape" i={1}>
          {projets.length === 0 ? (
            <LEmpty>Aucun projet en cours.</LEmpty>
          ) : (
            <div className="l-ag-kanban">
              {ETAPES_LIVRAISON.map((etape) => {
                const col = projets.filter((p) => p.etape === etape);
                return (
                  <section key={etape} className="l-ag-col" aria-label={ETAPES_LIVRAISON_LABELS[etape]}>
                    <div className="l-ag-col-head">
                      <span>{ETAPES_LIVRAISON_LABELS[etape]}</span>
                      <span>{col.length}</span>
                    </div>
                    {col.map((p) => (
                      <div key={p.id} className="l-ag-tile">
                        <strong>{p.nom}</strong>
                        <span className="l-sub-line">{p.entrepriseId ? entreprises.get(p.entrepriseId)?.nom : '—'} · {p.offreCode ?? '—'}</span>
                        <span className="l-sub-line">fin prévue {dateCourte(p.finPrevue)}</span>
                        {p.bloque && <Chip tone="err">Bloqué : {p.motifBlocage ?? 'motif non précisé'}</Chip>}
                      </div>
                    ))}
                  </section>
                );
              })}
            </div>
          )}
        </SlabCard>
        <div className="l-row l-row-hero">
          <SlabCard title="Jalons" sub="échéances par projet" i={2}>
            {jalons.length === 0 ? (
              <LEmpty>Aucun jalon.</LEmpty>
            ) : (
              <ul className="l-rows l-card-body">
                {jalons.map((j) => (
                  <li key={j.id} className="l-ag-tile">
                    {j.fait ? <Badge tone="ok">Fait</Badge> : <Badge>À faire</Badge>} {j.titre}
                    <span className="l-sub-line">{projets.find((p) => p.id === j.projetId)?.nom ?? '—'} · {dateCourte(j.echeance)}</span>
                  </li>
                ))}
              </ul>
            )}
          </SlabCard>
          <SlabCard title="Incidents" sub="ouverts et clos" i={3}>
            {incidents.length === 0 ? (
              <LEmpty>Aucun incident.</LEmpty>
            ) : (
              <ul className="l-rows l-card-body">
                {incidents.map((x) => (
                  <li key={x.id} className="l-ag-tile">
                    <Chip tone={x.closLe ? 'ok' : x.gravite === 'haute' ? 'err' : 'warn'}>{x.closLe ? 'Clos' : `Gravité ${x.gravite}`}</Chip> {x.titre}
                    <span className="l-sub-line">{x.details}</span>
                  </li>
                ))}
              </ul>
            )}
          </SlabCard>
        </div>
      </div>
    </div>
  );
}
