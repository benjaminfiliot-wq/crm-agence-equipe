/**
 * The system bring-up model behind /setup. Design rule:
 * derive every step from live sources and auto-verify wherever code can
 * check; manual check-offs exist ONLY for steps nothing can verify. This
 * page projects existing truth — it is never a second source of it.
 */

import { existsSync } from 'node:fs';
import { BRAND } from '@/lib/brand';
import os from 'node:os';
import path from 'node:path';
import type { GladosDb } from '@/lib/db';
import { allConnectorStatuses } from '@/lib/connectors';
import { listKeyStatuses } from '@/lib/keys';
import { agentAvatars } from '@/lib/agent-avatars';
import { bdpilotStatePath, brainStoreDir, gbrainBin as gbrainBinPath, gbrainConfigured } from '@/lib/stores';
import { filmingMode } from '@/lib/paths';
import { isConfigured as passwordConfigured } from '@/lib/auth';

export type SystemStep = {
  id: string;
  title: string;
  detail: string;
  status: 'verified' | 'marked' | 'open';
  /** true = code verified it live; false = only a human can confirm it. */
  auto: boolean;
  href?: string;
  /** When set and the step is open, the page offers inline key entry. */
  envVar?: string;
};

export type SystemPhase = { n: number; title: string; blurb: string; steps: SystemStep[] };

export type SystemSetup = {
  phases: SystemPhase[];
  totals: { verified: number; marked: number; open: number; total: number };
};

/** The only ids a manual check-off may write. */
export const MANUAL_STEP_IDS = [
  'whatsapp-fda',
  'whatsapp-decision',
  'trakyo-application',
  'fork-github',
  'union-brain-store',
] as const;

function probe(p: string): boolean {
  try {
    return existsSync(p);
  } catch {
    return false;
  }
}

export async function buildSystemSetup(db: GladosDb): Promise<SystemSetup> {
  const home = os.homedir();
  const marked = new Set(db.setupChecks.all().map((c) => c.id));
  const keys = new Map(listKeyStatuses().map((k) => [k.envVar, k.present]));
  const connectors = new Map((await allConnectorStatuses()).map((c) => [c.id, c.state]));
  const agents = new Map(db.agents.all().map((a) => [a.id, a]));
  const photoCount = agentAvatars().size;

  const manual = (id: (typeof MANUAL_STEP_IDS)[number], title: string, detail: string, href?: string): SystemStep => ({
    id,
    title,
    detail,
    href,
    auto: false,
    status: marked.has(id) ? 'marked' : 'open',
  });

  const connector = (id: string, title: string, detail: string, envVar?: string): SystemStep => ({
    id: `conn-${id}`,
    title,
    detail,
    envVar,
    href: '/integrations',
    auto: true,
    status: connectors.get(id) === 'connected' ? 'verified' : 'open',
  });

  const agentBuild = (id: string, title: string, detail: string): SystemStep => ({
    id: `build-${id}`,
    title,
    detail,
    href: `/agents/setup/${id}`,
    auto: true,
    status: agents.get(id)?.status === 'active' ? 'verified' : 'open',
  });

  const gsendBin = process.env.GSEND_BIN ?? path.join(home, 'bin', 'gsend');
  const brainStore = filmingMode() ? brainStoreDir() : process.env.GBRAIN_STORE ?? path.join(home, 'Sync', 'brain');
  const bdpilotState = bdpilotStatePath();
  const gbrainBin = gbrainConfigured() ? gbrainBinPath() : '';

  const phases: SystemPhase[] = [
    {
      n: 1,
      title: 'Fondations',
      blurb: "Les bases sur lesquelles tout repose. Chaque contrôle ici est une vérification en direct sur cet hôte.",
      steps: [
        {
          id: 'host-live',
          title: `Hôte ${BRAND.name} en service`,
          detail: `Cette page a été produite par le processus ${BRAND.name} : l'hôte est donc forcément actif.`,
          auto: true,
          status: 'verified',
        },
        {
          id: 'operator-password',
          title: 'Mot de passe opérateur',
          detail: `Connexion exigée pour chaque page et chaque route d'API. Tant qu'il n'est pas défini, ${BRAND.name} ne répond que sur cette machine.`,
          href: '/setup#security',
          auto: true,
          status: passwordConfigured() ? 'verified' : 'open',
        },
        {
          id: 'brain-store',
          title: 'Base de connaissances montée',
          detail: `Base Markdown dans ${brainStore} : la couche de connaissances que lit /brain.`,
          href: '/brain',
          auto: true,
          status: probe(brainStore) ? 'verified' : 'open',
        },
        {
          id: 'gsend-bin',
          title: "Chemin d'envoi vérifié (gsend)",
          detail: "Le seul composant autorisé à envoyer au nom de l'expéditeur vérifié. Identité du jeton, cadence des nouvelles tentatives, gestion des brouillons.",
          auto: true,
          status: probe(gsendBin) ? 'verified' : 'open',
        },
        {
          id: 'travis-live',
          title: `${agents.get('draft-approval-bot')?.name ?? "Bot d'approbation"} en service`,
          detail: "L'état du démon bdpilot est présent : approbations Telegram, étiquettes de tri, veille des messages entrants.",
          href: '/brand-deals',
          auto: true,
          status: probe(bdpilotState) ? 'verified' : 'open',
        },
      ],
    },
    {
      n: 2,
      title: 'Clés et connecteurs',
      blurb: "Classés par impact. Une étape se ferme d'elle-même dès que le connecteur signale qu'il est connecté, sans case à cocher.",
      steps: [
        connector('email', 'Boîte principale (IMAP)', "La clé la plus importante : elle active d'un coup la boîte de réception, Gmail Worker et l'agenda. Nécessite le mot de passe d'application Gmail.", 'INBOX_1_PASS'),
        connector('attio', 'Attio (CRM)', "Clé en lecture seule, par règle permanente : fait passer le Funnel de l'instantané de la base de connaissances au pipeline en direct.", 'ATTIO_API_KEY'),
        connector('llm', "AI Gateway (modèles d'exécution)", "Des modèles économiques font tourner le système ; Claude le construit. Débloque les appels LLM des agents à l'exécution.", 'AI_GATEWAY_API_KEY'),
        connector('beehiiv', 'Beehiiv (liste e-mail)', "Vrais nombres d'abonnés et vrais numéros de la newsletter sur /social.", 'BEEHIIV_API_KEY'),
        connector('ghl', 'GoHighLevel', 'Deuxième source en direct pour les parcours du funnel.', 'GHL_API_KEY'),
        connector('payments', "Paiements (Stripe d'abord)", 'Chiffres de revenus fidèles sur /finances.', 'STRIPE_SECRET_KEY'),
        connector('slack', 'Slack', 'Slack Worker lit les canaux rejoints.', 'SLACK_BOT_TOKEN'),
        connector('notion', 'Notion', 'Notion Sync reflète les pages partagées.', 'NOTION_API_KEY'),
        connector('manychat', 'ManyChat (DM Instagram)', 'Fils de DM et réponses sur /social.', 'MANYCHAT_API_KEY'),
      ],
    },
    {
      n: 3,
      title: 'Étapes manuelles',
      blurb: "Vous seul pouvez les faire. Les deux premières se vérifient d'elles-mêmes dès que leur élément apparaît ; les autres sont de simples cases à cocher sur déclaration.",
      steps: [
        {
          id: 'gbrain-cli',
          title: 'Installer la CLI du moteur',
          detail: 'La recherche hybride remplace le repli sur grep dès que le binaire est dans le PATH (ou que GBRAIN_BIN le désigne).',
          href: '/agents/setup/data-agent',
          auto: true,
          status: (gbrainBin && probe(gbrainBin)) || probe('/opt/homebrew/bin/gbrain') || probe(path.join(home, '.local/bin/gbrain')) || probe('/usr/local/bin/gbrain') ? 'verified' : 'open',
        },
        {
          id: 'alerts-bot-token',
          title: "Bot d'alertes d'opportunités dans BotFather",
          detail: "Créez le bot d'alertes sonores, écrivez-lui une fois, puis collez le jeton sur sa page de configuration. Se vérifie dès que la clé du jeton est présente.",
          href: '/agents/setup/deal-alerts',
          auto: true,
          status: keys.get('DEAL_ALERTS_BOT_TOKEN') ? 'verified' : 'open',
        },
        manual('whatsapp-fda', 'Accès complet au disque pour lire WhatsApp', `Réglages Système du mini → Confidentialité et sécurité → Accès complet au disque → autoriser le processus node de ${BRAND.name}.`),
        manual('whatsapp-decision', "Décider de l'ingestion WhatsApp", "Pont local ou API Cloud : la décision en suspens qui bloque l'automatisation de WhatsApp."),
        manual('trakyo-application', 'Candidature Trakyo', "Postulez via leur Calendly ou leur adresse de contact ; l'emplacement de la clé existe une fois la candidature acceptée."),
      ],
    },
    {
      n: 4,
      title: 'Développements à venir',
      blurb: "Code encore à écrire. Une étape se ferme quand son agent passe réellement à « actif », jamais avant.",
      steps: [
        agentBuild('deal-scanner', "Scanner d'opportunités", 'Analyse planifiée des messages entrants, classement de l\'état des opportunités, rédaction automatique de brouillons via le bot d\'approbation. Dites « construis le scanner d\'opportunités » dans une session.'),
        agentBuild('deal-alerts', "Démon d'alertes d'opportunités", "Notifications d'opportunité conclue et d'action requise ; dépend de la construction du scanner et du jeton BotFather ci-dessus."),
        agentBuild('team-briefing', "Briefing quotidien de l'équipe", "Résumé envoyé à votre responsable média ou ops après la dernière fenêtre d'envoi ; livré juste après le scanner."),
        agentBuild('automation-jobs', "Activer les tâches d'automatisation", "Enregistrez vos tâches planifiées auprès du planificateur de l'hôte (launchd, cron ou systemd) : reconcile → heartbeat → newsletter → operator."),
      ],
    },
    {
      n: 5,
      title: 'À votre main',
      blurb: 'Appropriation et finitions.',
      steps: [
        manual('fork-github', 'Dupliquer (fork) le dépôt sur votre GitHub', `Dupliquez ${BRAND.name} sous votre propre compte pour que l'historique et les déploiements vous appartiennent.`),
        manual('union-brain-store', 'Fusionner les bases de connaissances', "Intégrez la base de connaissances de chaque marque dans la base commune pour que /brain voie toute l'activité."),
        {
          id: 'agent-photos',
          title: 'Photos de profil des agents',
          detail: `${photoCount} agents sur ${agents.size} ont une photo (déposez les fichiers dans public/agents/). Compte comme fait à partir de cinq.`,
          href: '/agents',
          auto: true,
          status: photoCount >= 5 ? 'verified' : 'open',
        },
      ],
    },
  ];

  const all = phases.flatMap((p) => p.steps);
  const totals = {
    verified: all.filter((s) => s.status === 'verified').length,
    marked: all.filter((s) => s.status === 'marked').length,
    open: all.filter((s) => s.status === 'open').length,
    total: all.length,
  };
  return { phases, totals };
}
