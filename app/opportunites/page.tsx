import Link from 'next/link';
import { BigStat, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { ChampEtape } from '@/components/agence/Champs';
import { FiltrePersonne } from '@/components/agence/FiltrePersonne';
import { contextePage, nomsPersonnes, personneDePage } from '@/lib/agence/page';
import { dePersonne, opportuniteEstA } from '@/lib/agence/perimetre';
import { opportunitePour } from '@/lib/agence/service';
import { ETAPES_VENTE, ETAPES_VENTE_LABELS, dateCourte, euros } from '@/lib/agence/referentiel';
import { aPermission } from '@/lib/agence/droits';
import type { Opportunite } from '@/lib/agence/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Les vues du CRM, sur les opportunités. */
const VUES: { id: string; label: string; garde: (o: Opportunite, now: Date) => boolean }[] = [
  { id: 'toutes', label: 'Toutes', garde: () => true },
  { id: 'aujourdhui', label: 'Aujourd’hui', garde: (o, now) => !!o.prochaineActionLe && new Date(o.prochaineActionLe).toDateString() === now.toDateString() },
  { id: 'sans-action', label: 'Sans prochaine action', garde: (o) => !o.prochaineAction && !['gagne', 'perdu', 'pas_maintenant'].includes(o.etape) },
  { id: 'reponses', label: 'Réponses non traitées', garde: (o) => o.reponseEnAttente },
  { id: 'devis', label: 'Devis', garde: (o) => o.etape === 'proposition' },
];

/** Pipeline de vente en colonnes ; le montant estimé n'est montré qu'à l'admin. */
export default function OpportunitesPage({ searchParams = {} }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const { u, r, demo } = contextePage('crm');
  const nom = nomsPersonnes();
  const now = new Date();
  const vue = VUES.find((v) => v.id === searchParams.vue) ?? VUES[0];
  const personne = personneDePage(u, searchParams);
  const toutes = dePersonne(r.opportunites.all(), personne, opportuniteEstA).map((o) => opportunitePour(u.role, o));
  const opps = toutes.filter((o) => vue.garde(o, now));
  const contacts = new Map(r.contacts.all().map((c) => [c.id, c]));
  const admin = aPermission(u.role, 'fourchettes');
  const ouvertes = toutes.filter((o) => !['gagne', 'perdu', 'pas_maintenant'].includes(o.etape));
  const pipe = ouvertes.reduce((s, o) => s + (o.montantEstime ?? 0), 0);
  return (
    <div data-l="Opportunites" className="l-page">
      <SlabTitle
        eyebrow="VENTES · PIPELINE"
        title="Opportunités"
        meta={`${ouvertes.length} ouverte${ouvertes.length > 1 ? 's' : ''} · vue : ${vue.label} · qualification → contact → échange → découverte → cadrage → proposition → décision`}
        right={demo ? <LSampleChip label="DÉMO" /> : undefined}
      />
      <div className="l-stack">
        <SlabCard title="Pipeline de vente" sub="changez l’étape directement sur la carte" i={1}>
          {admin && (
            <div className="l-card-body pb-2">
              <BigStat display={euros(pipe)} size={30} caption="estimé interne sur les opportunités ouvertes (admin seulement, hypothèse)" />
            </div>
          )}
          <FiltrePersonne chemin="/opportunites" courante={personne} params={searchParams} />
          <div className="l-ag-tabs">
            {VUES.map((v) => (
              <Link key={v.id} className="l-link" href={`/opportunites?vue=${v.id}${personne ? `&personne=${personne}` : ''}`} aria-current={v.id === vue.id ? 'page' : undefined} style={v.id === vue.id ? { fontWeight: 700 } : undefined}>
                {v.label} ({toutes.filter((o) => v.garde(o, now)).length})
              </Link>
            ))}
          </div>
          {opps.length === 0 ? (
            <LEmpty>Aucune opportunité dans cette vue.</LEmpty>
          ) : (
            <div className="l-ag-kanban">
              {ETAPES_VENTE.map((etape) => {
                const col = opps.filter((o) => o.etape === etape);
                return (
                  <section key={etape} className="l-ag-col" aria-label={ETAPES_VENTE_LABELS[etape]}>
                    <div className="l-ag-col-head">
                      <span>{ETAPES_VENTE_LABELS[etape]}</span>
                      <span>{col.length}</span>
                    </div>
                    {col.map((o) => {
                      const c = o.contactId ? contacts.get(o.contactId) : undefined;
                      return (
                        <div key={o.id} id={o.id} className="l-ag-tile">
                          <strong>{o.titre}</strong>
                          <span className="l-sub-line">{c ? <Link className="l-link" href={`/contacts/${c.id}`}>{c.prenom} {c.nom}</Link> : 'Sans contact'}</span>
                          <span className="l-sub-line">{o.prochaineAction ?? 'Sans prochaine action'}{o.prochaineActionLe ? ` · ${dateCourte(o.prochaineActionLe)}` : ''}</span>
                          <span className="l-sub-line">
                            {o.offreCode ?? 'offre à choisir'} · responsable {nom(o.proprietaire)}{o.auteur && o.auteur !== o.proprietaire ? ` · créée par ${nom(o.auteur)}` : ''}
                            {o.reponseEnAttente ? ' · réponse non traitée' : ''}
                            {admin && o.montantEstime != null ? ` · ${euros(o.montantEstime)}` : ''}
                          </span>
                          <ChampEtape id={o.id} etape={o.etape} />
                        </div>
                      );
                    })}
                  </section>
                );
              })}
            </div>
          )}
        </SlabCard>
      </div>
    </div>
  );
}
