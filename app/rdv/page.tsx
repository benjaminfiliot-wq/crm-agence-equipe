import Link from 'next/link';
import { Badge, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { ChampStatutRdv } from '@/components/agence/Champs';
import { FiltrePersonne } from '@/components/agence/FiltrePersonne';
import { contextePage, nomsPersonnes, personneDePage } from '@/lib/agence/page';
import { dePersonne, rdvEstA, estAdmin } from '@/lib/agence/perimetre';
import { rdvPrisCetteSemaine } from '@/lib/agence/prospection';
import { dateCourte, dateHeure } from '@/lib/agence/referentiel';
import { calcomKey } from '@/lib/connectors/calcom';


export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Rendez-vous : chaque RDV est relié au contact et à
 * l'opportunité, garde qui l'a pris et son statut (prévu, honoré, annulé, absent).
 * Les réservations Cal.com arrivent par le connecteur de la page Intégrations.
 */
export default function RdvPage({ searchParams = {} }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const { u, r, demo } = contextePage('crm');
  const nom = nomsPersonnes();
  const now = new Date();
  const personne = personneDePage(u, searchParams);
  const tous = dePersonne(r.rdv.all(), personne, rdvEstA);
  const contacts = new Map(r.contacts.all().map((c) => [c.id, c]));
  const opps = new Map(r.opportunites.all().map((o) => [o.id, o]));
  const avenir = tous.filter((x) => Date.parse(x.debut) >= now.getTime() - 3_600_000);
  const passes = tous.filter((x) => Date.parse(x.debut) < now.getTime() - 3_600_000).reverse();
  const semaine = rdvPrisCetteSemaine(tous, now);
  const cols = 'minmax(0, 1.3fr) minmax(0, 1.2fr) minmax(0, 1fr) 130px 110px 110px 150px';
  const tableau = (liste: typeof tous) => (
    <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: cols }}>
      <div className="l-ag-tr l-ag-th">
        <span>Rendez-vous</span>
        <span>Contact</span>
        <span>Opportunité</span>
        <span>Date</span>
        <span>Pris par</span>
        <span>Responsable</span>
        <span>Statut</span>
      </div>
      {liste.map((x) => {
        const c = x.contactId ? contacts.get(x.contactId) : undefined;
        const o = x.opportuniteId ? opps.get(x.opportuniteId) : undefined;
        return (
          <div key={x.id} className="l-ag-tr">
            <span className="l-ag-cell">
              {x.titre}
              <span className="l-sub-line">{x.source === 'calcom' ? 'Cal.com' : 'Saisi dans le CRM'} · pris le {dateCourte(x.prisLe)}</span>
            </span>
            <span className="l-ag-cell">{c ? <Link className="l-link" href={`/contacts/${c.id}`}>{c.prenom} {c.nom}</Link> : '—'}</span>
            <span className="l-ag-cell">{o ? <Link className="l-link" href={`/opportunites#${o.id}`}>{o.titre}</Link> : '—'}</span>
            <span className="l-muted">{dateHeure(x.debut)}</span>
            <span>{nom(x.prisPar)}</span>
            <span>{nom(x.responsable)}</span>
            <ChampStatutRdv id={x.id} statut={x.statut} />
          </div>
        );
      })}
    </div>
  );
  return (
    <div data-l="Rdv" className="l-page">
      <SlabTitle
        eyebrow="VENTES · RENDEZ-VOUS"
        title={estAdmin(u) ? 'Rendez-vous' : 'Mes RDV'}
        meta={`${avenir.length} à venir · ${[...semaine.values()].reduce((s, l) => s + l.length, 0)} pris cette semaine · Cal.com ${demo ? 'en démo' : calcomKey() ? 'configuré' : 'non configuré'}`}
        right={
          <>
            {demo && <LSampleChip label="DÉMO" />}
            {[...semaine.entries()].map(([par, l]) => (
              <Badge key={par} tone="ok">{nom(par)} · {l.length}</Badge>
            ))}
          </>
        }
      />
      <div className="l-stack">
        <SlabCard title="À venir" sub="le statut se change sur la ligne" i={1}>
          <FiltrePersonne chemin="/rdv" courante={personne} params={searchParams} />
          {avenir.length === 0 ? <LEmpty>Aucun rendez-vous à venir.</LEmpty> : tableau(avenir)}
        </SlabCard>
        <SlabCard title="Passés" sub="honoré, annulé ou absent" i={2}>
          {passes.length === 0 ? <LEmpty>Aucun rendez-vous passé.</LEmpty> : tableau(passes)}
        </SlabCard>
        <p className="l-ag-note">
          Réservations Cal.com : lues par le connecteur de la page Intégrations, sans webhook public
          {u.role === 'admin' ? <> (<Link className="l-link" href="/integrations#reservations-calcom">Intégrations</Link>)</> : ''}. Pour prendre un RDV au téléphone :
          bouton « RDV pris » de la liste d’appels ou de la fiche contact.
        </p>
      </div>
    </div>
  );
}
