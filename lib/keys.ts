/**
 * API key management for the Connections board. Keys live in .env.local
 * (gitignored) — this module lists slot status with MASKED values and
 * writes updates. Raw secret values never leave the server.
 */
import fs from 'node:fs';
import path from 'node:path';
import { runtimeEnv } from '@/lib/creds';

export type KeySlot = { envVar: string; label: string; group: string; hint?: string };

export const KEY_SLOTS: KeySlot[] = [
  { envVar: 'INBOX_1_HOST', label: 'Boîte 1 : hôte', group: 'E-mail' },
  { envVar: 'INBOX_1_USER', label: 'Boîte 1 : utilisateur', group: 'E-mail' },
  { envVar: 'INBOX_1_PASS', label: "Boîte 1 : mot de passe d'application", group: 'E-mail', hint: "mot de passe d'application Gmail" },
  { envVar: 'INBOX_2_HOST', label: 'Boîte 2 : hôte', group: 'E-mail' },
  { envVar: 'INBOX_2_USER', label: 'Boîte 2 : utilisateur', group: 'E-mail' },
  { envVar: 'INBOX_2_PASS', label: "Boîte 2 : mot de passe d'application", group: 'E-mail' },
  { envVar: 'INBOX_3_HOST', label: 'Boîte 3 : hôte', group: 'E-mail' },
  { envVar: 'INBOX_3_USER', label: 'Boîte 3 : utilisateur', group: 'E-mail' },
  { envVar: 'INBOX_3_PASS', label: "Boîte 3 : mot de passe d'application", group: 'E-mail' },
  { envVar: 'INBOX_4_HOST', label: 'Boîte 4 : hôte', group: 'E-mail' },
  { envVar: 'INBOX_4_USER', label: 'Boîte 4 : utilisateur', group: 'E-mail' },
  { envVar: 'INBOX_4_PASS', label: "Boîte 4 : mot de passe d'application", group: 'E-mail' },
  { envVar: 'SLACK_BOT_TOKEN', label: 'Jeton du bot Slack', group: 'Slack', hint: 'xoxb-… ; chat:write est requis pour répondre depuis le CRM' },
  { envVar: 'STRIPE_SECRET_KEY', label: 'Clé secrète Stripe', group: 'Paiements' },
  { envVar: 'PAYPAL_CLIENT_ID', label: 'Identifiant client PayPal', group: 'Paiements' },
  { envVar: 'PAYPAL_CLIENT_SECRET', label: 'Secret client PayPal', group: 'Paiements' },
  { envVar: 'SQUARE_ACCESS_TOKEN', label: "Jeton d'accès Square", group: 'Paiements' },
  { envVar: 'WHOP_API_KEY', label: 'Clé API Whop', group: 'Paiements' },
  { envVar: 'NOTION_API_KEY', label: "Secret d'intégration Notion", group: 'Notion' },
  { envVar: 'CALCOM_API_KEY', label: 'Clé API Cal.com', group: 'Agenda' },
  { envVar: 'MANYCHAT_API_KEY', label: 'Clé API ManyChat', group: 'Réseaux sociaux', hint: "ManyChat → Settings → API (automatisation des DM Instagram)" },
  { envVar: 'GBRAIN_STORE', label: 'Chemin de la base de connaissances (remplacement)', group: 'Optimal Engine' },
  { envVar: 'ATTIO_API_KEY', label: 'Clé API Attio', group: 'CRM', hint: "en lecture seule : les écritures dans Attio restent manuelles, par règle permanente" },
  { envVar: 'AI_GATEWAY_API_KEY', label: 'Clé Vercel AI Gateway', group: 'Orchestration' },
  { envVar: 'GHL_API_KEY', label: 'Clé API GoHighLevel', group: 'CRM' },
  { envVar: 'GHL_LOCATION_ID', label: "Identifiant d'emplacement GoHighLevel", group: 'CRM' },
  { envVar: 'BEEHIIV_API_KEY', label: 'Clé API Beehiiv', group: 'Réseaux sociaux' },
  { envVar: 'BEEHIIV_PUBLICATION_ID', label: 'Identifiant de publication Beehiiv', group: 'Réseaux sociaux' },
  { envVar: 'DEAL_ALERTS_BOT_TOKEN', label: "Jeton du bot d'alertes d'opportunités", group: 'Telegram', hint: "fourni par BotFather, pour le bot d'alertes sonores" },
  { envVar: 'FOREPLAY_API_KEY', label: 'Clé API Foreplay', group: 'Publicité', hint: "app.foreplay.co → settings → API ; la bibliothèque de publicités derrière AdPilot et le Creative Engine" },
  { envVar: 'MIOSA_API_KEY', label: 'Clé API MIOSA', group: 'Calcul', hint: 'miosa auth token create --name glados ; les ordinateurs cloud de la page Compute' },
  { envVar: 'ARCADS_BASIC_AUTH', label: 'Authentification Basic Arcads', group: 'Publicité', hint: 'app.arcads.ai → settings → API ; collez la valeur base64 ou l\'en-tête complet « Basic … »' },
];

export function maskSecret(value: string): string {
  if (!value) return '';
  if (value.length <= 4) return '••••';
  return `••••${value.slice(-4)}`;
}

export type KeyStatus = KeySlot & { present: boolean; masked: string };

export function listKeyStatuses(env: Record<string, string | undefined> = runtimeEnv()): KeyStatus[] {
  return KEY_SLOTS.map((slot) => {
    const value = env[slot.envVar] ?? '';
    return { ...slot, present: value.length > 0, masked: maskSecret(value) };
  });
}

const ENV_NAME_RE = /^[A-Z_][A-Z0-9_]*$/;

/** Update or append KEY=value in an env file, preserving everything else. */
export function upsertEnvLocal(filePath: string, key: string, value: string): void {
  if (!ENV_NAME_RE.test(key)) throw new Error(`invalid env var name: ${key}`);
  if (/[\n\r]/.test(value)) throw new Error('value must be a single line');

  let lines: string[] = [];
  try {
    lines = fs.readFileSync(filePath, 'utf8').split('\n');
  } catch {
    // file does not exist yet — start fresh
  }

  const prefix = `${key}=`;
  let replaced = false;
  const next = lines.map((line) => {
    if (!replaced && line.trim().startsWith(prefix)) {
      replaced = true;
      return `${key}=${value}`;
    }
    return line;
  });

  if (!replaced) {
    while (next.length > 0 && next[next.length - 1].trim() === '') next.pop();
    next.push(`${key}=${value}`);
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${next.join('\n')}\n`, 'utf8');
}
