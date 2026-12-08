import { Badge, Chip, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { BoutonBlocage, BoutonJalon, ChampEtapeProjet } from '@/components/agence/ActionsSuivi';
import { FiltrePersonne } from '@/components/agence/FiltrePersonne';
import { aPermission } from '@/lib/agence/droits';
import { projetsVisibles } from '@/lib/agence/livraison';
import { contextePage, nomsPersonnes, personneDePage } from '@/lib/agence/page';
import { ETAPES_LIVRAISON, ETAPES_LIVRAISON_LABELS, dateCourte, dateHeure } from '@/lib/agence/referentiel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Livraison : prérequis → plan → prototype → tests → recette → production → stabilisation → maintenance ou transfert. Un tableau
 * par étape, les jalons, les blocages, les incidents et le journal des changements d'étape. Borné au périmètre : un prospecteur
 * ne voit que les projets de ses dossiers, en lecture seule. Aucun montant ici (paiements et coûts : Finances, admin).
 */
export default function ProjetsPage(props: { searchParams?: Record<string, string | string[] | undefined> }) {
  // `props?` : le test de fumée rend chaque page sans aucun argument (un paramètre par défaut fausserait les types de page de Next).
  const searchParams = props?.searchParams ?? {};
  const { u, r, demo } = contextePage('projets');
  const nom = nomsPersonnes();
  const personne = personneDePage(u, searchParams);
  const { projets, jalons, incidents } = projetsVisibles(r, { identifiant: u.identifiant, role: u.role }, personne);
  const ids = new Set(projets.map((p) => p.id));
  const etapes = r.etapesProjet.all().filter((e) => ids.has(e.projetId)).reverse();
  const ecrire = aPermission(u.role, 'configuration');
  const entreprises = new Map(r.entreprises.all().map((e) => [e.id, e]));
  const parId = new Map(projets.map((p) => [p.id, p]));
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
        <SlabCard title="Pipeline de livraison" sub={ecrire ? 'un tableau par étape ; changez l’étape sur la carte' : 'un tableau par étape (lecture seule)'} i={1}>
          <FiltrePersonne chemin="/projets" courante={personne} params={searchParams} />
          {projets.length === 0 ? (
            <LEmpty>Aucun projet dans votre périmètre.</LEmpty>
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
                        {ecrire && <ChampEtapeProjet id={p.id} etape={p.etape} />}
                        {ecrire && <BoutonBlocage id={p.id} bloque={p.bloque} />}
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
                    <span className="l-sub-line">{parId.get(j.projetId)?.nom ?? '—'} · {dateCourte(j.echeance)}</span>
                    {ecrire && <BoutonJalon id={j.id} fait={j.fait} />}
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
        <SlabCard title="Journal des changements d’étape" sub="du plus récent au plus ancien" i={4}>
          {etapes.length === 0 ? (
            <LEmpty>Aucun changement d’étape enregistré.</LEmpty>
          ) : (
            <ul className="l-rows l-card-body">
              {etapes.map((e) => (
                <li key={e.id} className="l-ag-tile">
                  {parId.get(e.projetId)?.nom ?? '—'} : {e.de ? `${ETAPES_LIVRAISON_LABELS[e.de]} → ` : 'créé à l’étape '}<strong>{ETAPES_LIVRAISON_LABELS[e.vers]}</strong>
                  <span className="l-sub-line">{dateHeure(e.le)} · par {nom(e.par)}{e.origine === 'reprise' ? ' · étape reprise, historique antérieur inconnu' : ''}</span>
                </li>
              ))}
            </ul>
          )}
        </SlabCard>
      </div>
    </div>
  );
}
