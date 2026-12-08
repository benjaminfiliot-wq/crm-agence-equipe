/**
 * Référentiel du CRM de l'agence : les étapes, statuts et résultats, avec leur
 * libellé français et la source qui les fonde. Pur et sûr côté client (aucun
 * import node), pour que les pages, les routes et les tests lisent la même liste.
 *
 */

export type Option<K extends string> = { id: K; label: string };

const opts = <K extends string>(pairs: readonly (readonly [K, string])[]): Option<K>[] => pairs.map(([id, label]) => ({ id, label }));

/** Pipeline de vente . Les trois dernières étapes sont terminales. */
export const ETAPES_VENTE = [
  'qualification', 'contact', 'echange', 'decouverte', 'cadrage', 'proposition', 'decision', 'gagne', 'perdu', 'pas_maintenant',
] as const;
export type EtapeVente = (typeof ETAPES_VENTE)[number];
export const ETAPES_VENTE_LABELS: Record<EtapeVente, string> = {
  qualification: 'Qualification', contact: 'Contact', echange: 'Échange', decouverte: 'Découverte', cadrage: 'Cadrage',
  proposition: 'Proposition', decision: 'Décision', gagne: 'Gagné', perdu: 'Perdu', pas_maintenant: 'Pas maintenant',
};
export const ETAPES_VENTE_OUVERTES: readonly EtapeVente[] = ETAPES_VENTE.filter((e) => !['gagne', 'perdu', 'pas_maintenant'].includes(e));

/** Pipeline de livraison . */
export const ETAPES_LIVRAISON = [
  'prerequis', 'plan', 'prototype', 'tests', 'recette', 'production', 'stabilisation', 'maintenance', 'transfert',
] as const;
export type EtapeLivraison = (typeof ETAPES_LIVRAISON)[number];
export const ETAPES_LIVRAISON_LABELS: Record<EtapeLivraison, string> = {
  prerequis: 'Prérequis', plan: 'Plan', prototype: 'Prototype', tests: 'Tests', recette: 'Recette', production: 'Production',
  stabilisation: 'Stabilisation', maintenance: 'Maintenance', transfert: 'Transfert',
};

/** Statut de prospection d'un contact ou d'une entreprise. */
export const STATUTS_PROSPECTION = ['a_appeler', 'appele', 'rappel', 'interesse', 'pas_interesse', 'ne_plus_appeler'] as const;
export type StatutProspection = (typeof STATUTS_PROSPECTION)[number];
export const STATUTS_PROSPECTION_LABELS: Record<StatutProspection, string> = {
  a_appeler: 'À appeler', appele: 'Appelé', rappel: 'Rappel prévu', interesse: 'Intéressé', pas_interesse: 'Pas intéressé',
  ne_plus_appeler: 'Ne plus appeler',
};

/** Résultat d'un appel, un clic par bouton sur la liste du jour. */
export const RESULTATS_APPEL = ['sans_reponse', 'messagerie', 'barrage', 'echange', 'rdv', 'pas_interesse', 'ne_plus_appeler'] as const;
export type ResultatAppel = (typeof RESULTATS_APPEL)[number];
export const RESULTATS_APPEL_LABELS: Record<ResultatAppel, string> = {
  sans_reponse: 'Pas de réponse', messagerie: 'Messagerie', barrage: 'Barrage', echange: 'Échange', rdv: 'RDV pris',
  pas_interesse: 'Pas intéressé', ne_plus_appeler: 'Ne plus appeler',
};

/** Statut d'un rendez-vous. */
export const STATUTS_RDV = ['prevu', 'honore', 'annule', 'absent'] as const;
export type StatutRdv = (typeof STATUTS_RDV)[number];
export const STATUTS_RDV_LABELS: Record<StatutRdv, string> = { prevu: 'Prévu', honore: 'Honoré', annule: 'Annulé', absent: 'Absent' };

/** Statut d'une connaissance : déclaration, hypothèse ou décision . */
export const STATUTS_CONNAISSANCE = ['declaration', 'hypothese', 'decision'] as const;
export type StatutConnaissance = (typeof STATUTS_CONNAISSANCE)[number];
export const STATUTS_CONNAISSANCE_LABELS: Record<StatutConnaissance, string> = {
  declaration: 'Déclaration', hypothese: 'Hypothèse', decision: 'Décision',
};

export const PALIERS = ['outil', 'sur_mesure'] as const;
export type Palier = (typeof PALIERS)[number];
export const PALIERS_LABELS: Record<Palier, string> = { outil: 'Outil', sur_mesure: 'Sur mesure' };

export const TYPES_ACTIVITE = ['appel', 'email', 'note', 'rdv'] as const;
export type TypeActivite = (typeof TYPES_ACTIVITE)[number];
export const TYPES_ACTIVITE_LABELS: Record<TypeActivite, string> = { appel: 'Appel', email: 'E-mail', note: 'Note', rdv: 'Rendez-vous' };


/** Journal d'activité de l'équipe : ce qui a été fait. Chaque écriture du CRM laisse une ligne : qui, quoi, quand. */
export const ACTIONS_JOURNAL = [
  'appel', 'note', 'contact_cree', 'contact_maj', 'entreprise_cree', 'entreprise_maj', 'opportunite_cree', 'opportunite_etape',
  'opportunite_maj', 'rdv_cree', 'rdv_maj', 'attribution', 'calcom', 'mot_de_passe',
  'demande', 'tache_cree', 'tache_faite', 'brief', 'projet_cree', 'projet_etape', 'projet_maj', 'jalon',
] as const;
export type ActionJournal = (typeof ACTIONS_JOURNAL)[number];
export const ACTIONS_JOURNAL_LABELS: Record<ActionJournal, string> = {
  appel: 'Appel', note: 'Note', contact_cree: 'Contact créé', contact_maj: 'Contact modifié', entreprise_cree: 'Entreprise créée',
  entreprise_maj: 'Entreprise modifiée', opportunite_cree: 'Opportunité créée', opportunite_etape: 'Étape d’opportunité',
  opportunite_maj: 'Opportunité modifiée', rdv_cree: 'RDV pris', rdv_maj: 'RDV modifié', attribution: 'Attribution',
  calcom: 'Import Cal.com', mot_de_passe: 'Mot de passe changé',
  demande: 'Demande reçue du site', tache_cree: 'Tâche créée', tache_faite: 'Tâche faite', brief: 'Brief du matin',
  projet_cree: 'Projet créé', projet_etape: 'Étape de projet', projet_maj: 'Projet modifié', jalon: 'Jalon',
};
/** Les actions ajoutées par la phase A2 (automatisations, suivi, livraison) : les tests les vérifient une à une. */
export const ACTIONS_A2: readonly ActionJournal[] = ['demande', 'tache_cree', 'tache_faite', 'brief', 'projet_cree', 'projet_etape', 'projet_maj', 'jalon'];
export const OBJETS_JOURNAL = ['contact', 'entreprise', 'opportunite', 'rdv', 'activite', 'compte', 'demande', 'tache', 'projet', 'jalon', 'systeme'] as const;
export type ObjetJournal = (typeof OBJETS_JOURNAL)[number];

/** Origine d'une ligne du journal des étapes : saisie réelle, ou étape actuelle reprise sans historique antérieur. */
export const ORIGINES_ETAPE = ['reel', 'reprise'] as const;

/** Origine d'une tâche : saisie à la main, ou créée par l'automatisation « 3 jours sans action ». */
export const ORIGINES_TACHE = ['manuelle', 'sans_action_3j'] as const;
export type OrigineTache = (typeof ORIGINES_TACHE)[number];
export const ORIGINES_TACHE_LABELS: Record<OrigineTache, string> = { manuelle: 'Saisie à la main', sans_action_3j: 'Automatique : 3 jours sans action' };

export const optionsVente = () => opts(ETAPES_VENTE.map((k) => [k, ETAPES_VENTE_LABELS[k]] as const));
export const optionsLivraison = () => opts(ETAPES_LIVRAISON.map((k) => [k, ETAPES_LIVRAISON_LABELS[k]] as const));
export const optionsProspection = () => opts(STATUTS_PROSPECTION.map((k) => [k, STATUTS_PROSPECTION_LABELS[k]] as const));
export const optionsResultat = () => opts(RESULTATS_APPEL.map((k) => [k, RESULTATS_APPEL_LABELS[k]] as const));
export const optionsRdv = () => opts(STATUTS_RDV.map((k) => [k, STATUTS_RDV_LABELS[k]] as const));

/** Montants en euros, à la française, sans décimales inutiles. */
export function euros(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)} €`;
}

/** Date courte française (« 7 déc. 2026 ») ; « — » si absente. */
export function dateCourte(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Paris' });
}

/** Date et heure courtes (« 7 déc., 14:30 »). */
export function dateHeure(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
}
