import { beforeAll, describe, expect, test } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

beforeAll(() => {
  process.env.GLADOS_DB = path.join(mkdtempSync(path.join(tmpdir(), 'glados-apismoke-')), 'test.db');
  process.env.FUNNEL_PROVIDER = 'seed'; // keep /api/funnel off the live Attio API in tests
  // keep /api/usage off this machine's real transcripts (it reads them on a private instance)
  const emptyUsageDir = mkdtempSync(path.join(tmpdir(), 'glados-usage-'));
  process.env.CLAUDE_PROJECTS_DIR = emptyUsageDir;
  process.env.CODEX_SESSIONS_DIR = emptyUsageDir;
});

type RouteEntry = {
  route: string; // path under app/api, source of truth for coverage
  load: () => Promise<{ GET?: (req: Request, ctx?: any) => unknown }>;
  url: string; // includes any required query params
  params?: Record<string, string>; // for dynamic [param] routes
};

// Every app/api/**/route.ts that exports GET, with valid params so each returns
// a real 200 (not a 400/404 for a missing arg). Live-connector routes
// (connections, social/sync) must still answer 200 with honest state.
const ROUTES: RouteEntry[] = [
  { route: 'agence/appels', load: () => import('@/app/api/agence/appels/route'), url: 'http://localhost/api/agence/appels' },
  { route: 'agence/journal', load: () => import('@/app/api/agence/journal/route'), url: 'http://localhost/api/agence/journal' },
  { route: 'agence/equipe', load: () => import('@/app/api/agence/equipe/route'), url: 'http://localhost/api/agence/equipe' },
  { route: 'agence/activites', load: () => import('@/app/api/agence/activites/route'), url: 'http://localhost/api/agence/activites' },
  { route: 'agence/contacts', load: () => import('@/app/api/agence/contacts/route'), url: 'http://localhost/api/agence/contacts' },
  { route: 'agence/entreprises', load: () => import('@/app/api/agence/entreprises/route'), url: 'http://localhost/api/agence/entreprises' },
  { route: 'agence/finances', load: () => import('@/app/api/agence/finances/route'), url: 'http://localhost/api/agence/finances' },
  { route: 'agence/offres', load: () => import('@/app/api/agence/offres/route'), url: 'http://localhost/api/agence/offres' },
  { route: 'agence/opportunites', load: () => import('@/app/api/agence/opportunites/route'), url: 'http://localhost/api/agence/opportunites' },
  { route: 'agence/projets', load: () => import('@/app/api/agence/projets/route'), url: 'http://localhost/api/agence/projets' },
  { route: 'agence/brief', load: () => import('@/app/api/agence/brief/route'), url: 'http://localhost/api/agence/brief' },
  { route: 'agence/taches', load: () => import('@/app/api/agence/taches/route'), url: 'http://localhost/api/agence/taches' },
  { route: 'agence/vues', load: () => import('@/app/api/agence/vues/route'), url: 'http://localhost/api/agence/vues' },
  { route: 'agence/rdv', load: () => import('@/app/api/agence/rdv/route'), url: 'http://localhost/api/agence/rdv' },
  { route: 'comptes', load: () => import('@/app/api/comptes/route'), url: 'http://localhost/api/comptes' },
  { route: 'agents', load: () => import('@/app/api/agents/route'), url: 'http://localhost/api/agents' },
  // FounderOS merge (fo/data): every new GET answers 200 on a blank install, spending nothing.
  { route: 'clients', load: () => import('@/app/api/clients/route'), url: 'http://localhost/api/clients' },
  { route: 'comms/digest', load: () => import('@/app/api/comms/digest/route'), url: 'http://localhost/api/comms/digest' },
  { route: 'calls/archive', load: () => import('@/app/api/calls/archive/route'), url: 'http://localhost/api/calls/archive' },
  { route: 'cron/tick', load: () => import('@/app/api/cron/tick/route'), url: 'http://localhost/api/cron/tick' },
  { route: 'auth/check', load: () => import('@/app/api/auth/check/route'), url: 'http://localhost/api/auth/check' },
  { route: 'database', load: () => import('@/app/api/database/route'), url: 'http://localhost/api/database' },
  { route: 'settings/modules', load: () => import('@/app/api/settings/modules/route'), url: 'http://localhost/api/settings/modules' },
  { route: 'settings/filming', load: () => import('@/app/api/settings/filming/route'), url: 'http://localhost/api/settings/filming' },
  // Answers 200 with honest state when the rules file is not on this machine.
  { route: 'database/file', load: () => import('@/app/api/database/file/route'), url: 'http://localhost/api/database/file?path=TAXONOMY.md' },
  { route: 'agents/activity', load: () => import('@/app/api/agents/activity/route'), url: 'http://localhost/api/agents/activity?limit=5' },
  { route: 'agents/broadcast', load: () => import('@/app/api/agents/broadcast/route'), url: 'http://localhost/api/agents/broadcast' },
  { route: 'agents/work', load: () => import('@/app/api/agents/work/route'), url: 'http://localhost/api/agents/work?agentId=data-agent' },
  { route: 'brain', load: () => import('@/app/api/brain/route'), url: 'http://localhost/api/brain' },
  { route: 'brain/graph', load: () => import('@/app/api/brain/graph/route'), url: 'http://localhost/api/brain/graph' },
  { route: 'brain/overview', load: () => import('@/app/api/brain/overview/route'), url: 'http://localhost/api/brain/overview' },
  { route: 'comms', load: () => import('@/app/api/comms/route'), url: 'http://localhost/api/comms' },
  // FounderOS's own Agents board (founderos/)
  { route: 'board/live', load: () => import('@/app/api/board/live/route'), url: 'http://localhost/api/board/live' },
  { route: 'board/deliverables', load: () => import('@/app/api/board/deliverables/route'), url: 'http://localhost/api/board/deliverables' },
  { route: 'conductor/chat', load: () => import('@/app/api/conductor/chat/route'), url: 'http://localhost/api/conductor/chat' },
  { route: 'conductor/context', load: () => import('@/app/api/conductor/context/route'), url: 'http://localhost/api/conductor/context?path=/agents' },
  { route: 'connections', load: () => import('@/app/api/connections/route'), url: 'http://localhost/api/connections' },
  { route: 'connections/summary', load: () => import('@/app/api/connections/summary/route'), url: 'http://localhost/api/connections/summary' },
  { route: 'contacts/tags', load: () => import('@/app/api/contacts/tags/route'), url: 'http://localhost/api/contacts/tags' },
  { route: 'departments', load: () => import('@/app/api/departments/route'), url: 'http://localhost/api/departments' },
  { route: 'funnel', load: () => import('@/app/api/funnel/route'), url: 'http://localhost/api/funnel' },
  { route: 'funnel/lead-message', load: () => import('@/app/api/funnel/lead-message/route'), url: 'http://localhost/api/funnel/lead-message?name=Smoke%20Test%20Lead' },
  { route: 'keys', load: () => import('@/app/api/keys/route'), url: 'http://localhost/api/keys' },
  // the fixture world's ids are stable (lib/lab/fixtures.ts FIXTURE_IDS), so the sample answers 200
  // Content Lab v2 lane S (08.3.1, 09.7): the Setup view (internal) and the Run confirm's priced plan
  // 05 (AC-05-34): blank DB answers 200 never_run; the event sheet reads the sample world's fixed id
  // Content Lab v2 ledger (06, AC-06-49)
  // Content Lab v2 lane G (07 7.16): each answers 200 on a blank install (empty rows, installed false, local-hash-v1)
  { route: 'life/map', load: () => import('@/app/api/life/map/route'), url: 'http://localhost/api/life/map' },
  { route: 'metrics', load: () => import('@/app/api/metrics/route'), url: 'http://localhost/api/metrics' },
  { route: 'tools', load: () => import('@/app/api/tools/route'), url: 'http://localhost/api/tools' },
  { route: 'ventures', load: () => import('@/app/api/ventures/route'), url: 'http://localhost/api/ventures' },
  { route: 'webhooks/manychat', load: () => import('@/app/api/webhooks/manychat/route'), url: 'http://localhost/api/webhooks/manychat' },
  {
    // Answers 200 with an empty list when WhatsApp is absent — honest state, never a 500.
    route: 'whatsapp/thread',
    load: () => import('@/app/api/whatsapp/thread/route'),
    url: 'http://localhost/api/whatsapp/thread?jid=12345678901@lid',
  },
];

function discoverGetRoutes(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...discoverGetRoutes(path.join(dir, entry.name), rel));
    else if (entry.name === 'route.ts') {
      const src = readFileSync(path.join(dir, entry.name), 'utf8');
      if (/export\s+(async\s+)?function\s+GET/.test(src)) out.push(rel.replace(/\/route\.ts$/, ''));
    }
  }
  return out;
}

describe('platform smoke — every GET API route answers 200 with JSON', () => {
  test.each(ROUTES)('GET /api/$route', async ({ load, url, params }) => {
    const mod = await load();
    expect(mod.GET, 'route should export GET').toBeTypeOf('function');
    const res = (await mod.GET!(new Request(url), { params })) as Response;
    expect(res.status, `GET ${url} should be 200 (honest state, not 500/400)`).toBe(200);
    const body = await res.json();
    expect(body && typeof body === 'object').toBe(true);
  }, 20_000);

  test('the API smoke net covers every GET route under app/api (no route escapes)', () => {
    // skills/[slug] reads the local ~/.claude/skills dir at runtime (404 without
    // a slug on disk), so it is not a 200-required smoke route.
    // These 404 legitimately without on-disk data, and the avatar/media routes
    // serve raw bytes rather than JSON, so none is a 200-required smoke route.
    // tasks/export serves a CSV download; it has its own test in
    // tests/tasks-metrics.test.ts.
    const IGNORE = new Set([
      'skills/[slug]', 'wizard/projects/[id]', 'whatsapp/avatar/[key]', 'whatsapp/media',
      'tasks/export', 'creative-engine/campaigns/[id]', 'creative-engine/workflows/[id]',
      // 404s for an unknown workflow; covered in tests/workflow-versions.test.ts
      'workflows/[id]/versions',
      // 404s for an unknown workflow; covered in tests/creative-engine-workflow-run.test.ts
      'creative-engine/workflows/[id]/versions',
      // answers text/html "No sign-in in progress." with no params; its own test below (AC-08-4)
      'lab/oauth/[provider]/callback',
      // serves the contact sheet image (raw bytes, 404 without a sheet); covered in tests/lab-gen-frames.test.ts
      'lab/frames',
    ]);
    const discovered = discoverGetRoutes(path.join(process.cwd(), 'app', 'api')).filter((r) => !IGNORE.has(r)).sort();
    const covered = ROUTES.map((r) => r.route).sort();
    expect(covered).toEqual(discovered);
  });
});


