/**
 * Dépôt SQLite des objets de l'agence, dans le style de lib/db-ext/* :
 * un DDL additif (CREATE … IF NOT EXISTS), une migration idempotente appelée
 * par openDb (lib/db.ts), des lignes validées par zod (lib/agence/schemas.ts).
 *
 * Toutes les tables sont préfixées `agence_`. Le catalogue d'offres est une
 * donnée structurelle (comme les départements de lib/seed.ts) : migrateAgence
 * le réécrit depuis lib/agence/catalogue.ts à chaque ouverture. Le reste
 * démarre vide en mode réel ; la démo le remplit dans demo-data/ seulement
 * (lib/demo/agence.ts).
 */
import type Database from 'better-sqlite3';
import type { ZodTypeAny, z } from 'zod';
import { catalogueActif } from '@/lib/agence/catalogue-source';
import {
  AbonnementSchema, ActiviteSchema, ConnaissanceSchema, ContactSchema, CoutSchema, DiagnosticSchema, EntrepriseSchema, IncidentSchema,
  DemandeSchema, EtapeOppSchema, EtapeProjetSchema, JalonSchema, JournalSchema, OffreLigneSchema, OpportuniteSchema, PaiementSchema, PartenaireSchema, ProjetSchema, RdvSchema, TacheSchema,
} from '@/lib/agence/schemas';

type Db = InstanceType<typeof Database>;

const PROSPECTION_COLS = `
  statut_prospection TEXT NOT NULL DEFAULT 'a_appeler',
  proprietaire TEXT,
  tentatives INTEGER NOT NULL DEFAULT 0,
  prochain_rappel TEXT,
  source_liste TEXT`;

export const AGENCE_DDL = `
CREATE TABLE IF NOT EXISTS agence_entreprises (
  id TEXT PRIMARY KEY, nom TEXT NOT NULL, niche TEXT, taille TEXT, ville TEXT, telephone TEXT, site TEXT, palier TEXT,
  notes TEXT NOT NULL DEFAULT '', ${PROSPECTION_COLS},
  demo INTEGER NOT NULL DEFAULT 0, cree_le TEXT NOT NULL, maj_le TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS agence_contacts (
  id TEXT PRIMARY KEY, entreprise_id TEXT, prenom TEXT NOT NULL DEFAULT '', nom TEXT NOT NULL, fonction TEXT, telephone TEXT, email TEXT,
  notes TEXT NOT NULL DEFAULT '', ${PROSPECTION_COLS},
  demo INTEGER NOT NULL DEFAULT 0, cree_le TEXT NOT NULL, maj_le TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS agence_contacts_par_entreprise ON agence_contacts (entreprise_id);
CREATE INDEX IF NOT EXISTS agence_contacts_par_proprietaire ON agence_contacts (proprietaire, statut_prospection);
CREATE TABLE IF NOT EXISTS agence_offres (
  code TEXT PRIMARY KEY, palier TEXT NOT NULL, niche TEXT NOT NULL, niveau TEXT NOT NULL, nom TEXT NOT NULL, version TEXT NOT NULL,
  validation TEXT NOT NULL, source TEXT NOT NULL,
  initial_min REAL, initial_max REAL, mensuel_min REAL, mensuel_max REAL, note_chiffrage TEXT
);
CREATE TABLE IF NOT EXISTS agence_opportunites (
  id TEXT PRIMARY KEY, titre TEXT NOT NULL, entreprise_id TEXT, contact_id TEXT, offre_code TEXT, etape TEXT NOT NULL,
  montant_estime REAL, prochaine_action TEXT, prochaine_action_le TEXT, reponse_en_attente INTEGER NOT NULL DEFAULT 0,
  proprietaire TEXT, source TEXT, demo INTEGER NOT NULL DEFAULT 0, cree_le TEXT NOT NULL, maj_le TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS agence_activites (
  id TEXT PRIMARY KEY, type TEXT NOT NULL, contact_id TEXT, entreprise_id TEXT, opportunite_id TEXT, auteur TEXT NOT NULL,
  resultat TEXT, duree_minutes INTEGER, notes TEXT NOT NULL DEFAULT '', rappel_le TEXT, le TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS agence_activites_par_contact ON agence_activites (contact_id, le);
CREATE TABLE IF NOT EXISTS agence_rdv (
  id TEXT PRIMARY KEY, contact_id TEXT, opportunite_id TEXT, titre TEXT NOT NULL DEFAULT '', debut TEXT NOT NULL, statut TEXT NOT NULL,
  pris_par TEXT NOT NULL, pris_le TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'manuel', uid_calcom TEXT UNIQUE,
  notes TEXT NOT NULL DEFAULT '', demo INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agence_projets (
  id TEXT PRIMARY KEY, nom TEXT NOT NULL, entreprise_id TEXT, opportunite_id TEXT, offre_code TEXT, etape TEXT NOT NULL,
  bloque INTEGER NOT NULL DEFAULT 0, motif_blocage TEXT, debut TEXT, fin_prevue TEXT,
  demo INTEGER NOT NULL DEFAULT 0, cree_le TEXT NOT NULL, maj_le TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS agence_jalons (
  id TEXT PRIMARY KEY, projet_id TEXT NOT NULL, titre TEXT NOT NULL, echeance TEXT, fait INTEGER NOT NULL DEFAULT 0, demo INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agence_paiements (
  id TEXT PRIMARY KEY, projet_id TEXT, entreprise_id TEXT, libelle TEXT NOT NULL, montant REAL NOT NULL, du_le TEXT, paye_le TEXT,
  a_verifier INTEGER NOT NULL DEFAULT 0, demo INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agence_abonnements (
  id TEXT PRIMARY KEY, entreprise_id TEXT, offre_code TEXT, mensuel REAL NOT NULL, debut TEXT, fin TEXT, statut TEXT NOT NULL,
  demo INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agence_couts (
  id TEXT PRIMARY KEY, projet_id TEXT, libelle TEXT NOT NULL, montant REAL NOT NULL, le TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agence_incidents (
  id TEXT PRIMARY KEY, projet_id TEXT, titre TEXT NOT NULL, gravite TEXT NOT NULL, details TEXT NOT NULL DEFAULT '',
  ouvert_le TEXT NOT NULL, clos_le TEXT, demo INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agence_partenaires (
  id TEXT PRIMARY KEY, nom TEXT NOT NULL, type TEXT NOT NULL, entreprise_id TEXT, notes TEXT NOT NULL DEFAULT '', demo INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agence_diagnostics (
  id TEXT PRIMARY KEY, opportunite_id TEXT, conclusions TEXT NOT NULL DEFAULT '', le TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agence_journal (
  id TEXT PRIMARY KEY, le TEXT NOT NULL, acteur TEXT NOT NULL, action TEXT NOT NULL, objet_type TEXT NOT NULL, objet_id TEXT,
  resume TEXT NOT NULL DEFAULT '', demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS agence_journal_par_acteur ON agence_journal (acteur, le);
CREATE INDEX IF NOT EXISTS agence_journal_par_date ON agence_journal (le);
CREATE TABLE IF NOT EXISTS agence_etapes (
  id TEXT PRIMARY KEY, opportunite_id TEXT NOT NULL, de TEXT, vers TEXT NOT NULL, par TEXT NOT NULL, le TEXT NOT NULL,
  origine TEXT NOT NULL DEFAULT 'reel', demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS agence_etapes_par_opportunite ON agence_etapes (opportunite_id, le);
CREATE TABLE IF NOT EXISTS agence_etapes_projet (
  id TEXT PRIMARY KEY, projet_id TEXT NOT NULL, de TEXT, vers TEXT NOT NULL, par TEXT NOT NULL, le TEXT NOT NULL,
  origine TEXT NOT NULL DEFAULT 'reel', demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS agence_etapes_projet_par_projet ON agence_etapes_projet (projet_id, le);
CREATE TABLE IF NOT EXISTS agence_taches (
  id TEXT PRIMARY KEY, titre TEXT NOT NULL, responsable TEXT NOT NULL, opportunite_id TEXT, origine TEXT NOT NULL DEFAULT 'manuelle',
  cree_le TEXT NOT NULL, echeance TEXT, faite_le TEXT, demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS agence_taches_par_responsable ON agence_taches (responsable, faite_le);
CREATE TABLE IF NOT EXISTS agence_demandes (
  id TEXT PRIMARY KEY, recue_le TEXT NOT NULL, entreprise_id TEXT NOT NULL, contact_id TEXT NOT NULL, opportunite_id TEXT NOT NULL,
  origine TEXT NOT NULL DEFAULT 'site', message TEXT NOT NULL DEFAULT '', demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS agence_demandes_par_date ON agence_demandes (recue_le);
CREATE TABLE IF NOT EXISTS agence_connaissances (
  id TEXT PRIMARY KEY, titre TEXT NOT NULL, contenu TEXT NOT NULL DEFAULT '', provenance TEXT NOT NULL, observe_le TEXT,
  statut TEXT NOT NULL, couverture TEXT, revision INTEGER NOT NULL DEFAULT 1, demo INTEGER NOT NULL DEFAULT 0
);
`;

/** Toutes les tables créées par AGENCE_DDL (les tests vérifient qu'elles existent et démarrent vides, sauf le catalogue). */
export const AGENCE_TABLES = [
  'agence_entreprises', 'agence_contacts', 'agence_offres', 'agence_opportunites', 'agence_activites', 'agence_rdv', 'agence_projets',
  'agence_jalons', 'agence_paiements', 'agence_abonnements', 'agence_couts', 'agence_incidents', 'agence_partenaires',
  'agence_diagnostics', 'agence_connaissances', 'agence_journal', 'agence_etapes', 'agence_etapes_projet', 'agence_taches', 'agence_demandes',
] as const;

/** Colonnes ajoutées après la première version (variante d'équipe) : auteur et responsable de chaque appel, RDV, opportunité et note. */
const COLONNES_M3: readonly [table: string, colonne: string, definition: string][] = [
  ['agence_activites', 'responsable', 'TEXT'],
  ['agence_rdv', 'responsable', 'TEXT'],
  ['agence_opportunites', 'auteur', 'TEXT'],
];

function ajouterColonnes(db: Db): void {
  for (const [table, colonne, definition] of COLONNES_M3) {
    const existe = (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === colonne);
    if (!existe) db.exec(`ALTER TABLE ${table} ADD COLUMN ${colonne} ${definition}`);
  }
}

/**
 * Reprise des lignes écrites avant la variante d'équipe : l'auteur de l'opportunité est son responsable, celui d'un appel ou d'une note
 * est le responsable du contact, celui d'un RDV le responsable de l'opportunité (à défaut, la personne qui l'a pris).
 * Les opportunités sans historique reçoivent UNE ligne « reprise » : leur étape actuelle, à la date de leur dernière
 * modification. Rien n'est reconstitué pour le passé : le funnel le dit.
 */
function reprendreAvantM3(db: Db): void {
  db.exec(`
    UPDATE agence_opportunites SET auteur = proprietaire WHERE auteur IS NULL AND proprietaire IS NOT NULL;
    UPDATE agence_activites SET responsable = COALESCE((SELECT c.proprietaire FROM agence_contacts c WHERE c.id = agence_activites.contact_id), auteur) WHERE responsable IS NULL;
    UPDATE agence_rdv SET responsable = COALESCE((SELECT o.proprietaire FROM agence_opportunites o WHERE o.id = agence_rdv.opportunite_id), pris_par) WHERE responsable IS NULL;
    INSERT INTO agence_etapes (id, opportunite_id, de, vers, par, le, origine, demo)
      SELECT 'etp-reprise-' || o.id, o.id, NULL, o.etape, COALESCE(o.proprietaire, 'inconnu'), o.maj_le, 'reprise', o.demo
      FROM agence_opportunites o WHERE NOT EXISTS (SELECT 1 FROM agence_etapes e WHERE e.opportunite_id = o.id);
    INSERT INTO agence_etapes_projet (id, projet_id, de, vers, par, le, origine, demo)
      SELECT 'etp-reprise-' || p.id, p.id, NULL, p.etape, 'inconnu', p.maj_le, 'reprise', p.demo
      FROM agence_projets p WHERE NOT EXISTS (SELECT 1 FROM agence_etapes_projet e WHERE e.projet_id = p.id);
  `);
}

/**
 * Les paliers ont changé de nom (identifiants génériques `outil` et `sur_mesure`) : les bases créées avant gardent l'ancien palier
 * `entreprise` (devenu `sur_mesure`) et un autre identifiant pour l'outil (devenu `outil`). On les réécrit, sans rien deviner d'autre.
 */
function renommerPaliers(db: Db): void {
  for (const table of ['agence_entreprises', 'agence_offres']) {
    db.exec(`
      UPDATE ${table} SET palier = 'sur_mesure' WHERE palier = 'entreprise';
      UPDATE ${table} SET palier = 'outil' WHERE palier IS NOT NULL AND palier NOT IN ('outil', 'sur_mesure');
    `);
  }
}

/** Crée les tables et réécrit le catalogue (idempotent). Le catalogue est celui de `CRM_CATALOGUE`, sinon l'exemple. */
export function migrateAgence(db: Db): void {
  db.exec(AGENCE_DDL);
  ajouterColonnes(db);
  reprendreAvantM3(db);
  renommerPaliers(db);
  const up = db.prepare(
    `INSERT INTO agence_offres (code, palier, niche, niveau, nom, version, validation, source, initial_min, initial_max, mensuel_min, mensuel_max, note_chiffrage)
     VALUES (@code, @palier, @niche, @niveau, @nom, @version, @validation, @source, @initialMin, @initialMax, @mensuelMin, @mensuelMax, @note)
     ON CONFLICT(code) DO UPDATE SET palier = excluded.palier, niche = excluded.niche, niveau = excluded.niveau, nom = excluded.nom,
       version = excluded.version, validation = excluded.validation, source = excluded.source, initial_min = excluded.initial_min,
       initial_max = excluded.initial_max, mensuel_min = excluded.mensuel_min, mensuel_max = excluded.mensuel_max, note_chiffrage = excluded.note_chiffrage`,
  );
  db.transaction(() => {
    const catalogue = catalogueActif().offres;
    for (const o of catalogue) {
      const { fourchettes: f, ...ligne } = o;
      up.run({ ...ligne, initialMin: f.initialMin, initialMax: f.initialMax, mensuelMin: f.mensuelMin, mensuelMax: f.mensuelMax, note: f.note });
    }
    // Une offre qui n'est plus au catalogue disparaît, sauf si une opportunité, un projet ou un abonnement la cite encore.
    const del = db.prepare(
      `DELETE FROM agence_offres WHERE code = ?
         AND NOT EXISTS (SELECT 1 FROM agence_opportunites WHERE offre_code = agence_offres.code)
         AND NOT EXISTS (SELECT 1 FROM agence_projets WHERE offre_code = agence_offres.code)
         AND NOT EXISTS (SELECT 1 FROM agence_abonnements WHERE offre_code = agence_offres.code)`,
    );
    const gardes = new Set(catalogue.map((o) => o.code));
    for (const { code } of db.prepare('SELECT code FROM agence_offres').all() as { code: string }[]) if (!gardes.has(code)) del.run(code);
  })();
}

/* ── Mappage générique camelCase ⇄ snake_case ─────────────────────────────── */

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

function table<S extends ZodTypeAny>(db: Db, name: string, schema: S, opts: { key?: string; bools: string[]; order: string }) {
  type Row = z.infer<S>;
  const key = opts.key ?? 'id';
  const bools = new Set(opts.bools);
  const fromRow = (r: Record<string, unknown>): Row => {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) {
      const camel = k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
      o[camel] = bools.has(camel) ? v === 1 : v;
    }
    return schema.parse(o);
  };
  const toParams = (row: Row): Record<string, unknown> => {
    const p: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row as Record<string, unknown>)) p[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v;
    return p;
  };
  return {
    all(where = '', ...args: unknown[]): Row[] {
      return (db.prepare(`SELECT * FROM ${name} ${where} ORDER BY ${opts.order}`).all(...args) as Record<string, unknown>[]).map(fromRow);
    },
    get(id: string): Row | null {
      const r = db.prepare(`SELECT * FROM ${name} WHERE ${snake(key)} = ?`).get(id) as Record<string, unknown> | undefined;
      return r ? fromRow(r) : null;
    },
    /** Insère ou remplace une ligne entière (validée). */
    upsert(input: Row): Row {
      const row = schema.parse(input) as Row;
      const params = toParams(row);
      const cols = Object.keys(params);
      db.prepare(
        `INSERT OR REPLACE INTO ${name} (${cols.map(snake).join(', ')}) VALUES (${cols.map((c) => `@${c}`).join(', ')})`,
      ).run(params);
      return row;
    },
    /** Met à jour quelques champs ; null si la ligne n'existe pas. */
    update(id: string, patch: Partial<Row>): Row | null {
      const current = this.get(id);
      if (!current) return null;
      return this.upsert({ ...(current as object), ...(patch as object) } as Row);
    },
    remove(id: string): boolean {
      return db.prepare(`DELETE FROM ${name} WHERE ${snake(key)} = ?`).run(id).changes > 0;
    },
    count(): number {
      return (db.prepare(`SELECT COUNT(*) AS n FROM ${name}`).get() as { n: number }).n;
    },
  };
}

export function agenceRepo(db: Db) {
  return {
    entreprises: table(db, 'agence_entreprises', EntrepriseSchema, { bools: ['demo'], order: 'nom COLLATE NOCASE' }),
    contacts: table(db, 'agence_contacts', ContactSchema, { bools: ['demo'], order: 'nom COLLATE NOCASE, prenom' }),
    offres: table(db, 'agence_offres', OffreLigneSchema, { key: 'code', bools: [], order: "CASE palier WHEN 'outil' THEN 0 ELSE 1 END, niche, code" }),
    opportunites: table(db, 'agence_opportunites', OpportuniteSchema, { bools: ['reponseEnAttente', 'demo'], order: 'maj_le DESC' }),
    activites: table(db, 'agence_activites', ActiviteSchema, { bools: ['demo'], order: 'le DESC' }),
    rdv: table(db, 'agence_rdv', RdvSchema, { bools: ['demo'], order: 'debut' }),
    projets: table(db, 'agence_projets', ProjetSchema, { bools: ['bloque', 'demo'], order: 'nom' }),
    jalons: table(db, 'agence_jalons', JalonSchema, { bools: ['fait', 'demo'], order: 'echeance' }),
    paiements: table(db, 'agence_paiements', PaiementSchema, { bools: ['aVerifier', 'demo'], order: 'du_le DESC' }),
    abonnements: table(db, 'agence_abonnements', AbonnementSchema, { bools: ['demo'], order: 'debut DESC' }),
    couts: table(db, 'agence_couts', CoutSchema, { bools: ['demo'], order: 'le DESC' }),
    incidents: table(db, 'agence_incidents', IncidentSchema, { bools: ['demo'], order: 'ouvert_le DESC' }),
    partenaires: table(db, 'agence_partenaires', PartenaireSchema, { bools: ['demo'], order: 'nom' }),
    diagnostics: table(db, 'agence_diagnostics', DiagnosticSchema, { bools: ['demo'], order: 'le DESC' }),
    connaissances: table(db, 'agence_connaissances', ConnaissanceSchema, { bools: ['demo'], order: 'observe_le DESC' }),
    journal: table(db, 'agence_journal', JournalSchema, { bools: ['demo'], order: 'le DESC, id DESC' }),
    etapes: table(db, 'agence_etapes', EtapeOppSchema, { bools: ['demo'], order: 'le, id' }),
    etapesProjet: table(db, 'agence_etapes_projet', EtapeProjetSchema, { bools: ['demo'], order: 'le, id' }),
    taches: table(db, 'agence_taches', TacheSchema, { bools: ['demo'], order: 'cree_le DESC, id' }),
    demandes: table(db, 'agence_demandes', DemandeSchema, { bools: ['demo'], order: 'recue_le DESC, id' }),
    /** Une écriture groupée (résultat d'appel : activité + contact + RDV) est atomique. */
    transaction<T>(fn: () => T): T {
      return db.transaction(fn)();
    },
  };
}

export type AgenceRepo = ReturnType<typeof agenceRepo>;
