import Link from 'next/link';
import { Chip, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { FiltrePersonne } from '@/components/agence/FiltrePersonne';
import { contextePage, nomsPersonnes, personneDePage } from '@/lib/agence/page';
import { activiteEstA, dePersonne, estAdmin } from '@/lib/agence/perimetre';
import { RESULTATS_APPEL_LABELS, dateHeure } from '@/lib/agence/referentiel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LIMITE = 200;

/**
 * « Mes appels » : l'historique des appels de la personne connectée (ceux qu'elle a passés et ceux de ses
 * contacts). L'admin voit toute l'équipe, ou une personne. Chaque ligne garde son auteur (qui a appelé) et son
 * responsable (à qui est le contact) : c'est ce qui permet de voir qui a déjà appelé qui.
 */
export default function AppelsPage({ searchParams = {} }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const { u, r, demo } = contextePage('crm');
  const nom = nomsPersonnes();
  const personne = personneDePage(u, searchParams);
  const tous = dePersonne(r.activites.all("WHERE type = 'appel'"), personne, activiteEstA);
  const appels = tous.slice(0, LIMITE);
  const contacts = new Map(r.contacts.all().map((c) => [c.id, c]));
  const entreprises = new Map(r.entreprises.all().map((e) => [e.id, e]));
  const parResultat = new Map<string, number>();
  for (const a of tous) if (a.resultat) parResultat.set(a.resultat, (parResultat.get(a.resultat) ?? 0) + 1);
  const cols = '130px minmax(0, 1.2fr) minmax(0, 1.2fr) 130px 90px 90px minmax(0, 1.4fr)';
  return (
    <div data-l="Appels" className="l-page">
      <SlabTitle
        eyebrow="VENTES · PROSPECTION TÉLÉPHONIQUE"
        title={estAdmin(u) && !personne ? 'Appels de l’équipe' : 'Mes appels'}
        meta={`${tous.length} appel${tous.length > 1 ? 's' : ''}${personne && estAdmin(u) ? ` · ${nom(personne)}` : ''} · ${parResultat.get('rdv') ?? 0} RDV pris`}
        right={demo ? <LSampleChip label="DÉMO" /> : undefined}
      />
      <div className="l-stack">
        <SlabCard title="Historique des appels" sub={`les ${LIMITE} plus récents · qui a appelé, pour qui`} i={1}>
          <FiltrePersonne chemin="/appels" courante={personne} params={searchParams} />
          {appels.length === 0 ? (
            <LEmpty>Aucun appel enregistré.</LEmpty>
          ) : (
            <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: cols }}>
              <div className="l-ag-tr l-ag-th">
                <span>Quand</span>
                <span>Contact</span>
                <span>Entreprise</span>
                <span>Résultat</span>
                <span>Appelé par</span>
                <span>Responsable</span>
                <span>Notes</span>
              </div>
              {appels.map((a) => {
                const c = a.contactId ? contacts.get(a.contactId) : undefined;
                const e = a.entrepriseId ? entreprises.get(a.entrepriseId) : undefined;
                return (
                  <div key={a.id} className="l-ag-tr">
                    <span className="l-muted">{dateHeure(a.le)}</span>
                    <span className="l-ag-cell">{c ? <Link className="l-link" href={`/contacts/${c.id}`}>{c.prenom} {c.nom}</Link> : '—'}</span>
                    <span className="l-ag-cell">{e?.nom ?? '—'}</span>
                    <span>{a.resultat ? <Chip tone={a.resultat === 'rdv' ? 'ok' : a.resultat === 'ne_plus_appeler' ? 'err' : undefined}>{RESULTATS_APPEL_LABELS[a.resultat]}</Chip> : '—'}</span>
                    <span>{nom(a.auteur)}</span>
                    <span>{nom(a.responsable)}</span>
                    <span className="l-ag-cell l-muted">{a.notes || '—'}</span>
                  </div>
                );
              })}
            </div>
          )}
        </SlabCard>
      </div>
    </div>
  );
}
