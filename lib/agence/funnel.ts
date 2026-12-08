/**
 * Le funnel de l'agence, calculé sur le VRAI journal des étapes des opportunités (table agence_etapes) :
 * chaque changement d'étape y laisse une ligne datée avec son auteur. Plus de projection : une étape n'est
 * « atteinte » que si une ligne du journal le dit.
 *
 * Deux règles d'honnêteté :
 *   - une opportunité reprise d'avant le journal (une seule ligne d'origine « reprise » : son étape actuelle)
 *     n'a pas d'historique ; elle est comptée à part et exclue des taux de passage ;
 *   - « atteint l'étape » veut dire « a atteint cette étape ou une étape plus avancée » (une opportunité créée
 *     directement à la découverte a bien dépassé la qualification) ; perdu et « pas maintenant » ne comptent
 *     pas comme une avancée.
 *
 * Pur : la page lui passe les lignes.
 */
import { ETAPES_VENTE_OUVERTES, type EtapeVente } from './referentiel';
import type { EtapeOpp, Opportunite } from './schemas';

const JOUR = 86_400_000;

/** Les étapes du chemin de vente, dans l'ordre, jusqu'à « gagné ». */
export const CHEMIN_FUNNEL: readonly EtapeVente[] = [...ETAPES_VENTE_OUVERTES, 'gagne'];

export type LigneFunnel = {
  etape: EtapeVente;
  /** Opportunités (avec historique) qui ont atteint cette étape ou une plus avancée. */
  atteintes: number;
  /** Part de celles de l'étape précédente qui sont arrivées ici (0-100), null pour la première étape. */
  passage: number | null;
  /** Durée médiane passée dans l'étape, en jours, sur les passages terminés ; null s'il n'y en a pas encore. */
  joursMedian: number | null;
  /** Opportunités qui s'y trouvent maintenant. */
  enCours: number;
};

export type Transition = { id: string; opportuniteId: string; titre: string; de: EtapeVente | null; vers: EtapeVente; par: string; le: string };

export type FunnelAgence = {
  lignes: LigneFunnel[];
  ouvertes: number;
  gagnees: number;
  perdues: number;
  pasMaintenant: number;
  /** Opportunités sans historique (reprises) : exclues des taux. */
  sansHistorique: number;
  avecHistorique: number;
  /** Date de la plus ancienne ligne réelle du journal, null s'il n'y en a pas. */
  journalDepuis: string | null;
  recentes: Transition[];
  /** Somme des montants estimés des opportunités ouvertes (admin seulement : le montant est null sinon). */
  montantOuvert: number | null;
};

const rang = (e: EtapeVente) => CHEMIN_FUNNEL.indexOf(e);

function mediane(valeurs: number[]): number | null {
  if (valeurs.length === 0) return null;
  const v = [...valeurs].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

export function calculerFunnel(opportunites: readonly Opportunite[], etapes: readonly EtapeOpp[], opts: { montants: boolean; recentes?: number } = { montants: false }): FunnelAgence {
  const parOpp = new Map<string, EtapeOpp[]>();
  for (const e of etapes) parOpp.set(e.opportuniteId, [...(parOpp.get(e.opportuniteId) ?? []), e]);
  const visibles = new Set(opportunites.map((o) => o.id));

  const atteintes = new Map<EtapeVente, number>(CHEMIN_FUNNEL.map((e) => [e, 0]));
  const durees = new Map<EtapeVente, number[]>(CHEMIN_FUNNEL.map((e) => [e, []]));
  let sansHistorique = 0;
  let avecHistorique = 0;
  for (const o of opportunites) {
    const lignes = (parOpp.get(o.id) ?? []).sort((a, b) => a.le.localeCompare(b.le));
    if (lignes.length === 0 || lignes.every((l) => l.origine === 'reprise')) {
      sansHistorique += 1;
      continue;
    }
    avecHistorique += 1;
    const plusLoin = Math.max(-1, ...lignes.map((l) => rang(l.vers)));
    for (let k = 0; k <= plusLoin; k += 1) atteintes.set(CHEMIN_FUNNEL[k], (atteintes.get(CHEMIN_FUNNEL[k]) ?? 0) + 1);
    lignes.forEach((l, i) => {
      const suivante = lignes[i + 1];
      if (suivante && rang(l.vers) >= 0) durees.get(l.vers)!.push((Date.parse(suivante.le) - Date.parse(l.le)) / JOUR);
    });
  }

  const lignes: LigneFunnel[] = CHEMIN_FUNNEL.map((etape, k) => {
    const n = atteintes.get(etape) ?? 0;
    const avant = k === 0 ? null : atteintes.get(CHEMIN_FUNNEL[k - 1]) ?? 0;
    const med = mediane(durees.get(etape) ?? []);
    return {
      etape, atteintes: n, passage: avant == null ? null : avant === 0 ? null : Math.round((n / avant) * 100),
      joursMedian: med == null ? null : Math.round(med * 10) / 10, enCours: opportunites.filter((o) => o.etape === etape).length,
    };
  });

  const titres = new Map(opportunites.map((o) => [o.id, o.titre]));
  const reelles = etapes.filter((e) => e.origine === 'reel' && visibles.has(e.opportuniteId));
  const recentes = [...reelles]
    .sort((a, b) => b.le.localeCompare(a.le))
    .slice(0, opts.recentes ?? 12)
    .map((e) => ({ id: e.id, opportuniteId: e.opportuniteId, titre: titres.get(e.opportuniteId) ?? '—', de: e.de, vers: e.vers, par: e.par, le: e.le }));

  const ouvertes = opportunites.filter((o) => ETAPES_VENTE_OUVERTES.includes(o.etape));
  return {
    lignes,
    ouvertes: ouvertes.length,
    gagnees: opportunites.filter((o) => o.etape === 'gagne').length,
    perdues: opportunites.filter((o) => o.etape === 'perdu').length,
    pasMaintenant: opportunites.filter((o) => o.etape === 'pas_maintenant').length,
    sansHistorique,
    avecHistorique,
    journalDepuis: reelles.reduce<string | null>((m, e) => (!m || e.le < m ? e.le : m), null),
    recentes,
    montantOuvert: opts.montants ? ouvertes.reduce((s, o) => s + (o.montantEstime ?? 0), 0) : null,
  };
}
