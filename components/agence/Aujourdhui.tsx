import Link from 'next/link';
import { PhoneCall } from 'lucide-react';
import { Chip, InsightCard, LEmpty, LSampleChip, MeterStack, Pressable, SlabCard, SlabTitle } from '@/components/legacy';
import { contextePage, nomsPersonnes } from '@/lib/agence/page';
import { adminParDefaut } from '@/lib/agence/service';
import { activiteEstA, contactEstA, dePersonne, estAdmin, opportuniteEstA, rdvEstA } from '@/lib/agence/perimetre';
import { listeDuJour, rappelsEnRetard, rdvPrisCetteSemaine } from '@/lib/agence/prospection';
import { ETAPES_VENTE_LABELS, ETAPES_VENTE_OUVERTES, STATUTS_RDV_LABELS, dateHeure, euros } from '@/lib/agence/referentiel';
import { aPermission } from '@/lib/agence/droits';

/**
 * « Aujourd'hui » : le centre de commande de FounderOS recentré sur l'agence
 *, dans le kit Bennett Legacy. Il lit les tables de l'agence :
 * la liste d'appels de la personne connectée, les rappels en retard, les RDV,
 * les vues de l’agence (sans prochaine action, réponses non
 * traitées, devis) et, pour l'admin seulement, projets bloqués et paiements à vérifier.
 */
function salut(now: Date): string {
  const h = now.getHours();
  return h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour';
}

export function Aujourdhui() {
  const { u, r, demo } = contextePage('crm');
  const nom = nomsPersonnes();
  const now = new Date();
  const moi = u.origine === 'compte' ? u.identifiant : adminParDefaut();
  // Variante d'équipe : l'admin voit toute l'équipe, un prospecteur ne voit que ce qui est à lui.
  const portee = estAdmin(u) ? null : u.identifiant;
  const entreprises = r.entreprises.all();
  const contacts = dePersonne(r.contacts.all(), portee, contactEstA);
  const liste = listeDuJour(contacts, entreprises, moi, now);
  const retard = rappelsEnRetard(contacts, entreprises, now);
  const rdv = dePersonne(r.rdv.all(), portee, rdvEstA);
  const aVenir = rdv.filter((x) => x.statut === 'prevu' && Date.parse(x.debut) >= now.getTime()).slice(0, 5);
  const semaine = [...rdvPrisCetteSemaine(rdv, now).values()].reduce((s, l) => s + l.length, 0);
  const opps = dePersonne(r.opportunites.all(), portee, opportuniteEstA);
  const ouvertes = opps.filter((o) => ETAPES_VENTE_OUVERTES.includes(o.etape));
  const sansAction = ouvertes.filter((o) => !o.prochaineAction);
  const reponses = ouvertes.filter((o) => o.reponseEnAttente);
  const devis = ouvertes.filter((o) => o.etape === 'proposition');
  const debutJour = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const appelsEquipe = dePersonne(r.activites.all("WHERE type = 'appel' AND le >= ?", debutJour), portee, activiteEstA);
  const admin = aPermission(u.role, 'finances');
  const projets = r.projets.all();
  const bloques = projets.filter((p) => p.bloque);
  const paiements = admin ? r.paiements.all() : [];
  const aVerifier = paiements.filter((p) => p.aVerifier);
  const contactsParId = new Map(contacts.map((c) => [c.id, c]));
  const maxEtape = Math.max(1, ...ETAPES_VENTE_OUVERTES.map((e) => ouvertes.filter((o) => o.etape === e).length));

  return (
    <div data-l="Aujourdhui" className="l-page">
      <SlabTitle
        eyebrow="AUJOURD’HUI · CRM DE L’AGENCE"
        title={`${salut(now)}, ${u.origine === 'compte' ? u.nom : nom(moi)}`}
        meta={`${liste.length} appel${liste.length > 1 ? 's' : ''} à passer · ${retard.length} rappel${retard.length > 1 ? 's' : ''} en retard · ${semaine} RDV pris cette semaine · ${ouvertes.length} opportunité${ouvertes.length > 1 ? 's' : ''} ouverte${ouvertes.length > 1 ? 's' : ''}`}
        right={
          <>
            {demo && <LSampleChip label="DÉMO" />}
            <Pressable tone="primary" href="/prospection">
              <PhoneCall size={13} aria-hidden /> Ma liste d’appels
            </Pressable>
          </>
        }
      />
      <div className="l-stack">
        <dl className="l-strip" style={{ margin: '0 24px' }}>
          <div><dt>Ma liste du jour</dt><dd>{liste.length}</dd></div>
          <div><dt>Rappels en retard</dt><dd>{retard.length}</dd></div>
          <div><dt>RDV à venir</dt><dd>{aVenir.length}</dd></div>
          {admin ? (
            <div><dt>Paiements à vérifier</dt><dd>{aVerifier.length}</dd></div>
          ) : (
            <div><dt>Devis en cours</dt><dd>{devis.length}</dd></div>
          )}
        </dl>
        <div className="l-row l-row-hero">
          <SlabCard title="À appeler maintenant" sub={`liste de ${nom(moi)} · rappels échus d’abord`} action={<Pressable href="/prospection">Tout voir</Pressable>} i={1}>
            {liste.length === 0 ? (
              <LEmpty>Rien à appeler aujourd’hui.</LEmpty>
            ) : (
              <ul className="l-rows l-card-body">
                {liste.slice(0, 6).map(({ contact: c, entreprise: e, motif }) => (
                  <li key={c.id} className="l-ag-tile">
                    <Link className="l-link" href={`/contacts/${c.id}`}>{c.prenom} {c.nom}</Link> · {e?.nom ?? 'sans entreprise'}
                    <span className="l-sub-line">{motif === 'rappel_echu' ? `rappel prévu ${dateHeure(c.prochainRappel)}` : 'à appeler'} · {c.telephone ?? 'pas de téléphone'}</span>
                  </li>
                ))}
              </ul>
            )}
          </SlabCard>
          <InsightCard
            badge={estAdmin(u) ? 'Appels de l’équipe aujourd’hui' : 'Mes appels aujourd’hui'}
            icon={<PhoneCall size={13} strokeWidth={1.7} aria-hidden />}
            value={appelsEquipe.length}
            headline={appelsEquipe.length > 0 ? `${appelsEquipe.filter((a) => a.resultat === 'rdv').length} RDV pris sur ${appelsEquipe.length} appels.` : 'Aucun appel passé pour l’instant.'}
            body={`${estAdmin(u) ? 'Toutes personnes confondues' : 'Vos appels'}, depuis minuit. ${retard.length} rappel${retard.length > 1 ? 's' : ''} en retard${estAdmin(u) ? ' dans l’équipe' : ''}.`}
            frac={appelsEquipe.length ? Math.min(1, appelsEquipe.length / 20) : 0}
            i={2}
          />
        </div>
        <div className="l-row l-row-three">
          <SlabCard title="Prochains rendez-vous" sub="prévus, avec qui les a pris" action={<Pressable href="/rdv">Rendez-vous</Pressable>} i={3}>
            {aVenir.length === 0 ? (
              <LEmpty>Aucun rendez-vous prévu.</LEmpty>
            ) : (
              <ul className="l-rows l-card-body">
                {aVenir.map((x) => {
                  const c = x.contactId ? contactsParId.get(x.contactId) : undefined;
                  return (
                    <li key={x.id} className="l-ag-tile">
                      {dateHeure(x.debut)} · {c ? `${c.prenom} ${c.nom}` : x.titre}
                      <span className="l-sub-line">pris par {nom(x.prisPar)} · {STATUTS_RDV_LABELS[x.statut]}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </SlabCard>
          <SlabCard title="À traiter" sub="vues de l’agence" action={<Pressable href="/opportunites">Pipeline</Pressable>} i={4}>
            <ul className="l-rows l-card-body">
              <li className="l-ag-tile"><Link className="l-link" href="/opportunites?vue=sans-action">Sans prochaine action</Link> <Chip tone={sansAction.length ? 'warn' : 'ok'}>{sansAction.length}</Chip></li>
              <li className="l-ag-tile"><Link className="l-link" href="/opportunites?vue=reponses">Réponses non traitées</Link> <Chip tone={reponses.length ? 'warn' : 'ok'}>{reponses.length}</Chip></li>
              <li className="l-ag-tile"><Link className="l-link" href="/opportunites?vue=devis">Devis</Link> <Chip>{devis.length}</Chip></li>
              <li className="l-ag-tile"><Link className="l-link" href="/projets">Projets bloqués</Link> <Chip tone={bloques.length ? 'err' : 'ok'}>{bloques.length}</Chip></li>
              {admin && (
                <li className="l-ag-tile"><Link className="l-link" href="/finances">Paiements à vérifier</Link> <Chip tone={aVerifier.length ? 'warn' : 'ok'}>{aVerifier.length}</Chip>{aVerifier.length > 0 && <span className="l-sub-line">{euros(aVerifier.reduce((s, p) => s + p.montant, 0))} en attente de contrôle</span>}</li>
              )}
            </ul>
          </SlabCard>
          <SlabCard title="Pipeline de vente" sub="opportunités ouvertes par étape" i={5}>
            <div className="l-card-body">
              <MeterStack
                dense
                meters={ETAPES_VENTE_OUVERTES.map((e) => {
                  const n = ouvertes.filter((o) => o.etape === e).length;
                  return { label: ETAPES_VENTE_LABELS[e], frac: n / maxEtape, display: String(n) };
                })}
                empty="Aucune opportunité ouverte."
                foot={`${opps.filter((o) => o.etape === 'gagne').length} gagnée(s) · ${opps.filter((o) => o.etape === 'perdu').length} perdue(s)`}
              />
            </div>
          </SlabCard>
        </div>
      </div>
    </div>
  );
}
