import Link from 'next/link';
import { Chip, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { ChampAttribution } from '@/components/agence/ChampAttribution';
import { contextePage, equipeAffichee, nomsPersonnes } from '@/lib/agence/page';
import { statsEquipe } from '@/lib/agence/equipe';
import { appelsParEntreprise } from '@/lib/agence/doublons';
import { listerComptes } from '@/lib/comptes';
import { ROLES_LABELS } from '@/lib/agence/droits';
import { dateCourte, dateHeure } from '@/lib/agence/referentiel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Équipe (admin seulement) : ce que chaque personne a en main, ce qu'elle a fait ces 7 derniers jours, et la
 * réattribution des entreprises. Une entreprise n'a qu'un prospecteur : la réattribuer emmène ses contacts,
 * et c'est ce qui évite qu'on l'appelle deux fois.
 */
export default function EquipePage() {
  const { r, demo } = contextePage('equipe');
  const nom = nomsPersonnes();
  const now = new Date();
  const comptes = listerComptes().filter((c) => c.actif).map((c) => ({ identifiant: c.identifiant, nom: c.nom, role: c.role }));
  const stats = statsEquipe(
    { comptes, contacts: r.contacts.all(), entreprises: r.entreprises.all(), activites: r.activites.all(), rdv: r.rdv.all(), opportunites: r.opportunites.all() },
    now,
  );
  const entreprises = r.entreprises.all();
  const contactsParEntreprise = new Map<string, number>();
  for (const c of r.contacts.all()) if (c.entrepriseId) contactsParEntreprise.set(c.entrepriseId, (contactsParEntreprise.get(c.entrepriseId) ?? 0) + 1);
  const appels = appelsParEntreprise(r.activites.all());
  const equipe = equipeAffichee();
  const cols = 'minmax(0, 1.2fr) 150px repeat(6, 80px) 130px';
  return (
    <div data-l="Equipe" className="l-page">
      <SlabTitle
        eyebrow="PILOTAGE · ÉQUIPE"
        title="Équipe"
        meta={`${stats.length} personne${stats.length > 1 ? 's' : ''} · 7 derniers jours`}
        right={demo ? <LSampleChip label="DÉMO" /> : undefined}
      />
      <div className="l-stack">
        <SlabCard title="Ce que chacun a en main" sub="contacts attribués, appels et RDV des 7 derniers jours" i={1}>
          {stats.length === 0 ? (
            <LEmpty>Aucun compte. Créez-les avec <code>npm run comptes:init</code>.</LEmpty>
          ) : (
            <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: cols }}>
              <div className="l-ag-tr l-ag-th">
                <span>Personne</span>
                <span>Rôle</span>
                <span>Contacts</span>
                <span>À appeler</span>
                <span>Rappels en retard</span>
                <span>Appels (7 j)</span>
                <span>RDV pris (7 j)</span>
                <span>Opp. ouvertes</span>
                <span>Dernière activité</span>
              </div>
              {stats.map((s) => (
                <div key={s.identifiant} className="l-ag-tr">
                  <span className="l-ag-cell">
                    <Link className="l-link" href={`/journal?personne=${s.identifiant}`}>{s.nom}</Link>
                  </span>
                  <span><Chip>{ROLES_LABELS[s.role]}</Chip></span>
                  <span className="l-num">{s.contacts}</span>
                  <span className="l-num">{s.aAppeler}</span>
                  <span className="l-num">{s.rappelsEnRetard}</span>
                  <span className="l-num">{s.appels7j}</span>
                  <span className="l-num">{s.rdvPris7j}</span>
                  <span className="l-num">{s.opportunitesOuvertes}</span>
                  <span className="l-muted">{s.derniereActivite ? dateHeure(s.derniereActivite) : '—'}</span>
                </div>
              ))}
            </div>
          )}
        </SlabCard>
        <SlabCard title="Attribution des entreprises" sub="changer le prospecteur d’une entreprise emmène tous ses contacts · l’action est inscrite au journal" i={2}>
          {entreprises.length === 0 ? (
            <LEmpty>Aucune entreprise.</LEmpty>
          ) : (
            <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: 'minmax(0, 1.5fr) minmax(0, 0.9fr) 80px minmax(0, 1.4fr) 170px' }}>
              <div className="l-ag-tr l-ag-th">
                <span>Entreprise</span>
                <span>Ville</span>
                <span>Contacts</span>
                <span>Dernier appel</span>
                <span>Prospecteur</span>
              </div>
              {entreprises.map((e) => {
                const d = appels.get(e.id);
                return (
                  <div key={e.id} className="l-ag-tr">
                    <span className="l-ag-cell">{e.nom}</span>
                    <span className="l-ag-cell">{e.ville ?? '—'}</span>
                    <span className="l-num">{contactsParEntreprise.get(e.id) ?? 0}</span>
                    <span className="l-ag-cell l-muted">{d ? `${nom(d.dernierPar)} · ${dateCourte(d.dernierLe)}` : 'jamais appelée'}</span>
                    <ChampAttribution objet="entreprise" id={e.id} actuel={e.proprietaire} equipe={equipe} />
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
