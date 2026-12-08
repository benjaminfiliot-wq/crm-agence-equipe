/**
 * Prospection téléphonique des prospecteurs de l'équipe.
 * Logique pure : les routes et les pages l'appellent, les tests la couvrent sans base.
 *
 * Règle d'or : « ne plus appeler » est exclu PARTOUT. L'opposition posée sur
 * l'entreprise vaut pour tous ses contacts.
 */
import type { Contact, Entreprise, Rdv } from './schemas';
import type { ResultatAppel, StatutProspection } from './referentiel';

const JOUR = 86_400_000;

/** Vrai quand le contact ne doit plus jamais être appelé : son opposition ou celle de son entreprise. */
export function enOpposition(contact: Pick<Contact, 'statutProspection' | 'entrepriseId'>, entreprises: ReadonlyMap<string, Pick<Entreprise, 'statutProspection'>>): boolean {
  if (contact.statutProspection === 'ne_plus_appeler') return true;
  const e = contact.entrepriseId ? entreprises.get(contact.entrepriseId) : undefined;
  return e?.statutProspection === 'ne_plus_appeler';
}

/** Fin de la journée en cours, heure de Paris approchée par l'heure locale du serveur. */
export function finDeJournee(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
}

/** Lundi 00:00 et dimanche 23:59 de la semaine de `now`. */
export function semaineDe(now: Date): { debut: Date; fin: Date } {
  const debut = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return { debut, fin: new Date(debut.getTime() + 7 * JOUR - 1) };
}

export type LigneAppel = { contact: Contact; entreprise: Entreprise | null; motif: 'a_appeler' | 'rappel_echu' };

/**
 * « Ma liste d'appels du jour » : les contacts de `identifiant` à appeler et ses
 * rappels échus (prochain rappel avant la fin de la journée). Jamais un contact
 * en opposition, ni directement ni par son entreprise. Rappels échus d'abord,
 * du plus ancien au plus récent, puis les « à appeler » par nom.
 */
export function listeDuJour(contacts: readonly Contact[], entreprises: readonly Entreprise[], identifiant: string, now: Date): LigneAppel[] {
  const parId = new Map(entreprises.map((e) => [e.id, e]));
  const fin = finDeJournee(now).getTime();
  const lignes: LigneAppel[] = [];
  for (const c of contacts) {
    if (c.proprietaire !== identifiant || enOpposition(c, parId)) continue;
    const entreprise = c.entrepriseId ? parId.get(c.entrepriseId) ?? null : null;
    if (c.statutProspection === 'a_appeler') lignes.push({ contact: c, entreprise, motif: 'a_appeler' });
    else if (c.statutProspection === 'rappel' && c.prochainRappel && Date.parse(c.prochainRappel) <= fin) {
      lignes.push({ contact: c, entreprise, motif: 'rappel_echu' });
    }
  }
  return lignes.sort((a, b) => {
    if (a.motif !== b.motif) return a.motif === 'rappel_echu' ? -1 : 1;
    if (a.motif === 'rappel_echu') return Date.parse(a.contact.prochainRappel!) - Date.parse(b.contact.prochainRappel!);
    return a.contact.nom.localeCompare(b.contact.nom, 'fr');
  });
}

/** Rappels en retard : prochain rappel déjà passé, toutes personnes ou une seule. Opposition exclue. */
export function rappelsEnRetard(contacts: readonly Contact[], entreprises: readonly Entreprise[], now: Date, identifiant?: string): Contact[] {
  const parId = new Map(entreprises.map((e) => [e.id, e]));
  return contacts
    .filter((c) => (!identifiant || c.proprietaire === identifiant) && c.statutProspection === 'rappel' && !!c.prochainRappel
      && Date.parse(c.prochainRappel) < now.getTime() && !enOpposition(c, parId))
    .sort((a, b) => Date.parse(a.prochainRappel!) - Date.parse(b.prochainRappel!));
}

/** RDV pris cette semaine (date de prise), regroupés par la personne qui les a pris. */
export function rdvPrisCetteSemaine(rdv: readonly Rdv[], now: Date): Map<string, Rdv[]> {
  const { debut, fin } = semaineDe(now);
  const out = new Map<string, Rdv[]>();
  for (const r of rdv) {
    const t = Date.parse(r.prisLe);
    if (t < debut.getTime() || t > fin.getTime()) continue;
    out.set(r.prisPar, [...(out.get(r.prisPar) ?? []), r]);
  }
  return out;
}

/** Délai de rappel par défaut quand l'appelant n'en choisit pas. */
const DELAI_RAPPEL_JOURS: Partial<Record<ResultatAppel, number>> = { sans_reponse: 1, messagerie: 2, barrage: 1 };

/**
 * Ce que devient le contact après un résultat d'appel. Le compteur de tentatives
 * augmente toujours ; « RDV pris » le rend intéressé ; « ne plus appeler » est
 * définitif. Un `rappelLe` explicite l'emporte sur le délai par défaut.
 */
export function apresAppel(
  contact: Pick<Contact, 'tentatives'>,
  resultat: ResultatAppel,
  now: Date,
  rappelLe?: string | null,
): { statutProspection: StatutProspection; tentatives: number; prochainRappel: string | null } {
  const tentatives = contact.tentatives + 1;
  const neuf9h = (jours: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + jours, 9, 0, 0, 0);
    return d.toISOString();
  };
  switch (resultat) {
    case 'sans_reponse':
    case 'messagerie':
    case 'barrage':
      return { statutProspection: 'rappel', tentatives, prochainRappel: rappelLe ?? neuf9h(DELAI_RAPPEL_JOURS[resultat] ?? 1) };
    case 'echange':
      return rappelLe ? { statutProspection: 'rappel', tentatives, prochainRappel: rappelLe } : { statutProspection: 'appele', tentatives, prochainRappel: null };
    case 'rdv':
      return { statutProspection: 'interesse', tentatives, prochainRappel: null };
    case 'pas_interesse':
      return { statutProspection: 'pas_interesse', tentatives, prochainRappel: null };
    case 'ne_plus_appeler':
      return { statutProspection: 'ne_plus_appeler', tentatives, prochainRappel: null };
  }
}
