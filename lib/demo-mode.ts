/**
 * FILMING MODE shim.
 *
 * Surfaces that read live systems (connector health, the unified inbox) have
 * nothing real behind them while filming, so they would render empty. This
 * module supplies scripted stand-ins so the OS films fully populated.
 *
 * Filming mode is chosen by lib/paths.ts — the Settings toggle, DEMO_MODE=1, or
 * neither — and the same switch points every store at demo-data/ instead of
 * data/. Nothing here writes to the real stores. isFilming() is read per call,
 * not latched at import, so the toggle takes effect without a restart on the
 * always-on host.
 */
import type { CommsItem } from '@/lib/comms';
import type { ConnectorStatus } from '@/lib/connectors/types';
import type { CalEvent } from '@/lib/connectors/gcal';
import type { ThreadMessage } from '@/lib/inbox';
import { filmingMode } from '@/lib/paths';

export function isFilming(): boolean {
  return filmingMode();
}

const ago = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString();
/** Older filler threads so the 30-day activity chart has a real shape. */
const FILLER = [
  'Suite au périmètre dont nous avons discuté', 'Facture du mois dernier en pièce jointe',
  'Peut-on décaler l’appel de jeudi ?', 'Les notes de la revue sont dans le doc',
  'Une petite question sur l’ordre de déploiement', 'Je vous envoie la copie signée',
  'L’équipe est alignée, prête à avancer', 'Je partage ceci avec notre responsable des opérations',
] as const;
const NAMES = ['Dara Whitfield','Priya Raman','Marcus Alder','Grant Mercer','Elena Sokolov',
  'Theo Bassett','Nina Petrov','Hana Kim','Elias Juniper','Cody Lang','Rowan Hale','Ruben Diaz'] as const;
const SRC = ['email', 'whatsapp', 'slack'] as const;

/**
 * Context health for the Optimal Engine radial, 71-100. The demo brain-store is
 * synthetic and uniformly old, so the real freshness/link score would read
 * near-dead across the board; this deterministic stand-in keeps the ring
 * filming as a healthy brain. Same page always gets the same number.
 */
export function demoContextHealth(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 71 + (Math.abs(h) % 30);
}

/**
 * The tasks board for filming (docs/TASKS-REDESIGN.md). Every panel on
 * /tasks needs a different shape of data to have anything to draw, and the
 * demo host has no real work on it, so this generates all of it relative to
 * TODAY: the board stays populated whenever the clone is reseeded rather than
 * ageing out of the 30-day window.
 *
 * Confined to this clone, like every other generator in this file.
 */
type DemoTask = {
  id: string;
  agentId: string | null;
  title: string;
  status: 'open' | 'doing' | 'blocked' | 'done';
  createdAt: string;
  updatedAt: string;
  detail: string;
  dueAt: string | null;
  priority: 'low' | 'normal' | 'high';
  ownerKind: 'agent' | 'me';
  horizon: 'week' | 'month' | 'quarter' | 'someday' | null;
  runId: string | null;
};

export function demoTasks(): DemoTask[] {
  const now = new Date();
  const DAY = 86_400_000;
  const iso = (d: Date) => d.toISOString();
  const daysAgo = (n: number) => iso(new Date(now.getTime() - n * DAY));
  /** a slot in the current working week, for the calendar grid */
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const slot = (dayIndex: number, hour: number) =>
    iso(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + dayIndex, hour));

  const out: DemoTask[] = [];
  const add = (
    id: string,
    agentId: string | null,
    title: string,
    status: DemoTask['status'],
    opts: Partial<Omit<DemoTask, 'id' | 'agentId' | 'title' | 'status'>> = {},
  ) => {
    const created = opts.createdAt ?? daysAgo(3);
    out.push({
      id, agentId, title, status,
      createdAt: created,
      updatedAt: opts.updatedAt ?? created,
      detail: opts.detail ?? '',
      dueAt: opts.dueAt ?? null,
      priority: opts.priority ?? 'normal',
      ownerKind: opts.ownerKind ?? (agentId ? 'agent' : 'me'),
      horizon: opts.horizon ?? null,
      runId: null,
    });
  };

  // ── fleet work landing across this week, so the grid has cards ──────────
  add('d-t1', 'kanye', 'Lock the September content angle: the agent-hierarchy series', 'doing',
    { dueAt: slot(1, 10), priority: 'high', detail: 'Three-part series. Angle is the org chart dissolving, not the tooling.' });
  add('d-t2', 'drake', 'Northwind Logistics: send the order form and book the kickoff', 'doing',
    { dueAt: slot(0, 9), priority: 'high', detail: 'Order form is signed. Kickoff week needs to clear delivery capacity first.' });
  add('d-t3', 'carti', 'Cut the 14 minute walkthrough into six verticals', 'doing',
    { dueAt: slot(2, 13), detail: 'Hooks at 0:00, 2:40, 6:15, 8:50, 11:05, 12:40.' });
  add('d-t4', 'future', 'Second-touch schedule for the August cohort', 'open',
    { dueAt: slot(3, 11), createdAt: daysAgo(6) });
  add('d-t5', 'kendrick', 'Review the multi-tenant data model', 'open',
    { dueAt: slot(4, 15), createdAt: daysAgo(8), priority: 'high' });
  add('d-t6', 'don-toliver', 'Tune the tone gate, two false positives this week', 'open',
    { dueAt: slot(1, 16), createdAt: daysAgo(4) });
  add('d-t7', 'crm-pulse', 'Re-score the pipeline after the Ironwood close', 'doing',
    { dueAt: slot(2, 9), createdAt: daysAgo(2) });
  add('d-t8', 'cudi', 'Draft the Halcyon rollout one-pager', 'open',
    { dueAt: slot(3, 14), createdAt: daysAgo(5) });

  // ── blocked: the "Needs you" tile, each saying what it waits on ─────────
  add('d-b1', 'gsend-sender', 'Send the 45 queued negotiation replies', 'blocked',
    { createdAt: daysAgo(2), priority: 'high', detail: 'Waiting on you to approve the send batch. Nothing leaves until you do.' });
  add('d-b2', 'data-agent', 'Re-index the brain-store after the September import', 'blocked',
    { createdAt: daysAgo(5), detail: 'Waiting on a ZeroEntropy key with write scope.' });
  add('d-b3', 'drake', 'Vertex Freight security questionnaire', 'blocked',
    { createdAt: daysAgo(1), dueAt: slot(4, 10), priority: 'high', detail: 'Waiting on your sign-off for the data-retention answer.' });

  // ── your own lane, grouped for the To-Do rail ───────────────────────────
  const mine: [string, string, 'week' | 'month' | 'quarter' | 'someday'][] = [
    ['Approve the September send batch', 'd-m1', 'week'],
    ['Call the designer about the demo host', 'd-m2', 'week'],
    ['Record the walkthrough voiceover', 'd-m3', 'week'],
    ['Decide the Q4 pricing tiers', 'd-m4', 'month'],
    ['Hire a second editor', 'd-m5', 'month'],
    ['Move the fleet onto the mini', 'd-m6', 'quarter'],
    ['Write the operator handbook', 'd-m7', 'quarter'],
    ['Open-source the workflow engine', 'd-m8', 'someday'],
  ];
  mine.forEach(([title, id, horizon], i) => {
    add(id, null, title, 'open', { horizon, createdAt: daysAgo(i + 1), ownerKind: 'me' });
  });

  // ── completed work across the year, so the overview chart has shape ─────
  const finished = [
    'Ship the funnel dashboard', 'Migrate the brand-deal pipeline', 'Rebuild the wizard',
    'Import the Claude archive', 'Wire the Attio connector', 'Cut the Q2 sizzle reel',
    'Close the Ironwood contract', 'Rewrite the onboarding SOP', 'Audit the vector index',
    'Ship the blueprint view', 'Retire the org chart', 'Tune the inbound watcher',
    'Publish module three', 'Reconcile the August close', 'Fix the tone gate regressions',
    'Onboard Cascade Health', 'Batch the September verticals', 'Refresh the skills library',
  ];
  const owners = ['kanye', 'drake', 'carti', 'future', 'kendrick', 'yeat', 'markdown-auditor', 'cudi', 'crm-pulse'];
  finished.forEach((title, i) => {
    // spread back over ten months, heavier in recent ones
    const age = Math.round(4 + i * 16 + (i % 3) * 9);
    add(`d-done-${i}`, owners[i % owners.length], title, 'done', {
      createdAt: daysAgo(age + 6),
      updatedAt: daysAgo(age),
    });
  });

  return out;
}

/** Connector board: mostly wired, a couple honestly still pending. */
export function demoConnectors(): ConnectorStatus[] {
  const c = (id: string, name: string, kind: ConnectorStatus['kind'], detail: string,
             meta?: Record<string, string | number>): ConnectorStatus =>
    ({ id, name, kind, state: 'connected', detail, meta });
  return [
    c('gbrain', 'Optimal Engine', 'knowledge', 'optimal · 412 pages indexed · hybrid search verified', { pages: 412 }),
    c('email', 'Email Inboxes', 'email', '4 inboxes connected · 37 unread across all', { inboxes: 4, unread: 37 }),
    c('slack', 'Slack', 'slack', '6 channels watched · 14 messages today', { channels: 6 }),
    c('whatsapp', 'WhatsApp', 'email', '318 chats · 22 unread · read-only bridge', { chats: 318 }),
    c('telegram', 'Telegram', 'email', 'Approval bot online · 9 drafts announced today'),
    c('gsend', 'gsend', 'email', 'Verified sender · 6 sends today, all receipted'),
    c('calendar', 'Calendar', 'calendar', '3 calendars · 11 events this week', { events: 11 }),
    c('attio', 'Attio', 'crm', '68 open deals · pipeline synced 4m ago', { deals: 68 }),
    c('zernio', 'Zernio', 'social', '4 platforms · 24 posts queued', { platforms: 4 }),
    c('payments', 'Stripe', 'payments', 'Live · $84,500 recurring, $12,240 available', { available: 12240 }),
    c('notion', 'Notion', 'notion', '61 pages synced · 3 databases'),
    c('manychat', 'ManyChat', 'social', 'IG DM automation live · 1,284 conversations', { conversations: 1284 }),
    c('beehiiv', 'beehiiv', 'ads', '18,400 subscribers · 42% open rate', { subscribers: 18400 }),
    c('wispr', 'Wispr Flow', 'local', '2,140 dictations captured', { dictations: 2140 }),
    c('ghl', 'GoHighLevel', 'crm', 'Location synced · 41 contacts in pipeline', { contacts: 41 }),
    c('meta-ads', 'Meta Ads', 'ads', 'Ad account linked · 3 campaigns active', { campaigns: 3 }),
    c('apify', 'Apify', 'social', 'Filming · fixtures, no charges · 3 accounts, 27 creators tracked', { owned: 3, tracked: 27 }),
    c('calcom', 'Cal.com', 'calendar', 'DÉMO · réservations fictives, aucune lecture de Cal.com', { reservations: 2 }),
  ];
}

/** One connector's scripted status, by id — for pages that probe a single one. */
export function demoConnector(id: string): ConnectorStatus | null {
  return demoConnectors().find((c) => c.id === id) ?? null;
}

type Thread = [CommsItem['source'], string, string, number, number?, string?];

/** The unified inbox: a believable morning across four channels. */
export function demoComms(): CommsItem[] {
  const threads: Thread[] = [
    ['email', 'Dara Whitfield — Northwind Logistics', 'Le bon de commande est signé et vous est retourné. Quand l’équipe peut-elle démarrer l’intégration ?', 14, 2, 'whitfield@northwind.example'],
    ['whatsapp', 'Sol Vantage (marque)', 'Je vous envoie le brief de campagne cet après-midi — pouvez-vous le relire avant vendredi ?', 26, 1],
    ['email', 'Priya Raman — Halcyon Dental', 'Les associés ont examiné la proposition. Deux questions sur l’ordre de déploiement.', 48, 1, 'raman@halcyon.example'],
    ['slack', '#livraison — Juno Bellamy', 'L’environnement Ironwood est provisionné. La revue de sécurité est la dernière étape.', 63, 1],
    ['email', 'Grant Mercer — Ironwood Legal', 'Notre direction juridique a validé le contrat. Je vous envoie aujourd’hui la copie contresignée.', 92, 1, 'mercer@ironwood.example'],
    ['whatsapp', 'Mars Delacroix', 'J’ai tourné la démonstration ce matin — les rushes sont dans le drive.', 110, 1],
    ['email', 'Elena Sokolov — Vertex Freight', 'Questionnaire de sécurité en pièce jointe. Les achats en ont besoin avant le 29.', 145, 1, 'sokolov@vertex.example'],
    ['slack', '#pipeline — Sable Whitmore', 'Kestrel passe sur un calendrier T4. Je le mets en nurturing.', 168, undefined],
    ['email', 'Marcus Alder — Brightpath Realty', 'La réunion partenaires est fixée à mardi. Pouvez-vous nous rejoindre 15 minutes ?', 190, 1, 'alder@brightpath.example'],
    ['whatsapp', 'Theo Bassett — Lumen Studios', 'Le périmètre du pipeline de montage me semble bon. Quel est le délai ?', 220, 1],
    ['email', 'Cassian & Vale', 'La clôture d’août est terminée. Il reste neuf lignes à catégoriser avant dépôt.', 265, 1, 'team@cassianvale.example'],
    ['slack', '#alertes — Yeat', 'Le disque de l’hôte de livraison a dépassé 70 %. 12 Go de cache de build libérés.', 300, undefined],
    ['email', 'Ruben Diaz — Atlas Media', 'Module 3 terminé. La partie sur le routage des agents m’a enfin fait tout comprendre.', 340, undefined, 'diaz@atlasmedia.example'],
    ['whatsapp', 'Koda Reyes', 'Deux demandes de partenariat reçues depuis la conférence. Je les transfère maintenant.', 380, 2],
    ['email', 'Nina Petrov — Solace Interiors', 'Je reviens vers vous au sujet du devis d’automatisation du mois dernier.', 430, 1, 'petrov@solace.example'],
    ['slack', '#contenu — Remy Alvarez', 'Le montage vertical fait mieux que le format long, 3 contre 1, sur les enregistrements.', 470, undefined],
    ['email', 'Hana Kim — Orbit Labs', 'L’échéancier de paiement nous convient. Où dois-je signer ?', 520, 1, 'kim@orbitlabs.example'],
    ['whatsapp', 'Elias Juniper', 'Jeudi pour la démonstration technique, toujours bon pour vous ?', 560, 1],
    ['email', 'Dr. Amara Osei — Cascade Health', 'Je partage la fiche de synthèse avec notre comité des opérations cette semaine.', 610, undefined, 'osei@cascade.example'],
    ['slack', '#livraison — Vince Staples', 'Usage Brightpath en baisse de 30 % d’une semaine sur l’autre. J’ouvre un point de suivi.', 660, 1],
    ['email', 'Sasha Bright — Quill Agency', 'Inscription faite, module 1 commencé. C’est exactement ce qu’il me fallait.', 720, undefined, 'bright@quill.example'],
    ['whatsapp', 'Atlas Nguyen', 'Les notes de la revue du modèle multi-locataire sont dans le doc.', 790, undefined],
  ];
  // deterministic older traffic spread across the full trailing month, with a
  // weekday-ish rhythm so the activity chart has shape instead of a flat wall
  let n = 0;
  for (let day = 1; day < 30; day++) {
    const weekday = (day * 3 + 2) % 7;
    const perDay = weekday === 0 || weekday === 6 ? 1 + (day % 2) : 3 + ((day * 5) % 4);
    for (let k = 0; k < perDay; k++) {
      const mins = day * 1440 + 540 + k * 137 + ((day * 31 + k * 17) % 220);
      threads.push([
        SRC[(day + k) % SRC.length],
        NAMES[(day * 2 + k) % NAMES.length],
        FILLER[(day + k * 3) % FILLER.length],
        mins,
        undefined,
        undefined,
      ]);
      n++;
    }
  }
  return threads.map(([source, title, preview, mins, unread, replyTo]) => ({
    source,
    title,
    preview,
    ts: ago(mins),
    ...(unread ? { unread } : {}),
    sender: title.split(' — ')[0].replace(/^#\S+\s—\s/, ''),
    ...(replyTo ? { replyTo, account: 'inbox-1' } : {}),
    ...(mins < 200 ? { priority: (mins < 60 ? 1 : 2) as 1 | 2 } : {}),
  }));
}

/** Posting history for the consistency chart — a believable publish cadence. */
export function demoPostDays(): { date: string; platforms: string[] }[] {
  const out: { date: string; platforms: string[] }[] = [];
  const COMBOS = [
    ['instagram', 'tiktok'], ['instagram'], ['youtube'], ['instagram', 'tiktok', 'linkedin'],
    ['linkedin'], ['instagram', 'youtube'], ['tiktok'],
  ];
  for (let d = 0; d < 90; d++) {
    const day = new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);
    const weekday = new Date(day).getUTCDay();
    // 5-6 posting days a week, 1-2 posts on each
    if (weekday === 0 || (weekday === 6 && d % 3 === 0)) continue;
    const n = d % 4 === 0 ? 2 : 1;
    for (let k = 0; k < n; k++) out.push({ date: day, platforms: COMBOS[(d + k) % COMBOS.length] });
  }
  return out;
}


/** The week's meetings for /inbox — three calendars, a believable operator week. */
export function demoEvents(): CalEvent[] {
  const now = new Date();
  const day = (offset: number, h: number, m = 0) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, h, m);
    return d.toISOString();
  };
  const ev = (
    id: string, account: string, color: string, title: string, offset: number, h: number, m: number, mins: number,
    extra: Partial<Pick<CalEvent, 'location' | 'joinUrl' | 'allDay'>> = {},
  ): CalEvent => ({
    id, account, color, title, start: day(offset, h, m), end: day(offset, h, m + mins), allDay: false,
    location: null, joinUrl: null, ...extra,
  });
  return [
    ev('e1', 'Travail', '#5ec9f8', 'Lancement de l’intégration Northwind', 0, 14, 0, 45, { joinUrl: 'https://meet.example/northwind' }),
    ev('e2', 'Travail', '#5ec9f8', 'Revue de sécurité Ironwood', 0, 16, 30, 30, { joinUrl: 'https://meet.example/ironwood' }),
    ev('e3', 'Personnel', '#3df08c', 'Salle de sport', 0, 18, 30, 60, { location: 'Equinox' }),
    ev('e4', 'Travail', '#5ec9f8', 'Réunion partenaires Brightpath', 1, 10, 0, 30, { joinUrl: 'https://meet.example/brightpath' }),
    ev('e5', 'Contenu', '#e1306c', 'Revue du montage de la démonstration avec Mars', 1, 13, 0, 45),
    ev('e6', 'Travail', '#5ec9f8', 'Appel de cadrage Lumen Studios', 2, 11, 0, 30, { joinUrl: 'https://meet.example/lumen' }),
    ev('e7', 'Travail', '#5ec9f8', 'Questions-réponses sur le déploiement Halcyon', 2, 15, 0, 30, { joinUrl: 'https://meet.example/halcyon' }),
    ev('e8', 'Contenu', '#e1306c', 'Journée de tournage', 3, 9, 0, 240, { location: 'Studio B' }),
    ev('e9', 'Travail', '#5ec9f8', 'Suivi des achats Vertex', 4, 10, 30, 30, { joinUrl: 'https://meet.example/vertex' }),
    ev('e10', 'Personnel', '#3df08c', 'Dîner avec Koda', 4, 19, 0, 120, { location: 'Miku' }),
    ev('e11', 'Travail', '#5ec9f8', 'Revue hebdomadaire du pipeline', -1, 9, 30, 30),
    ev('e12', 'Travail', '#5ec9f8', 'Échéancier de paiement Orbit Labs', -1, 14, 0, 30),
  ];
}

/** Scripted histories for the named /inbox threads, keyed by sender. Each is
    the exchange that led to the latest line in `demoComms`. */
export function demoThreadBodies(): Record<string, ThreadMessage[]> {
  const t = (mins: number) => ago(mins);
  const x = (sender: string, ...turns: [ThreadMessage['from'], string, number][]): [string, ThreadMessage[]] => [
    sender,
    turns.map(([from, text, mins]) => ({ from, text, ts: t(mins) })),
  ];
  return Object.fromEntries([
    x('Dara Whitfield',
      ['me', 'Le bon de commande est en pièce jointe. Une fois signé, nous pourrons bloquer la semaine d’intégration.', 2 * 1440 + 30],
      ['them', 'Le service juridique a une modification de formulation sur la clause de données, je vous la renvoie rapidement.', 1440 + 200],
      ['me', 'Modification acceptée. La copie contresignée vous revient à l’instant.', 1440 + 90],
      ['them', 'Le bon de commande est signé et vous est retourné. Quand l’équipe peut-elle démarrer l’intégration ?', 14],
    ),
    x('Sol Vantage',
      ['them', 'Nous voulons confier à nouveau le lancement du T4 à votre équipe. Même format que la dernière fois ?', 3 * 1440],
      ['me', 'Le même format convient. Envoyez le brief quand il est prêt et je cadrerai les livrables.', 3 * 1440 - 40],
      ['them', 'Je vous envoie le brief de campagne cet après-midi — pouvez-vous le relire avant vendredi ?', 26],
    ),
    x('Priya Raman',
      ['me', 'Proposition en pièce jointe. L’ordre de déploiement : d’abord l’accueil, puis les deux cabinets.', 4 * 1440],
      ['them', 'Les associés ont examiné la proposition. Deux questions sur l’ordre de déploiement.', 48],
    ),
    x('Juno Bellamy',
      ['them', 'Provisionnement d’Ironwood aujourd’hui. La revue de sécurité est prévue à 16 h 30.', 300],
      ['them', 'L’environnement Ironwood est provisionné. La revue de sécurité est la dernière étape.', 63],
    ),
    x('Grant Mercer',
      ['me', 'Le contrat est chez votre direction juridique. Dites-moi si la clause d’indemnisation demande une nouvelle relecture.', 5 * 1440],
      ['them', 'Notre direction juridique a validé le contrat. Je vous envoie aujourd’hui la copie contresignée.', 92],
    ),
    x('Mars Delacroix',
      ['me', 'Le tournage de la démonstration a lieu demain matin. Dépose les rushes dans le drive partagé une fois terminé.', 1440 + 60],
      ['them', 'J’ai tourné la démonstration ce matin — les rushes sont dans le drive.', 110],
    ),
    x('Elena Sokolov',
      ['them', 'Les achats veulent un questionnaire de sécurité avant d’émettre le bon de commande.', 2 * 1440],
      ['me', 'Envoyez-le-moi et je le traite cette semaine.', 2 * 1440 - 30],
      ['them', 'Questionnaire de sécurité en pièce jointe. Les achats en ont besoin avant le 29.', 145],
    ),
    x('Marcus Alder',
      ['them', 'La réunion partenaires est fixée à mardi. Pouvez-vous nous rejoindre 15 minutes ?', 190],
    ),
    x('Theo Bassett',
      ['me', 'Le périmètre du pipeline de montage est dans le doc : réception, premier montage, relecture, livraison.', 1440 + 30],
      ['them', 'Le périmètre du pipeline de montage me semble bon. Quel est le délai ?', 220],
    ),
    x('Hana Kim',
      ['me', 'Deux options : payer en une fois, ou en trois mensualités à partir de la signature.', 2 * 1440],
      ['them', 'L’échéancier de paiement nous convient. Où dois-je signer ?', 520],
    ),
    x('Elias Juniper',
      ['me', 'Jeudi à 11 h pour la démonstration technique. Je vous envoie l’invitation.', 3 * 1440],
      ['them', 'Jeudi pour la démonstration technique, toujours bon pour vous ?', 560],
    ),
    x('Nina Petrov',
      ['them', 'Je reviens vers vous au sujet du devis d’automatisation du mois dernier.', 430],
    ),
  ]);
}
