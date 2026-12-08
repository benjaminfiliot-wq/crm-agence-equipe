import { renderWithRouter } from './helpers/render-client';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { mkdtempSync, readdirSync } from 'node:fs';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tmpdir } from 'node:os';
import path from 'node:path';

// The smoke net renders the GladOS trees, as it did before the client build (the brand tests run as)
// opened on Bennett Legacy (FounderOS ui merge T1). tests/smoke-legacy.test.ts renders under Legacy.
vi.mock('next/headers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/headers')>()),
  cookies: () => {
    const all = [{ name: 'glados-appearance', value: 'glados.ice.dark' }];
    return { get: (n: string) => all.find((c) => c.name === n), getAll: () => all, has: (n: string) => all.some((c) => c.name === n) };
  },
}));

// Pages read the DB path at first access, so point it at a fresh seeded temp DB
// before any page module is imported. FUNNEL_PROVIDER keeps /funnel off the
// live Attio API in tests.
beforeAll(() => {
  process.env.GLADOS_DB = path.join(mkdtempSync(path.join(tmpdir(), 'glados-smoke-')), 'test.db');
  process.env.FUNNEL_PROVIDER = 'seed';
  process.env.GBRAIN_BIN = path.join(tmpdir(), 'glados-no-gbrain-cli');
  // keep /usage off this machine's real transcripts (it reads them on a private instance)
  const emptyUsageDir = mkdtempSync(path.join(tmpdir(), 'glados-usage-'));
  process.env.CLAUDE_PROJECTS_DIR = emptyUsageDir;
  process.env.CODEX_SESSIONS_DIR = emptyUsageDir;
});

type PageEntry = {
  file: string; // path relative to app/, the source of truth for coverage
  // props is `any` so strongly-typed page components (e.g. /org's searchParams)
  // remain assignable to this generic invoker.
  load: () => Promise<{ default: (props?: any) => unknown }>;
  props?: unknown;
  /** client components use hooks and cannot be invoked as plain functions —
      still covered here so the "no page escapes" net stays complete */
  clientOnly?: boolean;
  /** Authorized pages that deliberately redirect when called without their record/session. */
  throws?: string;
};

// Every app/**/page.tsx, with the props each needs to be invoked.
const PAGES: PageEntry[] = [
  { file: 'compte/mot-de-passe/page.tsx', load: () => import('@/app/compte/mot-de-passe/page'), throws: 'NEXT_REDIRECT' },
  { file: 'connaissances/page.tsx', load: () => import('@/app/connaissances/page') },
  { file: 'contacts/[id]/page.tsx', load: () => import('@/app/contacts/[id]/page'), props: { params: { id: 'absent' } }, throws: 'NEXT_NOT_FOUND' },
  { file: 'contacts/page.tsx', load: () => import('@/app/contacts/page'), props: {} },
  { file: 'entreprises/page.tsx', load: () => import('@/app/entreprises/page'), props: {} },
  { file: 'interdit/page.tsx', load: () => import('@/app/interdit/page'), props: {} },
  { file: 'offres/page.tsx', load: () => import('@/app/offres/page') },
  { file: 'opportunites/page.tsx', load: () => import('@/app/opportunites/page'), props: {} },
  { file: 'projets/page.tsx', load: () => import('@/app/projets/page') },
  { file: 'suivi/page.tsx', load: () => import('@/app/suivi/page') },
  { file: 'prospection/page.tsx', load: () => import('@/app/prospection/page'), props: {} },
  { file: 'rdv/page.tsx', load: () => import('@/app/rdv/page'), props: {} },
  { file: 'appels/page.tsx', load: () => import('@/app/appels/page'), props: {} },
  { file: 'journal/page.tsx', load: () => import('@/app/journal/page'), props: {} },
  { file: 'equipe/page.tsx', load: () => import('@/app/equipe/page') },
  { file: 'page.tsx', load: () => import('@/app/page') },
  // fo/clients (founderos-ui pages/clients.md, lead-magnets.md)
  { file: 'clients/page.tsx', load: () => import('@/app/clients/page'), props: { searchParams: {} } },
  { file: 'setup/page.tsx', load: () => import('@/app/setup/page') },
  { file: 'database/page.tsx', load: () => import('@/app/database/page') },
  { file: 'login/page.tsx', load: () => import('@/app/login/page'), clientOnly: true },
  { file: 'tasks/page.tsx', load: () => import('@/app/tasks/page') },
  { file: 'brain/page.tsx', load: () => import('@/app/brain/page') },
  { file: 'knowledge/page.tsx', load: () => import('@/app/knowledge/page') },
  { file: 'finances/page.tsx', load: () => import('@/app/finances/page') },
  { file: 'funnel/page.tsx', load: () => import('@/app/funnel/page'), props: { searchParams: {} } },
  { file: 'inbox/page.tsx', load: () => import('@/app/inbox/page') },
  { file: 'integrations/page.tsx', load: () => import('@/app/integrations/page') },
  { file: 'integrations/whatsapp/page.tsx', load: () => import('@/app/integrations/whatsapp/page') },
  // Content Lab v2 route shells (S0); lane V replaces each with its page and keeps these entries.
  // Content Lab v2 frames gate (02 §16): standalone, no DB. Every state renders in tests/lab-frames-route.test.ts.
  // Dev-only G kit gallery (lane 1d); notFound() in production, out of the nav.
];

function discoverPages(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...discoverPages(path.join(dir, entry.name), rel));
    else if (entry.name === 'page.tsx') out.push(rel);
  }
  return out;
}

describe('platform smoke — every page renders without throwing', () => {
  // 20s: pages that shell out to the gbrain CLI or distill the brain-store
  // (/, /brain) legitimately exceed vitest's 5s default under a loaded
  // parallel suite — this is a does-it-throw net, not a performance gate.
  test.each(PAGES)('$file responds', async ({ load, props, clientOnly, throws }) => {
    const mod = await load();
    const Page = mod.default;
    if (throws) {
      await expect(Promise.resolve().then(() => Page(props))).rejects.toThrow(throws);
      return;
    }
    if (clientOnly) {
      // module loads and exports a component; rendering needs a DOM
      expect(typeof Page).toBe('function');
      return;
    }
    // Server components run their body (DB reads, data fetch) when invoked;
    // a throw here is exactly the failure we want to catch.
    await expect(Promise.resolve(Page(props))).resolves.toBeTruthy();
  }, 20_000);

  test('the smoke net covers every app/**/page.tsx (no page escapes)', () => {
    const discovered = discoverPages(path.join(process.cwd(), 'app')).sort();
    const covered = PAGES.map((p) => p.file).sort();
    expect(covered).toEqual(discovered);
  });

});

/**
 * Content Lab v2 (01 AC-01-2): the six routes render to markup on the real empty install and on the
 * sample world, with a sheet open, so a throw in a page body or the frame fails here.
 */

/**
 * Phase 4 (SPEC §10): the Creative Engine states the page-level net above
 * does not reach. Each renders to markup (client components included), so a
 * throw in the Dashboard body fails here, not only in a browser.
 */
