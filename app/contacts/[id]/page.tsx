import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Chip, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { ActionsAppel } from '@/components/agence/ActionsAppel';
import { BoutonOpposition, ChampStatutRdv, CopierLien } from '@/components/agence/Champs';
import { redirect } from 'next/navigation';
import { contextePage, nomsPersonnes } from '@/lib/agence/page';
import { contactEstA, estAdmin } from '@/lib/agence/perimetre';
import { enOpposition } from '@/lib/agence/prospection';
import {
  ETAPES_VENTE_LABELS, RESULTATS_APPEL_LABELS, STATUTS_PROSPECTION_LABELS, TYPES_ACTIVITE_LABELS, dateCourte, dateHeure,
} from '@/lib/agence/referentiel';
import { lienReservation } from '@/lib/connectors/calcom';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Fiche contact : identité, statut de prospection, opposition (le contact ou
 * son entreprise), lien de réservation Cal.com copiable, résultats d'appel en
 * un clic, historique des activités, RDV (avec qui les a pris) et opportunités.
 */
export default function FicheContact({ params }: { params: { id: string } }) {
  const { u, r, demo } = contextePage('crm');
  const nom = nomsPersonnes();
  const c = r.contacts.get(params.id);
  if (!c) notFound();
  // Variante d'équipe : la fiche d'un contact attribué à quelqu'un d'autre est refusée à un prospecteur.
  if (!estAdmin(u) && !contactEstA(c, u.identifiant)) redirect('/interdit');
  const entreprises = new Map(r.entreprises.all().map((e) => [e.id, e]));
  const e = c.entrepriseId ? entreprises.get(c.entrepriseId) : undefined;
  const opposition = enOpposition(c, entreprises);
  const activites = r.activites.all('WHERE contact_id = ?', c.id);
  const rdv = r.rdv.all('WHERE contact_id = ?', c.id);
  const opps = r.opportunites.all('WHERE contact_id = ?', c.id);
  const lien = lienReservation();
  const admin = u.role === 'admin';

  return (
    <div data-l="FicheContact" className="l-page">
      <SlabTitle
        eyebrow="FICHE CONTACT · CRM DE L’AGENCE"
        title={`${c.prenom} ${c.nom}`}
        meta={`${c.fonction ?? 'Fonction non renseignée'}${e ? ` · ${e.nom}` : ''} · propriétaire ${nom(c.proprietaire)} · ${c.tentatives} tentative${c.tentatives > 1 ? 's' : ''}`}
        right={
          <>
            {demo && <LSampleChip label="DÉMO" />}
            {opposition ? <Chip tone="err">Ne plus appeler</Chip> : <Chip tone="ok">{STATUTS_PROSPECTION_LABELS[c.statutProspection]}</Chip>}
          </>
        }
      />
      <div className="l-stack">
        <div className="l-row l-row-hero">
          <SlabCard title="Appeler" sub={opposition ? 'opposition : aucun appel possible' : 'un clic par résultat · crée une activité « Appel »'} i={1}>
            <div className="l-card-body">
              {opposition ? (
                <p className="l-muted">
                  {c.statutProspection === 'ne_plus_appeler' ? 'Ce contact a demandé à ne plus être appelé.' : `L’entreprise ${e?.nom ?? ''} est en opposition : aucun de ses contacts n’est appelé.`}
                </p>
              ) : (
                <>
                  <p className="mb-3">
                    {c.telephone ? <a className="l-link" href={`tel:${c.telephone.replace(/\s/g, '')}`}>{c.telephone}</a> : 'Pas de téléphone'}
                    {c.email && <span className="l-muted"> · {c.email}</span>}
                  </p>
                  <ActionsAppel contactId={c.id} />
                </>
              )}
            </div>
          </SlabCard>
          <SlabCard title="Prise de rendez-vous" sub="lien public de réservation de l’agence (Cal.com)" i={2}>
            <div className="l-card-body">
              {lien ? (
                <CopierLien lien={lien} />
              ) : (
                <p className="l-muted">Lien de réservation non réglé (CRM_LIEN_RESERVATION dans .env.local).</p>
              )}
              <dl className="l-kv mt-3">
                <div><dt>Prochain rappel</dt><dd>{opposition ? '—' : dateHeure(c.prochainRappel)}</dd></div>
                <div><dt>Source de la liste</dt><dd>{c.sourceListe ?? '—'}</dd></div>
                <div><dt>Entreprise</dt><dd>{e ? <Link className="l-link" href={`/entreprises#${e.id}`}>{e.nom}</Link> : '—'}</dd></div>
              </dl>
              {!opposition && (
                <div className="mt-3">
                  <BoutonOpposition cible="contacts" id={c.id} actif={false} />
                </div>
              )}
            </div>
          </SlabCard>
        </div>
        <div className="l-row l-row-three">
          <SlabCard title="Activités" sub={`${activites.length} au total`} i={3}>
            {activites.length === 0 ? (
              <LEmpty>Aucune activité.</LEmpty>
            ) : (
              <ul className="l-rows l-card-body">
                {activites.slice(0, 12).map((a) => (
                  <li key={a.id} className="l-ag-tile">
                    {TYPES_ACTIVITE_LABELS[a.type]}
                    {a.resultat ? ` · ${RESULTATS_APPEL_LABELS[a.resultat]}` : ''} · {nom(a.auteur)}
                    <span className="l-sub-line">{dateHeure(a.le)}{a.notes ? ` · ${a.notes}` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </SlabCard>
          <SlabCard title="Rendez-vous" sub="relié à l’opportunité · pris par" i={4}>
            {rdv.length === 0 ? (
              <LEmpty>Aucun rendez-vous.</LEmpty>
            ) : (
              <ul className="l-rows l-card-body">
                {rdv.map((x) => (
                  <li key={x.id} className="l-ag-tile">
                    {x.titre} · {dateHeure(x.debut)}
                    <span className="l-sub-line">pris par {nom(x.prisPar)} le {dateCourte(x.prisLe)}{x.source === 'calcom' ? ' · Cal.com' : ''}</span>
                    <ChampStatutRdv id={x.id} statut={x.statut} />
                  </li>
                ))}
              </ul>
            )}
          </SlabCard>
          <SlabCard title="Opportunités" sub="pipeline de vente" i={5}>
            {opps.length === 0 ? (
              <LEmpty>Aucune opportunité.</LEmpty>
            ) : (
              <ul className="l-rows l-card-body">
                {opps.map((o) => (
                  <li key={o.id} className="l-ag-tile">
                    <Link className="l-link" href={`/opportunites#${o.id}`}>{o.titre}</Link> · {ETAPES_VENTE_LABELS[o.etape]}
                    <span className="l-sub-line">
                      {o.prochaineAction ?? 'Sans prochaine action'}
                      {admin && o.montantEstime != null ? ` · estimé ${new Intl.NumberFormat('fr-FR').format(o.montantEstime)} €` : ''}
                    </span>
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
