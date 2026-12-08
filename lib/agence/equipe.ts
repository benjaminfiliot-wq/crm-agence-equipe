/**
 * Vue d'équipe de l'admin (M3 §1) : pour chaque personne, ce qu'elle a en main et ce qu'elle a fait.
 * Pur : les routes et la page lui passent les lignes.
 */
import { enOpposition } from './prospection';
import type { Role } from './droits';
import type { Activite, Contact, Entreprise, Opportunite, Rdv } from './schemas';
import { ETAPES_VENTE_OUVERTES } from './referentiel';

const JOUR = 86_400_000;

export type LigneEquipe = {
  identifiant: string;
  nom: string;
  role: Role;
  contacts: number;
  entreprises: number;
  aAppeler: number;
  rappelsEnRetard: number;
  appels7j: number;
  rdvPris7j: number;
  opportunitesOuvertes: number;
  derniereActivite: string | null;
};

export function statsEquipe(
  d: {
    comptes: readonly { identifiant: string; nom: string; role: Role }[];
    contacts: readonly Contact[];
    entreprises: readonly Entreprise[];
    activites: readonly Activite[];
    rdv: readonly Rdv[];
    opportunites: readonly Opportunite[];
  },
  now: Date,
): LigneEquipe[] {
  const parId = new Map(d.entreprises.map((e) => [e.id, e]));
  const depuis = now.getTime() - 7 * JOUR;
  return d.comptes.map((c) => {
    const siens = d.contacts.filter((x) => x.proprietaire === c.identifiant && !enOpposition(x, parId));
    const actes = d.activites.filter((a) => a.auteur === c.identifiant);
    return {
      identifiant: c.identifiant, nom: c.nom, role: c.role,
      contacts: d.contacts.filter((x) => x.proprietaire === c.identifiant).length,
      entreprises: d.entreprises.filter((e) => e.proprietaire === c.identifiant).length,
      aAppeler: siens.filter((x) => x.statutProspection === 'a_appeler').length,
      rappelsEnRetard: siens.filter((x) => x.statutProspection === 'rappel' && x.prochainRappel && Date.parse(x.prochainRappel) < now.getTime()).length,
      appels7j: actes.filter((a) => a.type === 'appel' && Date.parse(a.le) >= depuis).length,
      rdvPris7j: d.rdv.filter((r) => r.prisPar === c.identifiant && Date.parse(r.prisLe) >= depuis).length,
      opportunitesOuvertes: d.opportunites.filter((o) => o.proprietaire === c.identifiant && ETAPES_VENTE_OUVERTES.includes(o.etape)).length,
      derniereActivite: actes.reduce<string | null>((m, a) => (!m || a.le > m ? a.le : m), null),
    };
  });
}
