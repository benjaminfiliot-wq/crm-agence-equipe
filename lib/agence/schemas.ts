/**
 * Schémas zod des objets de l'agence. Même style que
 * lib/schemas.ts : un schéma par ligne de table, en camelCase ; les colonnes
 * snake_case sont mappées dans lib/db-ext/agence.ts. Chaque ligne de démo porte
 * `demo: true` et un nom suffixé « (DÉMO) ».
 */
import { z } from 'zod';
import {
  ACTIONS_JOURNAL, OBJETS_JOURNAL, ORIGINES_ETAPE, ORIGINES_TACHE, ETAPES_LIVRAISON, ETAPES_VENTE, PALIERS, RESULTATS_APPEL, STATUTS_CONNAISSANCE, STATUTS_PROSPECTION, STATUTS_RDV, TYPES_ACTIVITE,
} from './referentiel';

const id = z.string().min(1).max(80);
const texte = z.string().max(4000);
const iso = z.string().min(10).max(40);
const nIso = iso.nullable();

export const EtapeVenteSchema = z.enum(ETAPES_VENTE);
export const EtapeLivraisonSchema = z.enum(ETAPES_LIVRAISON);
export const StatutProspectionSchema = z.enum(STATUTS_PROSPECTION);
export const ResultatAppelSchema = z.enum(RESULTATS_APPEL);
export const StatutRdvSchema = z.enum(STATUTS_RDV);
export const PalierSchema = z.enum(PALIERS);
export const TypeActiviteSchema = z.enum(TYPES_ACTIVITE);
export const StatutConnaissanceSchema = z.enum(STATUTS_CONNAISSANCE);

/** Champs de prospection communs à l'entreprise et au contact. */
const prospection = {
  statutProspection: StatutProspectionSchema,
  proprietaire: z.string().max(80).nullable(),
  tentatives: z.number().int().nonnegative(),
  prochainRappel: nIso,
  sourceListe: z.string().max(200).nullable(),
};

export const EntrepriseSchema = z.object({
  id, nom: z.string().min(1).max(200), niche: z.string().max(120).nullable(), taille: z.string().max(60).nullable(),
  ville: z.string().max(120).nullable(), telephone: z.string().max(40).nullable(), site: z.string().max(300).nullable(),
  palier: PalierSchema.nullable(), notes: texte, ...prospection, demo: z.boolean(), creeLe: iso, majLe: iso,
});
export type Entreprise = z.infer<typeof EntrepriseSchema>;

export const ContactSchema = z.object({
  id, entrepriseId: z.string().max(80).nullable(), prenom: z.string().max(120), nom: z.string().min(1).max(120),
  fonction: z.string().max(120).nullable(), telephone: z.string().max(40).nullable(), email: z.string().max(200).nullable(),
  notes: texte, ...prospection, demo: z.boolean(), creeLe: iso, majLe: iso,
});
export type Contact = z.infer<typeof ContactSchema>;

export const OffreLigneSchema = z.object({
  code: id, palier: PalierSchema, niche: z.string(), niveau: z.string(), nom: z.string(), version: z.string(),
  validation: z.enum(['hypothese', 'validee']), source: z.string(),
  initialMin: z.number().nullable(), initialMax: z.number().nullable(), mensuelMin: z.number().nullable(), mensuelMax: z.number().nullable(),
  noteChiffrage: z.string().nullable(),
});
export type OffreLigne = z.infer<typeof OffreLigneSchema>;

export const OpportuniteSchema = z.object({
  id, titre: z.string().min(1).max(200), entrepriseId: z.string().nullable(), contactId: z.string().nullable(),
  offreCode: z.string().nullable(), etape: EtapeVenteSchema,
  /** Montant estimé interne : réservé à l'admin (retiré des réponses du rôle prospection-rdv). */
  montantEstime: z.number().nonnegative().nullable(),
  prochaineAction: z.string().max(300).nullable(), prochaineActionLe: nIso, reponseEnAttente: z.boolean(),
  /** Responsable du dossier (l'admin, ou la personne à qui il l'a attribué). */
  proprietaire: z.string().nullable(),
  /** Qui a créé l'opportunité. */
  auteur: z.string().max(80).nullable(),
  source: z.string().max(120).nullable(), demo: z.boolean(), creeLe: iso, majLe: iso,
});
export type Opportunite = z.infer<typeof OpportuniteSchema>;

export const ActiviteSchema = z.object({
  id, type: TypeActiviteSchema, contactId: z.string().nullable(), entrepriseId: z.string().nullable(), opportuniteId: z.string().nullable(),
  /** Qui a passé l'appel ou écrit la note. */
  auteur: z.string().max(80),
  /** Responsable du contact au moment de l'action. */
  responsable: z.string().max(80).nullable(), resultat: ResultatAppelSchema.nullable(), dureeMinutes: z.number().int().nonnegative().nullable(),
  notes: texte, rappelLe: nIso, le: iso, demo: z.boolean(),
});
export type Activite = z.infer<typeof ActiviteSchema>;

export const RdvSchema = z.object({
  id, contactId: z.string().nullable(), opportuniteId: z.string().nullable(), titre: z.string().max(200),
  debut: iso, statut: StatutRdvSchema,
  /** Qui a pris le RDV (auteur). */
  prisPar: z.string().max(80), prisLe: iso,
  /** Qui le tient : le responsable de l'opportunité (l'admin par défaut). */
  responsable: z.string().max(80).nullable(),
  source: z.enum(['manuel', 'calcom']), uidCalcom: z.string().max(200).nullable(), notes: texte, demo: z.boolean(),
});
export type Rdv = z.infer<typeof RdvSchema>;

export const ProjetSchema = z.object({
  id, nom: z.string().min(1).max(200), entrepriseId: z.string().nullable(), opportuniteId: z.string().nullable(), offreCode: z.string().nullable(),
  etape: EtapeLivraisonSchema, bloque: z.boolean(), motifBlocage: z.string().max(400).nullable(), debut: nIso, finPrevue: nIso,
  demo: z.boolean(), creeLe: iso, majLe: iso,
});
export type Projet = z.infer<typeof ProjetSchema>;

export const JalonSchema = z.object({ id, projetId: id, titre: z.string().min(1).max(200), echeance: nIso, fait: z.boolean(), demo: z.boolean() });
export type Jalon = z.infer<typeof JalonSchema>;

export const PaiementSchema = z.object({
  id, projetId: z.string().nullable(), entrepriseId: z.string().nullable(), libelle: z.string().max(200), montant: z.number(),
  duLe: nIso, payeLe: nIso, aVerifier: z.boolean(), demo: z.boolean(),
});
export type Paiement = z.infer<typeof PaiementSchema>;

export const AbonnementSchema = z.object({
  id, entrepriseId: z.string().nullable(), offreCode: z.string().nullable(), mensuel: z.number(), debut: nIso, fin: nIso,
  statut: z.enum(['actif', 'suspendu', 'termine']), demo: z.boolean(),
});
export type Abonnement = z.infer<typeof AbonnementSchema>;

export const CoutSchema = z.object({ id, projetId: z.string().nullable(), libelle: z.string().max(200), montant: z.number(), le: iso, demo: z.boolean() });
export type Cout = z.infer<typeof CoutSchema>;

export const IncidentSchema = z.object({
  id, projetId: z.string().nullable(), titre: z.string().max(200), gravite: z.enum(['basse', 'moyenne', 'haute']), details: texte,
  ouvertLe: iso, closLe: nIso, demo: z.boolean(),
});
export type Incident = z.infer<typeof IncidentSchema>;

export const PartenaireSchema = z.object({ id, nom: z.string().max(200), type: z.string().max(120), entrepriseId: z.string().nullable(), notes: texte, demo: z.boolean() });
export type Partenaire = z.infer<typeof PartenaireSchema>;

export const DiagnosticSchema = z.object({ id, opportuniteId: z.string().nullable(), conclusions: texte, le: iso, demo: z.boolean() });
export type Diagnostic = z.infer<typeof DiagnosticSchema>;

/** Une connaissance garde sa provenance, sa date, sa couverture, son statut et sa révision. */
export const ConnaissanceSchema = z.object({
  id, titre: z.string().max(200), contenu: texte, provenance: z.string().max(400), observeLe: nIso, statut: StatutConnaissanceSchema,
  couverture: z.string().max(200).nullable(), revision: z.number().int().positive(), demo: z.boolean(),
});
export type Connaissance = z.infer<typeof ConnaissanceSchema>;

export const JournalSchema = z.object({
  id, le: iso, acteur: z.string().min(1).max(80), action: z.enum(ACTIONS_JOURNAL), objetType: z.enum(OBJETS_JOURNAL),
  objetId: z.string().max(80).nullable(), resume: z.string().max(500), demo: z.boolean(),
});
export type Journal = z.infer<typeof JournalSchema>;

/** Une ligne du journal des étapes d'une opportunité : le funnel se calcule sur elles, jamais sur une projection. */
export const EtapeOppSchema = z.object({
  id, opportuniteId: id, de: EtapeVenteSchema.nullable(), vers: EtapeVenteSchema, par: z.string().min(1).max(80), le: iso,
  origine: z.enum(ORIGINES_ETAPE), demo: z.boolean(),
});
export type EtapeOpp = z.infer<typeof EtapeOppSchema>;

/** Une ligne du journal des étapes d'un projet de livraison (tableau par étape : qui l'a déplacé, quand). */
export const EtapeProjetSchema = z.object({
  id, projetId: id, de: EtapeLivraisonSchema.nullable(), vers: EtapeLivraisonSchema, par: z.string().min(1).max(80), le: iso,
  origine: z.enum(ORIGINES_ETAPE), demo: z.boolean(),
});
export type EtapeProjet = z.infer<typeof EtapeProjetSchema>;

/** Une tâche de suivi, confiée à un responsable. `sans_action_3j` : créée par l'automatisation, au plus une ouverte par opportunité. */
export const TacheSchema = z.object({
  id, titre: z.string().min(1).max(300), responsable: z.string().min(1).max(80), opportuniteId: z.string().max(80).nullable(),
  origine: z.enum(ORIGINES_TACHE), creeLe: iso, echeance: nIso, faiteLe: nIso, demo: z.boolean(),
});
export type Tache = z.infer<typeof TacheSchema>;

/** Une demande « Entreprise » reçue du site : son message, et ce qu'elle a créé. Elle est « à traiter » tant que son opportunité est en qualification. */
export const DemandeSchema = z.object({
  id, recueLe: iso, entrepriseId: id, contactId: id, opportuniteId: id, origine: z.string().max(80), message: z.string().max(2000), demo: z.boolean(),
});
export type Demande = z.infer<typeof DemandeSchema>;
