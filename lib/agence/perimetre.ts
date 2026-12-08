/**
 * De qui voit-on les données ? (M3 §1, variante d'équipe de FounderOS)
 *
 * FounderOS est pensé pour un fondateur seul : toutes ses données sont « à lui ». Ici chaque appel,
 * RDV, opportunité, contact et note porte son auteur et son responsable, et chaque lecture est
 * bornée CÔTÉ SERVEUR à la personne connectée :
 *
 *   admin            voit tout ; peut restreindre à une personne (`?personne=`) ;
 *   prospection-rdv  ne voit que ce qui est à lui (auteur ou responsable) ; demander quelqu'un
 *                    d'autre est refusé (403), pas ignoré en silence.
 *
 * Pur : aucune lecture de base ni de requête, pour que les tests couvrent chaque règle.
 */
import type { Activite, Contact, Entreprise, Journal, Opportunite, Projet, Rdv, Tache } from './schemas';
import type { Role } from './droits';

export type Acteur = { identifiant: string; role: Role };

/** Levée quand un prospecteur demande les données d'un autre. Les routes la traduisent en 403. */
export class HorsPerimetre extends Error {
  constructor(message = 'accès refusé : ces données appartiennent à un autre membre de l’équipe') {
    super(message);
  }
}

export const estAdmin = (a: Acteur) => a.role === 'admin';

/**
 * La personne dont on lit les données : l'admin choisit (vide = toute l'équipe), tout autre rôle est
 * lui-même, et ne peut demander que lui-même.
 */
export function personneVisee(a: Acteur, demandee: string | null | undefined): string | null {
  const d = demandee?.trim() || null;
  if (estAdmin(a)) return d;
  if (d && d !== a.identifiant) throw new HorsPerimetre();
  return a.identifiant;
}

export const contactEstA = (c: Pick<Contact, 'proprietaire'>, id: string) => c.proprietaire === id;
export const entrepriseEstA = (e: Pick<Entreprise, 'proprietaire'>, id: string) => e.proprietaire === id;
export const opportuniteEstA = (o: Pick<Opportunite, 'proprietaire' | 'auteur'>, id: string) => o.proprietaire === id || o.auteur === id;
export const rdvEstA = (r: Pick<Rdv, 'prisPar' | 'responsable'>, id: string) => r.prisPar === id || r.responsable === id;
export const activiteEstA = (a: Pick<Activite, 'auteur' | 'responsable'>, id: string) => a.auteur === id || a.responsable === id;
export const journalEstA = (j: Pick<Journal, 'acteur'>, id: string) => j.acteur === id;
export const tacheEstA = (t: Pick<Tache, 'responsable'>, id: string) => t.responsable === id;

/**
 * Un projet est à une personne quand son opportunité ou son entreprise l'est (auteur ou responsable de l'opportunité,
 * prospecteur de l'entreprise). Un projet sans lien n'est visible que de l'admin.
 */
export function projetEstA(
  p: Pick<Projet, 'entrepriseId' | 'opportuniteId'>,
  id: string,
  liens: { opportunites: ReadonlyMap<string, Pick<Opportunite, 'proprietaire' | 'auteur'>>; entreprises: ReadonlyMap<string, Pick<Entreprise, 'proprietaire'>> },
): boolean {
  const o = p.opportuniteId ? liens.opportunites.get(p.opportuniteId) : undefined;
  const e = p.entrepriseId ? liens.entreprises.get(p.entrepriseId) : undefined;
  return (!!o && opportuniteEstA(o, id)) || (!!e && entrepriseEstA(e, id));
}

/** Garde les lignes de `personne` (null : tout). */
export function dePersonne<T>(lignes: readonly T[], personne: string | null, est: (l: T, id: string) => boolean): T[] {
  return personne ? lignes.filter((l) => est(l, personne)) : [...lignes];
}

/** Peut-on lire / modifier cet objet ? L'admin toujours ; les autres seulement ce qui est à eux. */
export function peutToucher<T>(a: Acteur, ligne: T, est: (l: T, id: string) => boolean): boolean {
  return estAdmin(a) || est(ligne, a.identifiant);
}
