/**
 * Catalogue d'offres du CRM : les types, le catalogue D'EXEMPLE livré avec le dépôt, la validation d'un
 * catalogue fourni par l'agence et les fonctions d'affichage. Pur et sûr côté client (aucun import node).
 *
 * Le dépôt est public : il ne contient AUCUNE offre réelle ni aucun montant réel. Les montants ci-dessous sont
 * manifestement fictifs (1 111, 2 222…). Le vrai catalogue vit hors du dépôt, dans un fichier JSON que
 * `CRM_CATALOGUE` désigne (lib/agence/catalogue-source.ts le lit et le valide avec `FichierCatalogueSchema`).
 *
 * Les fourchettes sont INTERNES : seul l'admin les voit. Tout ce qui part vers un rôle non admin passe par
 * `offrePublique()`, qui les retire. Les montants d'une proposition ne viennent jamais d'un modèle de langage.
 */
import { z } from 'zod';
import { PALIERS, type Palier } from './referentiel';

export type Fourchettes = {
  initialMin: number | null;
  initialMax: number | null;
  mensuelMin: number | null;
  mensuelMax: number | null;
  /** Note de chiffrage quand une fourchette ne suffit pas (« Gratuit », « sur devis selon le besoin »). */
  note: string | null;
};

export type Offre = {
  code: string;
  palier: Palier;
  niche: string;
  niveau: string;
  nom: string;
  version: string;
  validation: 'hypothese' | 'validee';
  source: string;
  fourchettes: Fourchettes;
};

/** Ce qu'un rôle sans accès aux fourchettes reçoit. */
export type OffrePublique = Omit<Offre, 'fourchettes'> & { surDevis: boolean };

export const SUR_DEVIS = 'sur devis selon le besoin';

/* ── Validation du catalogue fourni par l'agence (fichier JSON hors du dépôt) ─────────────────────────────── */

const montant = z.number().finite().nonnegative().nullable();
const FourchettesSchema = z.object({
  initialMin: montant, initialMax: montant, mensuelMin: montant, mensuelMax: montant, note: z.string().max(300).nullable(),
});
const OffreSchema = z.object({
  code: z.string().min(1).max(80), palier: z.enum(PALIERS), niche: z.string().min(1).max(120), niveau: z.string().min(1).max(120),
  nom: z.string().min(1).max(200), version: z.string().min(1).max(40), validation: z.enum(['hypothese', 'validee']),
  source: z.string().max(300), fourchettes: FourchettesSchema,
});
/** Le fichier : `{ "offres": [ … ] }`, au moins une offre, des codes uniques. */
export const FichierCatalogueSchema = z.object({
  offres: z.array(OffreSchema).min(1).max(200).refine((l) => new Set(l.map((o) => o.code)).size === l.length, { message: 'codes d’offre en double' }),
});

/** Lit le texte d'un fichier de catalogue : les offres, ou la raison honnête du refus. */
export function lireCatalogue(texte: string): { ok: true; offres: Offre[] } | { ok: false; raison: string } {
  let brut: unknown;
  try {
    brut = JSON.parse(texte.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, raison: 'ce n’est pas du JSON valide' };
  }
  const r = FichierCatalogueSchema.safeParse(brut);
  if (!r.success) {
    const i = r.error.issues[0];
    return { ok: false, raison: `${i.path.join('.') || 'racine'} : ${i.message}` };
  }
  return { ok: true, offres: r.data.offres };
}

/* ── Le catalogue d'exemple : générique, montants fictifs, aucun nom de marque ─────────────────────────────── */

const EXEMPLE = 'Exemple fictif du dépôt';

function offre(
  code: string, palier: Palier, niche: string, niveau: string, nom: string,
  initial: [number, number] | null = null, mensuel: [number, number] | null = null, note: string | null = null,
): Offre {
  return {
    code: `${code}-v1`, palier, niche, niveau, nom, version: 'v1', validation: 'hypothese', source: EXEMPLE,
    fourchettes: {
      initialMin: initial?.[0] ?? null, initialMax: initial?.[1] ?? null,
      mensuelMin: mensuel?.[0] ?? null, mensuelMax: mensuel?.[1] ?? null, note,
    },
  };
}

const NIVEAUX = ['Entrée', 'Offre phare', 'Gestion commerciale', 'Complément', 'Sur mesure'] as const;

/** Quatre offres « outil » (toutes niches), puis cinq niveaux « sur mesure » pour chacune de deux niches d'exemple. */
export const CATALOGUE_EXEMPLE: readonly Offre[] = [
  offre('outil-essai', 'outil', 'Toutes niches', 'Essai', 'Offre d’entrée', null, null, 'Gratuit'),
  offre('outil-phare', 'outil', 'Toutes niches', 'Offre phare', 'Offre phare', null, [111, 111]),
  offre('outil-complete', 'outil', 'Toutes niches', 'Offre complète', 'Offre complète', null, [222, 222]),
  offre('outil-vitrine', 'outil', 'Toutes niches', 'Site vitrine', 'Site vitrine', [333, 333]),
  ...(['a', 'b'] as const).flatMap((k) => {
    const niche = `Niche ${k.toUpperCase()}`;
    const sm = (n: number) => `${k}-${n}`;
    return [
      offre(sm(1), 'sur_mesure', niche, NIVEAUX[0], `Audit d’entrée ${k.toUpperCase()}`, null, [0, 111]),
      offre(sm(2), 'sur_mesure', niche, NIVEAUX[1], `Offre phare ${k.toUpperCase()}`, [1111, 2222], [333, 444]),
      offre(sm(3), 'sur_mesure', niche, NIVEAUX[2], `Gestion commerciale ${k.toUpperCase()}`, [3333, 4444], [555, 666]),
      offre(sm(4), 'sur_mesure', niche, NIVEAUX[3], `Complément ${k.toUpperCase()}`, null, [111, 222]),
      offre(sm(5), 'sur_mesure', niche, NIVEAUX[4], `Sur mesure ${k.toUpperCase()}`, null, null, SUR_DEVIS),
    ];
  }),
];

/** L'offre sans aucune fourchette ni note de prix : ce que voit le rôle prospection-rdv. */
export function offrePublique(o: Offre): OffrePublique {
  const { fourchettes, ...reste } = o;
  return { ...reste, surDevis: fourchettes.note === SUR_DEVIS };
}

/** « 8 000 – 15 000 € » ; une valeur unique s'écrit seule ; null si absente. */
export function fourchetteTexte(min: number | null, max: number | null, suffixe = ''): string | null {
  if (min == null && max == null) return null;
  const f = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n);
  if (min != null && max != null && min !== max) return `${f(min)} – ${f(max)} €${suffixe}`;
  return `${f((min ?? max) as number)} €${suffixe}`;
}
