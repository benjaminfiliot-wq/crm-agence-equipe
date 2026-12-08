import Link from 'next/link';
import { Chip, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { BoutonOpposition } from '@/components/agence/Champs';
import { NouvelleEntreprise } from '@/components/agence/Formulaires';
import { FiltrePersonne } from '@/components/agence/FiltrePersonne';
import { contextePage, nomsPersonnes, personneDePage } from '@/lib/agence/page';
import { appelsParEntreprise } from '@/lib/agence/doublons';
import { nichesDuCatalogue } from '@/lib/agence/catalogue-source';
import { dePersonne, entrepriseEstA, estAdmin } from '@/lib/agence/perimetre';
import { STATUTS_PROSPECTION_LABELS, dateCourte } from '@/lib/agence/referentiel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Entreprises : niche, statut de prospection,
 * propriétaire, source de la liste. « Ne plus appeler » posé ici vaut pour tous
 * les contacts de l'entreprise.
 */
export default function EntreprisesPage({ searchParams = {} }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const { u, r, demo } = contextePage('crm');
  const nom = nomsPersonnes();
  const personne = personneDePage(u, searchParams);
  const toutes = r.entreprises.all();
  const entreprises = dePersonne(toutes, personne, entrepriseEstA);
  const appels = appelsParEntreprise(r.activites.all());
  const dernierAppel = (id: string) => {
    const d = appels.get(id);
    return d ? `${nom(d.dernierPar)} · ${dateCourte(d.dernierLe)} (${d.total} appel${d.total > 1 ? 's' : ''})` : 'jamais appelée';
  };
  const contacts = r.contacts.all();
  const parEntreprise = new Map<string, number>();
  for (const c of contacts) if (c.entrepriseId) parEntreprise.set(c.entrepriseId, (parEntreprise.get(c.entrepriseId) ?? 0) + 1);
  const cols = 'minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 0.8fr) 70px minmax(0, 0.9fr) 100px minmax(0, 1.1fr)';
  return (
    <div data-l="Entreprises" className="l-page">
      <SlabTitle
        eyebrow="VENTES · CRM DE L’AGENCE"
        title={estAdmin(u) ? 'Entreprises' : 'Mes entreprises'}
        meta={`${entreprises.length} entreprise${entreprises.length > 1 ? 's' : ''} · ${nichesDuCatalogue().join(', ')}`}
        right={demo ? <LSampleChip label="DÉMO" /> : undefined}
      />
      <div className="l-stack">
        <SlabCard title={personne && estAdmin(u) ? `Entreprises de ${nom(personne)}` : 'Comptes et prospects'} sub="opposition sur l’entreprise = aucun de ses contacts n’est appelé" i={1}>
          <FiltrePersonne chemin="/entreprises" courante={personne} params={searchParams} />
          {entreprises.length === 0 ? (
            <LEmpty>Aucune entreprise. Ajoutez la première ci-dessous.</LEmpty>
          ) : (
            <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: cols }}>
              <div className="l-ag-tr l-ag-th">
                <span>Entreprise</span>
                <span>Niche</span>
                <span>Ville</span>
                <span>Contacts</span>
                <span>Statut</span>
                <span>Prospecteur</span>
                <span>Opposition</span>
              </div>
              {entreprises.map((e) => {
                const opp = e.statutProspection === 'ne_plus_appeler';
                return (
                  <div key={e.id} id={e.id} className="l-ag-tr" data-dim={opp ? '' : undefined}>
                    <span className="l-ag-cell">
                      {e.nom}
                      <span className="l-sub-line">{e.taille ?? ''}{e.sourceListe ? ` · ${e.sourceListe}` : ''}</span>
                    </span>
                    <span className="l-ag-cell">{e.niche ?? '—'}</span>
                    <span className="l-ag-cell">{e.ville ?? '—'}</span>
                    <span className="l-num" style={{ textAlign: 'left' }}>
                      <Link className="l-link" href="/contacts">{parEntreprise.get(e.id) ?? 0}</Link>
                    </span>
                    <span>{opp ? <Chip tone="err">Ne plus appeler</Chip> : <Chip>{STATUTS_PROSPECTION_LABELS[e.statutProspection]}</Chip>}</span>
                    <span>{nom(e.proprietaire)}</span>
                    <BoutonOpposition cible="entreprises" id={e.id} actif={opp} />
                  </div>
                );
              })}
            </div>
          )}
        </SlabCard>
        <SlabCard title="Déjà dans le CRM" sub="toute l’équipe : qui a l’entreprise, qui l’a déjà appelée (pas de doublon d’appel)" i={2}>
          <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: 'minmax(0, 1.5fr) minmax(0, 1fr) 140px minmax(0, 1.6fr)' }}>
            <div className="l-ag-tr l-ag-th">
              <span>Entreprise</span>
              <span>Ville</span>
              <span>Prospecteur</span>
              <span>Dernier appel</span>
            </div>
            {toutes.map((e) => (
              <div key={e.id} className="l-ag-tr">
                <span className="l-ag-cell">{e.nom}</span>
                <span className="l-ag-cell">{e.ville ?? '—'}</span>
                <span>{nom(e.proprietaire)}</span>
                <span className="l-ag-cell l-muted">{dernierAppel(e.id)}</span>
              </div>
            ))}
          </div>
        </SlabCard>
        <SlabCard title="Nouvelle entreprise" sub="entre « à appeler », attribuée à vous ; un doublon est refusé et dit qui l’a" i={3}>
          <NouvelleEntreprise niches={nichesDuCatalogue()} />
        </SlabCard>
      </div>
    </div>
  );
}
