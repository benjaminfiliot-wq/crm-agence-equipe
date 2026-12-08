import Link from 'next/link';
import { Chip, LEmpty, LSampleChip, MeterStack, SlabCard, SlabTitle, BigStat } from '@/components/legacy';
import { FiltrePersonne } from '@/components/agence/FiltrePersonne';
import { contextePage, nomsPersonnes, personneDePage } from '@/lib/agence/page';
import { calculerFunnel } from '@/lib/agence/funnel';
import { aPermission } from '@/lib/agence/droits';
import { dePersonne, opportuniteEstA } from '@/lib/agence/perimetre';
import { ETAPES_VENTE_LABELS, dateCourte, dateHeure, euros } from '@/lib/agence/referentiel';
import { opportunitePour } from '@/lib/agence/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Funnel commercial de l'agence : calculé sur le journal des étapes des opportunités — chaque
 * changement d'étape y laisse une ligne datée avec son auteur — et non sur une projection. L'admin voit
 * toute l'équipe, ou une personne ; un prospecteur ne voit que ses opportunités.
 */
export default function FunnelPage({ searchParams = {} }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const { u, r, demo } = contextePage('crm');
  const nom = nomsPersonnes();
  const personne = personneDePage(u, searchParams);
  const opps = dePersonne(r.opportunites.all(), personne, opportuniteEstA).map((o) => opportunitePour(u.role, o));
  const f = calculerFunnel(opps, r.etapes.all(), { montants: aPermission(u.role, 'fourchettes') });
  const max = Math.max(1, ...f.lignes.map((l) => l.atteintes));
  const cols = 'minmax(0, 1.2fr) 110px 110px 130px 110px';
  return (
    <div data-l="Funnel" className="l-page">
      <SlabTitle
        eyebrow="VENTES · FUNNEL"
        title="Funnel commercial"
        meta={`${f.ouvertes} ouverte${f.ouvertes > 1 ? 's' : ''} · ${f.gagnees} gagnée${f.gagnees > 1 ? 's' : ''} · ${f.perdues} perdue${f.perdues > 1 ? 's' : ''}${personne ? ` · ${nom(personne)}` : ''}`}
        right={demo ? <LSampleChip label="DÉMO" /> : undefined}
      />
      <div className="l-stack">
        <dl className="l-strip" style={{ margin: '0 24px' }}>
          <div><dt>Ouvertes</dt><dd>{f.ouvertes}</dd></div>
          <div><dt>Gagnées</dt><dd>{f.gagnees}</dd></div>
          <div><dt>Perdues</dt><dd>{f.perdues}</dd></div>
          <div><dt>Pas maintenant</dt><dd>{f.pasMaintenant}</dd></div>
        </dl>
        <SlabCard title="Entonnoir" sub="opportunités qui ont atteint l’étape, ou une étape plus avancée · d’après le journal des étapes" i={1}>
          <FiltrePersonne chemin="/funnel" courante={personne} params={searchParams} />
          {f.avecHistorique === 0 ? (
            <LEmpty>
              Aucune opportunité avec historique d’étapes pour l’instant. Le journal se remplit à chaque création ou changement d’étape.
            </LEmpty>
          ) : (
            <>
              <div className="l-card-body">
                <MeterStack
                  dense
                  meters={f.lignes.map((l) => ({
                    label: ETAPES_VENTE_LABELS[l.etape],
                    frac: l.atteintes / max,
                    display: `${l.atteintes}${l.passage != null ? ` · ${l.passage} %` : ''}`,
                  }))}
                  empty="Aucune étape atteinte."
                  foot={`${f.avecHistorique} opportunité${f.avecHistorique > 1 ? 's' : ''} avec historique${f.journalDepuis ? ` · journal depuis le ${dateCourte(f.journalDepuis)}` : ''}`}
                />
              </div>
              <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: cols }}>
                <div className="l-ag-tr l-ag-th">
                  <span>Étape</span>
                  <span>Ont atteint</span>
                  <span>Passage depuis l’étape précédente</span>
                  <span>Durée médiane dans l’étape</span>
                  <span>Y sont maintenant</span>
                </div>
                {f.lignes.map((l) => (
                  <div key={l.etape} className="l-ag-tr">
                    <span>{ETAPES_VENTE_LABELS[l.etape]}</span>
                    <span className="l-num">{l.atteintes}</span>
                    <span className="l-num">{l.passage == null ? '—' : `${l.passage} %`}</span>
                    <span className="l-num">{l.joursMedian == null ? 'pas encore mesurée' : `${String(l.joursMedian).replace('.', ',')} j`}</span>
                    <span className="l-num">{l.enCours}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          {f.sansHistorique > 0 && (
            <p className="l-ag-note">
              {f.sansHistorique} opportunité{f.sansHistorique > 1 ? 's' : ''} reprise{f.sansHistorique > 1 ? 's' : ''} d’avant le journal des étapes : leur étape
              actuelle est connue, pas leur parcours. Elles sont exclues des taux de passage plutôt que supposées.
            </p>
          )}
        </SlabCard>
        {f.montantOuvert != null && (
          <SlabCard title="Montant estimé en cours" sub="admin seulement · hypothèse interne, jamais un montant de proposition" i={2}>
            <div className="l-card-body">
              <BigStat display={euros(f.montantOuvert)} size={30} caption="somme des montants estimés des opportunités ouvertes" />
            </div>
          </SlabCard>
        )}
        <SlabCard title="Derniers changements d’étape" sub="qui a fait avancer quoi, et quand" i={3}>
          {f.recentes.length === 0 ? (
            <LEmpty>Aucun changement d’étape enregistré.</LEmpty>
          ) : (
            <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: '140px minmax(0, 1.6fr) 260px 110px' }}>
              <div className="l-ag-tr l-ag-th">
                <span>Quand</span>
                <span>Opportunité</span>
                <span>Étape</span>
                <span>Par</span>
              </div>
              {f.recentes.map((t) => (
                <div key={t.id} className="l-ag-tr">
                  <span className="l-muted">{dateHeure(t.le)}</span>
                  <span className="l-ag-cell"><Link className="l-link" href={`/opportunites#${t.opportuniteId}`}>{t.titre}</Link></span>
                  <span>{t.de ? <>{ETAPES_VENTE_LABELS[t.de]} → </> : 'Création : '}<Chip>{ETAPES_VENTE_LABELS[t.vers]}</Chip></span>
                  <span>{nom(t.par)}</span>
                </div>
              ))}
            </div>
          )}
        </SlabCard>
      </div>
    </div>
  );
}
