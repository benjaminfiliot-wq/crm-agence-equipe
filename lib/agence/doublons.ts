/**
 * « Pas de doublon d'appel » (M3 §1) : avant de créer une entreprise ou un contact, on cherche s'il
 * existe déjà, et on dit à qui il est attribué. Pur : les routes lui passent les lignes.
 */
import type { Activite, Contact, Entreprise } from './schemas';

const FORMES_JURIDIQUES = new Set(['sarl', 'sas', 'sasu', 'eurl', 'sa', 'scop', 'ets', 'etablissements', 'ste', 'societe']);

/** Nom comparable : sans accents, sans « (DÉMO) », sans ponctuation ni forme juridique. */
export function normaliser(nom: string | null | undefined): string {
  return (nom ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(demo\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((m) => m && !FORMES_JURIDIQUES.has(m))
    .join(' ');
}

/** Chiffres seuls d'un numéro, sans l'indicatif français (« +33 1 99… » = « 01 99… »). */
export function chiffres(tel: string | null | undefined): string {
  const c = (tel ?? '').replace(/\D/g, '').replace(/^(?:0033|33)/, '0');
  return c.length >= 9 ? c : '';
}

/** Une entreprise de même nom (et de même ville quand les deux la donnent), ou de même téléphone. */
export function trouverEntreprise(
  entreprises: readonly Entreprise[],
  candidat: { nom: string; ville?: string | null; telephone?: string | null },
): Entreprise | null {
  const nom = normaliser(candidat.nom);
  const ville = normaliser(candidat.ville);
  const tel = chiffres(candidat.telephone);
  return (
    entreprises.find((e) => {
      if (tel && chiffres(e.telephone) === tel) return true;
      if (!nom || normaliser(e.nom) !== nom) return false;
      const v = normaliser(e.ville);
      return !ville || !v || v === ville;
    }) ?? null
  );
}

/** Un contact de même e-mail ou téléphone, ou de même nom dans la même entreprise. */
export function trouverContact(
  contacts: readonly Contact[],
  candidat: { entrepriseId?: string | null; prenom?: string; nom: string; email?: string | null; telephone?: string | null },
): Contact | null {
  const email = candidat.email?.trim().toLowerCase();
  const tel = chiffres(candidat.telephone);
  const identite = normaliser(`${candidat.prenom ?? ''} ${candidat.nom}`);
  return (
    contacts.find((c) => {
      if (email && c.email?.trim().toLowerCase() === email) return true;
      if (tel && chiffres(c.telephone) === tel) return true;
      return !!candidat.entrepriseId && c.entrepriseId === candidat.entrepriseId && normaliser(`${c.prenom} ${c.nom}`) === identite;
    }) ?? null
  );
}

export type DernierAppel = { entrepriseId: string; total: number; dernierLe: string; dernierPar: string; parPersonne: Record<string, number> };

/** Qui a déjà appelé chaque entreprise : le nombre d'appels par personne et le dernier. */
export function appelsParEntreprise(activites: readonly Activite[]): Map<string, DernierAppel> {
  const out = new Map<string, DernierAppel>();
  for (const a of activites) {
    if (a.type !== 'appel' || !a.entrepriseId) continue;
    const cur = out.get(a.entrepriseId) ?? { entrepriseId: a.entrepriseId, total: 0, dernierLe: '', dernierPar: '', parPersonne: {} };
    cur.total += 1;
    cur.parPersonne[a.auteur] = (cur.parPersonne[a.auteur] ?? 0) + 1;
    if (a.le > cur.dernierLe) {
      cur.dernierLe = a.le;
      cur.dernierPar = a.auteur;
    }
    out.set(a.entrepriseId, cur);
  }
  return out;
}
