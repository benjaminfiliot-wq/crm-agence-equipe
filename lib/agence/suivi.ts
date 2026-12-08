/**
 * Vues de suivi, règle des « 3 jours sans action » et brief du matin (M5 §2 et §3).
 * Pur : aucune lecture de base, les appelants passent des lignes DÉJÀ bornées au périmètre de la personne
 * (lib/agence/perimetre.ts). Aucun modèle de langage : que des règles lisibles.
 */
import { enOpposition, finDeJournee } from './prospection';
import { ETAPES_VENTE_OUVERTES } from './referentiel';
import type { Activite, Contact, Demande, Entreprise, EtapeOpp, Incident, Opportunite, Paiement, Projet, Rdv, Tache } from './schemas';
import type { Permission } from './droits';

const JOUR = 86_400_000;
/** Délai de l'automatisation « sans action » : 3 jours. */
export const JOURS_SANS_ACTION = 3;

export const estOuverte = (o: Pick<Opportunite, 'etape'>) => ETAPES_VENTE_OUVERTES.includes(o.etape);
export const sansProchaineAction = (o: Pick<Opportunite, 'etape' | 'prochaineAction'>) => estOuverte(o) && !o.prochaineAction?.trim();

/* ── Les six vues de suivi ────────────────────────────────────────────────── */

export const VUES_SUIVI = [
  { id: 'sans-action', label: 'Sans prochaine action', permission: 'crm' },
  { id: 'reponses', label: 'Réponses non traitées', permission: 'crm' },
  { id: 'devis', label: 'Devis en attente', permission: 'crm' },
  { id: 'paiements', label: 'Paiements à vérifier', permission: 'finances' },
  { id: 'projets-bloques', label: 'Projets bloqués', permission: 'projets' },
  { id: 'incidents', label: 'Incidents ouverts', permission: 'projets' },
] as const satisfies readonly { id: string; label: string; permission: Permission }[];
export type VueSuivi = (typeof VUES_SUIVI)[number]['id'];
export const estVueSuivi = (v: unknown): v is VueSuivi => VUES_SUIVI.some((x) => x.id === v);

export type DonneesSuivi = {
  opportunites: readonly Opportunite[];
  projets: readonly Projet[];
  incidents: readonly Incident[];
  paiements: readonly Paiement[];
};

/** Un incident est « ouvert » tant qu'il n'a pas de date de clôture. */
export const incidentOuvert = (i: Pick<Incident, 'closLe'>) => !i.closLe;

/** Chaque vue est une fonction pure des lignes déjà bornées au périmètre. */
export const FILTRES_SUIVI: { [V in VueSuivi]: (d: DonneesSuivi) => unknown[] } = {
  'sans-action': (d) => d.opportunites.filter(sansProchaineAction),
  reponses: (d) => d.opportunites.filter((o) => estOuverte(o) && o.reponseEnAttente),
  // « Devis en attente » : une proposition envoyée, pas encore tranchée (étape « Proposition », ouverte).
  devis: (d) => d.opportunites.filter((o) => o.etape === 'proposition'),
  paiements: (d) => d.paiements.filter((p) => p.aVerifier),
  'projets-bloques': (d) => d.projets.filter((p) => p.bloque),
  incidents: (d) => d.incidents.filter(incidentOuvert),
};

export function compterVues(d: DonneesSuivi, vues: readonly VueSuivi[] = VUES_SUIVI.map((v) => v.id)): Record<string, number> {
  return Object.fromEntries(vues.map((v) => [v, FILTRES_SUIVI[v](d).length]));
}

/* ── 3 jours sans action ──────────────────────────────────────────────────── */

export type ContexteInactivite = {
  activites: readonly Pick<Activite, 'opportuniteId' | 'contactId' | 'le'>[];
  etapes: readonly Pick<EtapeOpp, 'opportuniteId' | 'le'>[];
  taches: readonly Pick<Tache, 'opportuniteId' | 'faiteLe' | 'creeLe' | 'origine'>[];
};

/**
 * La dernière fois qu'il s'est passé quelque chose sur l'opportunité : sa dernière modification, un changement d'étape,
 * un appel ou une note sur elle ou sur son contact, une tâche qui vient d'être faite. Une tâche seulement CRÉÉE ne compte pas
 * (sinon l'automatisation s'auto-entretiendrait).
 */
export function derniereActivite(o: Opportunite, c: ContexteInactivite): number {
  const dates = [Date.parse(o.majLe), Date.parse(o.creeLe)];
  for (const e of c.etapes) if (e.opportuniteId === o.id) dates.push(Date.parse(e.le));
  for (const a of c.activites) if (a.opportuniteId === o.id || (o.contactId && a.contactId === o.contactId)) dates.push(Date.parse(a.le));
  for (const t of c.taches) if (t.opportuniteId === o.id && t.faiteLe) dates.push(Date.parse(t.faiteLe));
  return Math.max(...dates.filter((d) => !Number.isNaN(d)));
}

/**
 * Les opportunités ouvertes SANS prochaine action depuis au moins 3 jours, qui n'ont pas déjà une tâche automatique ouverte.
 * Rend la liste dans l'ordre d'ancienneté (la plus ancienne d'abord).
 */
export function aRelancer(opportunites: readonly Opportunite[], c: ContexteInactivite, now: Date): Opportunite[] {
  const avecTacheOuverte = new Set(c.taches.filter((t) => t.origine === 'sans_action_3j' && !t.faiteLe && t.opportuniteId).map((t) => t.opportuniteId));
  return opportunites
    .filter((o) => sansProchaineAction(o) && !avecTacheOuverte.has(o.id) && now.getTime() - derniereActivite(o, c) >= JOURS_SANS_ACTION * JOUR)
    .sort((a, b) => derniereActivite(a, c) - derniereActivite(b, c));
}

/* ── Brief du matin ───────────────────────────────────────────────────────── */

export type LigneDemande = { demande: Demande; opportunite: Opportunite; entreprise: Entreprise | null };

/** Une demande du site est « à traiter » tant que son opportunité est ouverte et encore en qualification. */
export function demandesATraiter(demandes: readonly Demande[], opportunites: readonly Opportunite[], entreprises: readonly Entreprise[]): LigneDemande[] {
  const opps = new Map(opportunites.map((o) => [o.id, o]));
  const ents = new Map(entreprises.map((e) => [e.id, e]));
  const lignes: LigneDemande[] = [];
  for (const d of demandes) {
    const o = opps.get(d.opportuniteId);
    if (o && o.etape === 'qualification') lignes.push({ demande: d, opportunite: o, entreprise: ents.get(d.entrepriseId) ?? null });
  }
  return lignes.sort((a, b) => Date.parse(b.demande.recueLe) - Date.parse(a.demande.recueLe));
}

export type Brief = {
  le: string;
  rappelsEnRetard: Contact[];
  rdvDuJour: Rdv[];
  sansProchaineAction: Opportunite[];
  demandes: LigneDemande[];
  taches: Tache[];
  tachesEnRetard: number;
  total: number;
};

/** Le brief d'une personne : tout ce qui demande une action ce matin, dans son périmètre (les lignes passées sont déjà bornées). */
export function composerBrief(
  d: { contacts: readonly Contact[]; entreprises: readonly Entreprise[]; rdv: readonly Rdv[]; opportunites: readonly Opportunite[]; demandes: readonly Demande[]; taches: readonly Tache[] },
  now: Date,
): Brief {
  const debut = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const fin = finDeJournee(now).getTime();
  const parId = new Map(d.entreprises.map((e) => [e.id, e]));
  const rappelsEnRetard = d.contacts
    .filter((c) => c.statutProspection === 'rappel' && !!c.prochainRappel && Date.parse(c.prochainRappel) < now.getTime() && !enOpposition(c, parId))
    .sort((a, b) => Date.parse(a.prochainRappel!) - Date.parse(b.prochainRappel!));
  const rdvDuJour = d.rdv.filter((r) => r.statut === 'prevu' && Date.parse(r.debut) >= debut && Date.parse(r.debut) <= fin).sort((a, b) => Date.parse(a.debut) - Date.parse(b.debut));
  const sans = d.opportunites.filter(sansProchaineAction);
  const demandes = demandesATraiter(d.demandes, d.opportunites, d.entreprises);
  const taches = d.taches.filter((t) => !t.faiteLe).sort((a, b) => Date.parse(a.creeLe) - Date.parse(b.creeLe));
  const tachesEnRetard = taches.filter((t) => t.echeance && Date.parse(t.echeance) < now.getTime()).length;
  return {
    le: now.toISOString(), rappelsEnRetard, rdvDuJour, sansProchaineAction: sans, demandes, taches, tachesEnRetard,
    total: rappelsEnRetard.length + rdvDuJour.length + sans.length + demandes.length + taches.length,
  };
}

/** Une phrase de résumé, pour le journal et l'en-tête : que des comptes, aucun texte généré. */
export function resumeBrief(b: Brief): string {
  const p = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;
  return [
    p(b.rappelsEnRetard.length, 'rappel en retard', 'rappels en retard'), p(b.rdvDuJour.length, 'RDV aujourd’hui', 'RDV aujourd’hui'),
    p(b.sansProchaineAction.length, 'opportunité sans prochaine action', 'opportunités sans prochaine action'),
    p(b.demandes.length, 'demande à traiter', 'demandes à traiter'), p(b.taches.length, 'tâche ouverte', 'tâches ouvertes'),
  ].join(' · ');
}
