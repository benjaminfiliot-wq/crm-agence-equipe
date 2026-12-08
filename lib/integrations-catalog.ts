import type { ConnectorCapability, ConnectorStatus } from '@/lib/connectors/types';
import {
  INTEGRATION_CATEGORIES,
  type Integration,
  type IntegrationCategory,
} from '@/lib/schemas';

/**
 * The connections marketplace catalog. Larp-first: a rich, honest catalog of
 * popular tools. `connectorId` ties an entry to a real connector so its live
 * "connected" state is never faked; everything else reads as "not connected"
 * with a Connect affordance. Logos resolve from `slug` via lib/brand-logos
 * (simple-icons + a few hand-authored marks + intentional lettermarks).
 */
export const INTEGRATIONS: Integration[] = [
  // Communication
  { slug: 'slack', name: 'Slack', tagline: 'Canaux et messages privés', category: 'Communication', connectorId: 'slack', popular: true, envKeys: ['SLACK_BOT_TOKEN'] },
  { slug: 'gmail', name: 'Gmail', tagline: 'Envoyer et lire les e-mails', category: 'Communication', connectorId: 'email', popular: true, envKeys: [] },
  { slug: 'whatsapp', name: 'WhatsApp', tagline: 'Messages et diffusions', category: 'Communication', connectorId: 'whatsapp', envKeys: ['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_ACCESS_TOKEN'] },
  { slug: 'discord', name: 'Discord', tagline: 'Serveurs et canaux', category: 'Communication' },
  { slug: 'telegram', name: 'Telegram', tagline: 'Discussions et bots', category: 'Communication' },
  { slug: 'zoom', name: 'Zoom', tagline: 'Réunions et enregistrements', category: 'Communication', popular: true },
  { slug: 'manychat', name: 'ManyChat', tagline: 'Automatisation des DM Instagram', category: 'Communication', connectorId: 'manychat', envKeys: ['MANYCHAT_API_KEY'] },
  // FounderOS merge (F4): recordings land in Comms. Plaud pushes to /api/plaud/ingest with this token.
  { slug: 'plaud', name: 'Plaud', tagline: 'Enregistrements en salle', category: 'Communication', connectorId: 'plaud', envKeys: ['PLAUD_INGEST_TOKEN'] },
  { slug: 'fathom', name: 'Fathom', tagline: 'Enregistrements et résumés d’appels', category: 'Communication', connectorId: 'fathom', envKeys: ['FATHOM_API_KEY'] },

  // Productivity
  { slug: 'notion', name: 'Notion', tagline: 'Documents et bases de données', category: 'Productivity', connectorId: 'notion', popular: true, envKeys: ['NOTION_API_KEY'] },
  { slug: 'airtable', name: 'Airtable', tagline: 'Bases et enregistrements', category: 'Productivity', popular: true },
  { slug: 'googlesheets', name: 'Google Sheets', tagline: 'Lire et écrire des feuilles de calcul', category: 'Productivity' },
  { slug: 'googledocs', name: 'Google Docs', tagline: 'Créer et modifier des documents', category: 'Productivity' },
  { slug: 'clickup', name: 'ClickUp', tagline: 'Documents, tâches et objectifs', category: 'Productivity' },
  { slug: 'trello', name: 'Trello', tagline: 'Tableaux et cartes', category: 'Productivity' },
  { slug: 'coda', name: 'Coda', tagline: 'Des documents qui se comportent comme des applications', category: 'Productivity' },

  // CRM & Sales
  { slug: 'hubspot', name: 'HubSpot', tagline: 'Contacts et opportunités', category: 'CRM & Sales', popular: true },
  { slug: 'salesforce', name: 'Salesforce', tagline: 'Comptes et pipeline', category: 'CRM & Sales' },
  { slug: 'attio', name: 'Attio', tagline: 'CRM construit sur les données', category: 'CRM & Sales', connectorId: 'attio', envKeys: ['ATTIO_API_KEY'] },
  { slug: 'zendesk', name: 'Zendesk', tagline: 'Tickets et support', category: 'CRM & Sales' },
  { slug: 'intercom', name: 'Intercom', tagline: 'Chat et cycle de vie client', category: 'CRM & Sales' },
  { slug: 'gohighlevel', name: 'GoHighLevel', tagline: 'Pipeline LC et contacts', category: 'CRM & Sales', connectorId: 'ghl', envKeys: ['GHL_API_KEY', 'GHL_LOCATION_ID'] },

  // Developer
  { slug: 'github', name: 'GitHub', tagline: 'Dépôts, tickets et pull requests', category: 'Developer', popular: true },
  { slug: 'linear', name: 'Linear', tagline: 'Tickets et projets', category: 'Developer' },
  { slug: 'jira', name: 'Jira', tagline: 'Tableaux et tickets', category: 'Developer' },
  { slug: 'vercel', name: 'Vercel', tagline: 'Déploiements et journaux', category: 'Developer' },
  { slug: 'sentry', name: 'Sentry', tagline: 'Erreurs et traces', category: 'Developer' },
  { slug: 'gitlab', name: 'GitLab', tagline: 'Dépôts et pipelines', category: 'Developer' },
  // FounderOS merge (/clients): client drafts start in a Superset workspace (GLADOS_WRITES=1 + confirm).
  { slug: 'superset', name: 'Superset', tagline: 'Espaces de travail d’agents pour les brouillons clients', category: 'Developer', connectorId: 'superset', envKeys: ['SUPERSET_API_KEY'] },

  // Scheduling
  { slug: 'googlecalendar', name: 'Google Calendar', tagline: 'Événements et disponibilités', category: 'Scheduling', connectorId: 'calendar', popular: true, envKeys: [] },
  { slug: 'calendly', name: 'Calendly', tagline: 'Liens de réservation', category: 'Scheduling' },
  // CRM de l'agence : lecture des réservations du lien de réservation de l’agence, sans webhook public (lib/connectors/calcom.ts).
  { slug: 'calcom', name: 'Cal.com', tagline: 'Réservations → RDV du CRM', category: 'Scheduling', connectorId: 'calcom', envKeys: ['CALCOM_API_KEY'] },
  { slug: 'caldotcom', name: 'Cal.com', tagline: 'Planification ouverte', category: 'Scheduling' },
  { slug: 'googlemeet', name: 'Google Meet', tagline: 'Appels vidéo', category: 'Scheduling' },

  // Finance
  { slug: 'stripe', name: 'Stripe', tagline: 'Paiements et factures', category: 'Finance', connectorId: 'payments', popular: true, envKeys: ['STRIPE_SECRET_KEY'] },
  { slug: 'quickbooks', name: 'QuickBooks', tagline: 'Comptabilité et compte de résultat', category: 'Finance' },
  { slug: 'xero', name: 'Xero', tagline: 'Comptabilité et factures', category: 'Finance' },
  { slug: 'paypal', name: 'PayPal', tagline: 'Paiements et virements', category: 'Finance', envKeys: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'] },
  { slug: 'wise', name: 'Wise', tagline: 'Soldes multidevises', category: 'Finance' },
  { slug: 'plaid', name: 'Plaid', tagline: 'Connexions bancaires', category: 'Finance' },
  // FounderOS merge (/trading). Robinhood has no key: the Markets agent pushes snapshots
  // with TRADING_PUSH_TOKEN. Phantom holds a PUBLIC address, never a key.
  { slug: 'robinhood', name: 'Robinhood', tagline: 'Comptes de courtage alimentés par un agent', category: 'Finance', connectorId: 'robinhood', envKeys: ['TRADING_PUSH_TOKEN'] },
  { slug: 'phantom', name: 'Phantom', tagline: 'Solde du portefeuille Solana (adresse publique)', category: 'Finance', connectorId: 'phantom', envKeys: ['PHANTOM_WALLET_ADDRESS'] },

  // Marketing
  { slug: 'mailchimp', name: 'Mailchimp', tagline: 'Campagnes e-mail', category: 'Marketing' },
  { slug: 'googleanalytics', name: 'Google Analytics', tagline: 'Trafic et conversions', category: 'Marketing' },
  { slug: 'meta', name: 'Meta Ads', tagline: 'Campagnes et audiences', category: 'Marketing', connectorId: 'meta-ads', envKeys: ['META_ADS_ACCESS_TOKEN'] },
  { slug: 'beehiiv', name: 'beehiiv', tagline: 'Newsletter et abonnés', category: 'Marketing', connectorId: 'beehiiv', envKeys: ['BEEHIIV_API_KEY'] },
  { slug: 'buffer', name: 'Buffer', tagline: 'Planifier les publications sociales', category: 'Marketing' },
  { slug: 'hootsuite', name: 'Hootsuite', tagline: 'Gestion des réseaux sociaux', category: 'Marketing' },
  { slug: 'zernio', name: 'Zernio', tagline: 'Publication multi-plateformes', category: 'Marketing', connectorId: 'zernio', envKeys: ['ZERNIO_API_KEY'] },
  { slug: 'webinarjam', name: 'WebinarJam', tagline: 'Inscrits aux webinaires', category: 'Marketing', connectorId: 'webinarjam', envKeys: ['WEBINARJAM_API_KEY'] },
  // FounderOS merge (F11): VSL video analytics. Catalogue entry only (T10): no page reads it yet,
  // so the tile can hold a key but never claims connected.
  { slug: 'vidalytics', name: 'Vidalytics', tagline: 'Statistiques des vidéos de vente (VSL)', category: 'Marketing', envKeys: ['VIDALYTICS_API_KEY'] },
  { slug: 'trakyo', name: 'Trakyo', tagline: 'Contenu → clics → réservations → revenus', category: 'Marketing', connectorId: 'trakyo', envKeys: ['TRAKYO_API_KEY'] },

  // Storage
  { slug: 'googledrive', name: 'Google Drive', tagline: 'Fichiers et dossiers', category: 'Storage' },
  { slug: 'dropbox', name: 'Dropbox', tagline: 'Synchroniser et partager', category: 'Storage' },
  { slug: 'box', name: 'Box', tagline: 'Cloud de contenu', category: 'Storage' },
  { slug: 'onedrive', name: 'OneDrive', tagline: 'Fichiers Microsoft', category: 'Storage' },
  { slug: 'obsidian', name: 'Notes', tagline: 'Coffre Markdown', category: 'Storage', connectorId: 'obsidian', envKeys: [] },

  // AI & Automation
  { slug: 'openai', name: 'OpenAI', tagline: 'Modèles GPT et embeddings', category: 'AI & Automation' },
  { slug: 'anthropic', name: 'Anthropic', tagline: 'Modèles Claude', category: 'AI & Automation', popular: true },
  { slug: 'zapier', name: 'Zapier', tagline: 'Automatiser n’importe quoi', category: 'AI & Automation' },
  { slug: 'make', name: 'Make', tagline: 'Workflows visuels', category: 'AI & Automation' },
  { slug: 'n8n', name: 'n8n', tagline: 'Automatisation auto-hébergée', category: 'AI & Automation' },

  // Creative
  { slug: 'figma', name: 'Figma', tagline: 'Design et prototypes', category: 'Creative', popular: true },
  { slug: 'canva', name: 'Canva', tagline: 'Modèles et visuels', category: 'Creative' },
  { slug: 'miro', name: 'Miro', tagline: 'Tableaux blancs et cartes mentales', category: 'Creative', connectorId: 'miro', envKeys: ['MIRO_ACCESS_TOKEN'] },
  { slug: 'loom', name: 'Loom', tagline: 'Enregistrements d’écran', category: 'Creative' },
  { slug: 'typeform', name: 'Typeform', tagline: 'Formulaires et sondages', category: 'Creative' },
  { slug: 'arcads', name: 'Arcads', tagline: 'Publicités vidéo par IA', category: 'Creative', connectorId: 'arcads', envKeys: ['ARCADS_BASIC_AUTH'] },
  { slug: 'foreplay', name: 'Foreplay', tagline: 'Bibliothèque de publicités et preuves', category: 'Marketing', connectorId: 'foreplay', envKeys: ['FOREPLAY_API_KEY'] },
  { slug: 'apify', name: 'Apify', tagline: 'Collecte de publications et de créateurs', category: 'Marketing', connectorId: 'apify', envKeys: ['APIFY_API_TOKEN'] },
];

export type CatalogEntry = Integration & {
  connected: boolean;
  keySaved: boolean;
  /** A deeper settings page, when the connector has real choices to make. */
  configHref?: string;
  /** Per-capability states, when one green dot would overstate what works. */
  capabilities?: ConnectorCapability[];
};

/** The env var names the connect flow may write for an entry. Explicit
 *  envKeys win; no envKeys = a generic <SLUG>_API_KEY; [] = guidance only
 *  (the tool connects through something other than a pasted key). */
export function connectKeysFor(entry: Integration): string[] {
  if (entry.envKeys) return entry.envKeys;
  return [`${entry.slug.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_API_KEY`];
}

/** Merge live connector state onto the catalog. `connected` is true only when a
 *  linked connector actually reports 'connected' — never faked. `keySaved`
 *  means every connect-flow key for the entry sits in .env.local (pass a fresh
 *  readEnvLocal()); a saved key on a connector-less tile shows as stored, not
 *  connected. */
export function connectionCatalog(
  statuses: ConnectorStatus[],
  savedEnv: Record<string, string> = {},
): CatalogEntry[] {
  const byId = new Map(statuses.map((s) => [s.id, s]));
  return INTEGRATIONS.map((i) => {
    const keys = connectKeysFor(i);
    return {
      ...i,
      connected: i.connectorId ? byId.get(i.connectorId)?.state === 'connected' : false,
      keySaved: keys.length > 0 && keys.every((k) => Boolean(savedEnv[k])),
      configHref: i.connectorId ? byId.get(i.connectorId)?.configHref : undefined,
      capabilities: i.connectorId ? byId.get(i.connectorId)?.capabilities : undefined,
    };
  });
}

/** Catalog grouped by category, in the canonical category order, skipping any
 *  category with no tools. */
export function integrationsByCategory(
  entries: Integration[] = INTEGRATIONS,
): Map<IntegrationCategory, Integration[]> {
  const out = new Map<IntegrationCategory, Integration[]>();
  for (const cat of INTEGRATION_CATEGORIES) {
    const tools = entries.filter((i) => i.category === cat);
    if (tools.length) out.set(cat, tools);
  }
  return out;
}

/**
 * "Popular" on the GladOS Connections board (glados-ui SPEC S05 F05.71): the
 * popular tools that are not connected yet, so a connected tool never shows
 * twice. Empty means the section hides.
 */
export function popularNotConnected<T extends { popular?: boolean; connected: boolean }>(catalog: readonly T[]): T[] {
  return catalog.filter((c) => c.popular && !c.connected);
}

/**
 * Deep-link for "Set up" buttons across the OS: the integrations board tile
 * for this connector (cards carry id={slug} anchors), else the tile whose
 * slug matches, or the board itself when nothing in the catalogue matches.
 */
export function setupHrefFor(connectorId: string): string {
  // a catalogue-only tool (no connector yet, e.g. vidalytics) deep-links by its slug
  const entry = INTEGRATIONS.find((e) => e.connectorId === connectorId) ?? INTEGRATIONS.find((e) => e.slug === connectorId);
  return entry ? `/integrations#${entry.slug}` : '/integrations';
}
