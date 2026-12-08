import Link from 'next/link';
import { Badge, BigStat, Chip, LEmpty, LSampleChip, Pressable, SlabCard, SlabTitle } from '@/components/legacy';
import { ActionsAppel } from '@/components/agence/ActionsAppel';
import { contextePage, equipeAffichee, nomsPersonnes } from '@/lib/agence/page';
import { appelsParEntreprise } from '@/lib/agence/doublons';
import { adminParDefaut } from '@/lib/agence/service';
import { dePersonne, estAdmin, rdvEstA } from '@/lib/agence/perimetre';
import { listeDuJour, rappelsEnRetard, rdvPrisCetteSemaine } from '@/lib/agence/prospection';
import { STATUTS_PROSPECTION_LABELS, STATUTS_RDV_LABELS, dateCourte, dateHeure } from '@/lib/agence/referentiel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Prospection téléphonique :
 * « Ma liste d'appels du jour » propre à l'utilisateur connecté (à appeler +
 * rappels échus, jamais d'opposition), puis les rappels en retard et les RDV
 * pris cette semaine, par personne. L'admin peut regarder la liste d'un autre (?pour=) ; un prospecteur ne voit
 * que ses propres rappels et RDV, et une ligne dit qui a déjà appelé l'entreprise (pas de doublon d'appel).
 */
export default function ProspectionPage({ searchParams = {} }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const { u, r, demo } = contextePage('crm');
  const nom = nomsPersonnes();
  const now = new Date();
  const pour = u.role === 'admin' && typeof searchParams.pour === 'string' ? searchParams.pour : u.origine === 'compte' ? u.identifiant : adminParDefaut();
  const contacts = r.contacts.all();
  const entreprises = r.entreprises.all();
  const liste = listeDuJour(contacts, entreprises, pour, now);
  const retard = rappelsEnRetard(contacts, entreprises, now, estAdmin(u) ? undefined : u.identifiant);
  const semaine = rdvPrisCetteSemaine(dePersonne(r.rdv.all(), estAdmin(u) ? null : u.identifiant, rdvEstA), now);
  const appelsEntreprise = appelsParEntreprise(r.activites.all());
  const dejaAppelee = (id: string | undefined) => {
    const d = id ? appelsEntreprise.get(id) : undefined;
    return d && d.dernierPar !== pour ? `déjà appelée par ${nom(d.dernierPar)} le ${dateCourte(d.dernierLe)}` : '';
  };
  const appelsDuJour = r.activites
    .all("WHERE type = 'appel' AND auteur = ? AND le >= ?", pour, new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()).length;
  const contactsParId = new Map(contacts.map((c) => [c.id, c]));
  const cols = 'minmax(0, 1.4fr) minmax(0, 1fr) 130px minmax(0, 3.2fr)';

  return (
    <div data-l="Prospection" className="l-page">
      <SlabTitle
        eyebrow="PROSPECTION · CRM DE L’AGENCE"
        title="Ma liste d’appels du jour"
        meta={`${nom(pour)} · ${liste.length} appel${liste.length > 1 ? 's' : ''} à passer · ${appelsDuJour} passé${appelsDuJour > 1 ? 's' : ''} aujourd’hui · « ne plus appeler » toujours exclu`}
        right={
          <>
            {demo && <LSampleChip label="DÉMO" />}
            {u.role === 'admin' && (
              <span className="l-ag-actions">
                {equipeAffichee().map((p) => (
                  <Pressable key={p.identifiant} tone={p.identifiant === pour ? 'primary' : 'secondary'} href={`/prospection?pour=${p.identifiant}`}>
                    {p.nom}
                  </Pressable>
                ))}
              </span>
            )}
          </>
        }
      />
      <div className="l-stack">
        <SlabCard title="À appeler maintenant" sub="rappels échus d’abord, puis les contacts à appeler" i={1}>
          {liste.length === 0 ? (
            <LEmpty>Rien à appeler pour {nom(pour)} aujourd’hui.</LEmpty>
          ) : (
            <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: cols }}>
              <div className="l-ag-tr l-ag-th">
                <span>Contact</span>
                <span>Entreprise</span>
                <span>Téléphone</span>
                <span>Résultat de l’appel</span>
              </div>
              {liste.map(({ contact: c, entreprise: e, motif }) => (
                <div key={c.id} className="l-ag-tr" data-contact={c.id}>
                  <span className="l-ag-cell">
                    <Link className="l-link" href={`/contacts/${c.id}`}>
                      {c.prenom} {c.nom}
                    </Link>
                    <span className="l-sub-line">
                      {motif === 'rappel_echu' ? `Rappel prévu ${dateHeure(c.prochainRappel)}` : 'À appeler'} · {c.tentatives} tentative{c.tentatives > 1 ? 's' : ''}
                    </span>
                  </span>
                  <span className="l-ag-cell">
                    {e ? <Link className="l-link" href={`/entreprises#${e.id}`}>{e.nom}</Link> : '—'}
                    <span className="l-sub-line">{[c.fonction, dejaAppelee(e?.id)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="l-num" style={{ textAlign: 'left' }}>
                    {c.telephone ? <a className="l-link" href={`tel:${c.telephone.replace(/\s/g, '')}`}>{c.telephone}</a> : '—'}
                  </span>
                  <ActionsAppel contactId={c.id} />
                </div>
              ))}
            </div>
          )}
        </SlabCard>

        <div className="l-row l-row-hero">
          <SlabCard title="Rappels en retard" sub={estAdmin(u) ? 'prochain rappel déjà passé · toute l’équipe' : 'prochain rappel déjà passé · vos contacts'} i={2}>
            <div className="l-card-body pb-2">
              <BigStat value={retard.length} size={30} caption="contacts à rappeler sans tarder" />
            </div>
            {retard.length === 0 ? (
              <LEmpty>Aucun rappel en retard.</LEmpty>
            ) : (
              <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: 'minmax(0, 1.4fr) 110px minmax(0, 1fr)' }}>
                {retard.map((c) => (
                  <div key={c.id} className="l-ag-tr">
                    <span className="l-ag-cell">
                      <Link className="l-link" href={`/contacts/${c.id}`}>{c.prenom} {c.nom}</Link>
                    </span>
                    <span>{nom(c.proprietaire)}</span>
                    <span className="l-muted">{dateHeure(c.prochainRappel)}</span>
                  </div>
                ))}
              </div>
            )}
          </SlabCard>
          <SlabCard title="RDV pris cette semaine" sub="par la personne qui l’a pris" i={3}>
            {semaine.size === 0 ? (
              <LEmpty>Aucun RDV pris cette semaine.</LEmpty>
            ) : (
              <div className="l-card-body">
                {[...semaine.entries()].map(([par, liste]) => (
                  <div key={par} className="mb-3">
                    <div className="l-ag-actions">
                      <Badge tone="ok">{nom(par)}</Badge>
                      <span className="l-muted">{liste.length} RDV</span>
                    </div>
                    <ul className="l-rows">
                      {liste.map((x) => {
                        const c = x.contactId ? contactsParId.get(x.contactId) : undefined;
                        return (
                          <li key={x.id} className="l-ag-tile">
                            {c ? `${c.prenom} ${c.nom}` : x.titre} · {dateHeure(x.debut)} <Chip>{STATUTS_RDV_LABELS[x.statut]}</Chip>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </SlabCard>
        </div>
        <p className="l-ag-note">
          Statuts de prospection : {Object.values(STATUTS_PROSPECTION_LABELS).join(' · ')}. Un contact « ne plus appeler », ou dont l’entreprise est en
          opposition, n’apparaît jamais ici (lib/agence/prospection.ts).
        </p>
      </div>
    </div>
  );
}
