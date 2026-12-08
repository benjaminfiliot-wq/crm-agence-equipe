/**
 * D'où vient le catalogue d'offres : le fichier JSON que désigne `CRM_CATALOGUE` (un chemin, HORS du dépôt),
 * sinon le catalogue d'exemple. Lu une fois par processus, validé par zod (lib/agence/catalogue.ts). Absent ou
 * invalide : on retombe sur l'exemple et on le DIT (`origine: 'exemple'` et `message`), jamais en silence.
 *
 * Réservé au serveur (lecture de fichier).
 */
import fs from 'node:fs';
import { readEnvLocal } from '@/lib/creds';
import { CATALOGUE_EXEMPLE, lireCatalogue, type Offre } from './catalogue';

export type CatalogueActif = {
  offres: readonly Offre[];
  /** `fichier` : le catalogue de l'agence ; `exemple` : celui du dépôt, fictif. */
  origine: 'fichier' | 'exemple';
  /** Pourquoi l'exemple est utilisé (null quand le fichier est chargé). Sans chemin : la page peut l'afficher. */
  message: string | null;
};

let memo: { cle: string; actif: CatalogueActif } | null = null;

function chemin(): string {
  return (process.env.CRM_CATALOGUE || readEnvLocal().CRM_CATALOGUE || '').trim();
}

function charger(f: string): CatalogueActif {
  const exemple = (message: string): CatalogueActif => ({ offres: CATALOGUE_EXEMPLE, origine: 'exemple', message });
  if (!f) return exemple('Catalogue d’exemple : aucun catalogue d’agence n’est configuré (variable CRM_CATALOGUE).');
  let texte: string;
  try {
    texte = fs.readFileSync(f, 'utf8');
  } catch {
    return exemple('Catalogue d’exemple : le fichier désigné par CRM_CATALOGUE est introuvable ou illisible.');
  }
  const lu = lireCatalogue(texte);
  if (!lu.ok) return exemple(`Catalogue d’exemple : le fichier désigné par CRM_CATALOGUE est invalide (${lu.raison}).`);
  return { offres: lu.offres, origine: 'fichier', message: null };
}

/** Le catalogue en service (mémorisé par chemin ; `reinitialiserCatalogue()` pour les tests). */
export function catalogueActif(): CatalogueActif {
  const f = chemin();
  if (!memo || memo.cle !== f) memo = { cle: f, actif: charger(f) };
  return memo.actif;
}

export function reinitialiserCatalogue(): void {
  memo = null;
}

/** Les niches du catalogue en service, dans l'ordre du catalogue, sans doublon (formulaires, démo). */
export function nichesDuCatalogue(): string[] {
  return [...new Set(catalogueActif().offres.filter((o) => o.palier === 'sur_mesure').map((o) => o.niche))];
}
