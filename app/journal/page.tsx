import Link from 'next/link';
import { Chip, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { FiltrePersonne } from '@/components/agence/FiltrePersonne';
import { contextePage, nomsPersonnes, personneDePage } from '@/lib/agence/page';
import { dePersonne, estAdmin, journalEstA } from '@/lib/agence/perimetre';
import { ACTIONS_JOURNAL, ACTIONS_JOURNAL_LABELS, dateHeure } from '@/lib/agence/referentiel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LIMITE = 150;

/**
 * Journal d'activité de l'équipe (M3 §1) : qui a fait quoi, et quand. Chaque écriture du CRM (appel, RDV, note,
 * étape d'opportunité, attribution…) y laisse une ligne. L'admin voit toute l'équipe, ou une personne ; un
 * prospecteur ne voit que ses propres lignes.
 */
export default function JournalPage({ searchParams = {} }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const { u, r, demo } = contextePage('crm');
  const nom = nomsPersonnes();
  const personne = personneDePage(u, searchParams);
  const action = typeof searchParams.action === 'string' && (ACTIONS_JOURNAL as readonly string[]).includes(searchParams.action) ? searchParams.action : null;
  const toutes = dePersonne(r.journal.all(), personne, journalEstA);
  const lignes = toutes.filter((j) => !action || j.action === action);
  const lien = (a: string | null) => {
    const q = new URLSearchParams();
    if (personne && estAdmin(u)) q.set('personne', personne);
    if (a) q.set('action', a);
    return q.toString() ? `/journal?${q}` : '/journal';
  };
  return (
    <div data-l="Journal" className="l-page">
      <SlabTitle
        eyebrow="PILOTAGE · JOURNAL D’ACTIVITÉ"
        title={estAdmin(u) ? 'Journal de l’équipe' : 'Mon journal'}
        meta={`${lignes.length} ligne${lignes.length > 1 ? 's' : ''}${personne && estAdmin(u) ? ` · ${nom(personne)}` : ''}${action ? ` · ${ACTIONS_JOURNAL_LABELS[action as keyof typeof ACTIONS_JOURNAL_LABELS]}` : ''}`}
        right={demo ? <LSampleChip label="DÉMO" /> : undefined}
      />
      <div className="l-stack">
        <SlabCard title="Qui a fait quoi" sub={`les ${LIMITE} lignes les plus récentes`} i={1}>
          <FiltrePersonne chemin="/journal" courante={personne} params={searchParams} />
          <div className="l-ag-tabs">
            <Link className="l-link" href={lien(null)} style={!action ? { fontWeight: 700 } : undefined}>Toutes</Link>
            {ACTIONS_JOURNAL.map((a) => (
              <Link key={a} className="l-link" href={lien(a)} style={a === action ? { fontWeight: 700 } : undefined}>{ACTIONS_JOURNAL_LABELS[a]}</Link>
            ))}
          </div>
          {lignes.length === 0 ? (
            <LEmpty>Aucune activité enregistrée.</LEmpty>
          ) : (
            <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: '140px 110px 170px minmax(0, 3fr)' }}>
              <div className="l-ag-tr l-ag-th">
                <span>Quand</span>
                <span>Qui</span>
                <span>Action</span>
                <span>Détail</span>
              </div>
              {lignes.slice(0, LIMITE).map((j) => (
                <div key={j.id} className="l-ag-tr">
                  <span className="l-muted">{dateHeure(j.le)}</span>
                  <span>{nom(j.acteur)}</span>
                  <span><Chip>{ACTIONS_JOURNAL_LABELS[j.action]}</Chip></span>
                  <span className="l-ag-cell">{j.resume}</span>
                </div>
              ))}
            </div>
          )}
        </SlabCard>
      </div>
    </div>
  );
}
