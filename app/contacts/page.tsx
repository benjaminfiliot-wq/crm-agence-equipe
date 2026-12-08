import Link from 'next/link';
import { Chip, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { NouveauContact } from '@/components/agence/Formulaires';
import { FiltrePersonne } from '@/components/agence/FiltrePersonne';
import { contextePage, nomsPersonnes, personneDePage, proprietaires } from '@/lib/agence/page';
import { contactEstA, dePersonne, entrepriseEstA, estAdmin } from '@/lib/agence/perimetre';
import { enOpposition } from '@/lib/agence/prospection';
import { STATUTS_PROSPECTION_LABELS, dateHeure } from '@/lib/agence/referentiel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Contacts avec leur statut de prospection. */
export default function ContactsPage({ searchParams = {} }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const { u, r, demo } = contextePage('crm');
  const nom = nomsPersonnes();
  const personne = personneDePage(u, searchParams);
  const entreprises = r.entreprises.all();
  const parId = new Map(entreprises.map((e) => [e.id, e]));
  const filtre = typeof searchParams.statut === 'string' ? searchParams.statut : null;
  const contacts = dePersonne(r.contacts.all(), personne, contactEstA).filter((c) => !filtre || (filtre === 'opposition' ? enOpposition(c, parId) : c.statutProspection === filtre));
  const cols = 'minmax(0, 1.3fr) minmax(0, 1.2fr) minmax(0, 0.9fr) 140px 110px minmax(0, 1fr)';
  return (
    <div data-l="Contacts" className="l-page">
      <SlabTitle
        eyebrow="VENTES · CRM DE L’AGENCE"
        title={estAdmin(u) ? 'Contacts' : 'Mes clients'}
        meta={`${contacts.length} contact${contacts.length > 1 ? 's' : ''}${filtre ? ` · filtre : ${filtre === 'opposition' ? 'en opposition' : STATUTS_PROSPECTION_LABELS[filtre as keyof typeof STATUTS_PROSPECTION_LABELS] ?? filtre}` : ''}`}
        right={demo ? <LSampleChip label="DÉMO" /> : undefined}
      />
      <div className="l-stack">
        <SlabCard title={estAdmin(u) ? (personne ? `Contacts de ${nom(personne)}` : 'Tous les contacts') : 'Mes contacts'} sub="cliquez un nom pour la fiche" i={1}>
          <FiltrePersonne chemin="/contacts" courante={personne} params={searchParams} />
          <div className="l-ag-tabs">
            <Link className="l-link" href="/contacts">Tous</Link>
            {Object.entries(STATUTS_PROSPECTION_LABELS).map(([k, v]) => (
              <Link key={k} className="l-link" href={`/contacts?statut=${k}`}>{v}</Link>
            ))}
            <Link className="l-link" href="/contacts?statut=opposition">Opposition (contact ou entreprise)</Link>
          </div>
          {contacts.length === 0 ? (
            <LEmpty>Aucun contact. Ajoutez-en un ci-dessous.</LEmpty>
          ) : (
            <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: cols }}>
              <div className="l-ag-tr l-ag-th">
                <span>Contact</span>
                <span>Entreprise</span>
                <span>Statut</span>
                <span>Prochain rappel</span>
                <span>Propriétaire</span>
                <span>Source de la liste</span>
              </div>
              {contacts.map((c) => {
                const opp = enOpposition(c, parId);
                const e = c.entrepriseId ? parId.get(c.entrepriseId) : undefined;
                return (
                  <div key={c.id} className="l-ag-tr" data-dim={opp ? '' : undefined}>
                    <span className="l-ag-cell">
                      <Link className="l-link" href={`/contacts/${c.id}`}>{c.prenom} {c.nom}</Link>
                      <span className="l-sub-line">{c.fonction ?? ''}</span>
                    </span>
                    <span className="l-ag-cell">{e?.nom ?? '—'}</span>
                    <span>{opp ? <Chip tone="err">Ne plus appeler</Chip> : <Chip>{STATUTS_PROSPECTION_LABELS[c.statutProspection]}</Chip>}</span>
                    <span className="l-muted">{opp ? '—' : dateHeure(c.prochainRappel)}</span>
                    <span>{nom(c.proprietaire)}</span>
                    <span className="l-ag-cell l-muted">{c.sourceListe ?? '—'}</span>
                  </div>
                );
              })}
            </div>
          )}
        </SlabCard>
        <SlabCard title="Nouveau contact" sub="il entre « à appeler » dans la liste de son propriétaire" i={2}>
          <NouveauContact entreprises={dePersonne(entreprises, estAdmin(u) ? null : u.identifiant, entrepriseEstA).map((e) => ({ id: e.id, nom: e.nom }))} proprietaires={estAdmin(u) ? proprietaires() : [u.identifiant]} />
        </SlabCard>
      </div>
    </div>
  );
}
