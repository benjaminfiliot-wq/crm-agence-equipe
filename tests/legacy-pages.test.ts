import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderWithRouter } from './helpers/render-client';
import { L_NO_SLAB, L_READY } from '@/lib/l-ready';
import { treeFor } from '@/lib/appearance';
import { invalidateModeCache } from '@/lib/paths';
import { getDb } from '@/lib/data';
import { sampleClients, sampleLeadMagnets, sampleTrading } from '@/lib/fo-sample';
import { buildClientsView } from '@/lib/clients-view';
import type { ClientsPayload } from '@/lib/clients-data';
import { resetUsageCache } from '@/lib/usage';
import type { ConnectorStatus } from '@/lib/connectors/types';
import { ClientsLegacy } from '@/components/clients/ClientsLegacy';

/**
 * Bennett Legacy trees for the five FounderOS pages (founderos-ui pages/*.md
 * §8, SPEC §2.5 O1, AC-6; lane fo/l-new). Every state of every tree renders
 * from the shared view model, carries data-l, has no GladOS kit class (g-*)
 * or data-g, and shows Not configured + Set up or the SAMPLE chip honestly.
 */

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), 'utf8');
const render = (el: ReactElement) => renderWithRouter(el);
const NOW = new Date('2026-10-12T15:00:00Z');

/** Every class token in the markup that belongs to the GladOS kit. */
function gClasses(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/class="([^"]*)"/g)) for (const c of m[1].split(/\s+/)) if (/^g-[a-z0-9]/.test(c)) out.push(c);
  return out;
}

/** The Legacy house rules every rendered state meets. */
function legacyClean(html: string, root: string) {
  expect(html).toContain(`data-l="${root}"`);
  expect(gClasses(html)).toEqual([]);
  expect(html).not.toMatch(/data-g=/);
  expect(html).not.toMatch(/style="[^"]*#[0-9a-fA-F]{3,8}\b/);
}

beforeAll(() => {
  process.env.GLADOS_DB = path.join(mkdtempSync(path.join(tmpdir(), 'glados-legacy-pages-')), 'test.db');
});

// ── /clients ─────────────────────────────────────────────────────────────
const SETUP_CL = { attio: '/integrations#attio', superset: '/integrations#superset' };
function clientsPayload(over: Partial<ClientsPayload> = {}): ClientsPayload {
  return {
    roster: [], work: [], candidates: [], attio: { state: 'not_configured' },
    superset: { id: 'superset', name: 'Superset', kind: 'orchestration', state: 'not_configured', detail: 'Set SUPERSET_API_KEY' },
    writes: false, counts: { draft: 0, queued: 0, running: 0, done: 0, failed: 0 }, mode: 'live', sample: false, ...over,
  };
}
const clients = (p: ClientsPayload) => render(createElement(ClientsLegacy, { view: buildClientsView(p, { now: NOW }), setup: SETUP_CL }));

describe('/clients Legacy tree', () => {
  test('blank install: Attio and Superset Not configured with Set up links, New request blocked, no zero roster', () => {
    const html = clients(clientsPayload());
    legacyClean(html, 'ClientsLegacy');
    expect(html).toContain('Not configured');
    expect(html).toContain('Attio is not connected yet.');
    expect(html).toContain('href="/integrations#attio"');
    expect(html).toContain('href="/integrations#superset"');
    expect(html).toContain('Confirmez ou ajoutez d’abord un client');
    expect(html).toContain('Aucune demande de travail pour l’instant.');
    expect(html).not.toContain('data-sample-badge');
  });

  test('keyed, none confirmed: the empty line names Attio deals', () => {
    expect(clients(clientsPayload({ attio: { state: 'connected' } }))).toContain('Confirmez un client à partir de vos opportunités Attio.');
  });

  test('sample: the SAMPLE chip, fixture rows, requests read only', () => {
    const s = sampleClients(NOW);
    const html = clients(clientsPayload({ ...s, mode: 'sample', sample: true, attio: { state: 'connected' } }));
    legacyClean(html, 'ClientsLegacy');
    expect(html).toContain('data-sample-badge');
    expect(html).toContain('Northwind Studio');
    expect(html).toContain('Données d’exemple : ajoutez un client pour rédiger une vraie demande');
  });

  test('populated: FO cards in FO order and no fee, term or revenue (CL-4)', () => {
    const s = sampleClients(NOW);
    const html = clients(clientsPayload({ ...s, attio: { state: 'connected' } }));
    legacyClean(html, 'ClientsLegacy');
    const order = ['Activité des demandes', 'Volume de demandes', 'Rythme des demandes', 'Portefeuille', 'Jour le plus chargé', 'Nouvelle demande', 'Demandes de travail'].map((t) => html.indexOf(t));
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const part of ['StepLine', 'MeterStack', 'DotMatrix', 'InsightCard']) expect(html).toContain(`data-l="${part}"`);
    expect(html).not.toMatch(/\$\d|retainer fee|contract term/i);
  });
});



// ── wiring and house rules ───────────────────────────────────────────────
const PAGES = [
  { route: '/clients', page: 'app/clients/page.tsx', tree: 'components/clients/ClientsLegacy.tsx' },
] as const;

describe('Legacy page trees: wiring and house rules', () => {
  test.each(PAGES)('$route is in L_READY and its page forks to the Legacy tree', ({ route, page, tree }) => {
    expect(L_READY).toContain(route);
    expect(treeFor({ ui: 'legacy' }, route)).toBe('legacy');
    const src = read(page);
    expect(src).toMatch(new RegExp(`treeFor\\(getAppearance\\(\\), '${route}'\\)`));
    expect(src).toMatch(/=== 'legacy'/);
    expect(src).toContain(path.basename(tree, '.tsx'));
  });

  test.each(PAGES)('$route Legacy tree: kit and tokens only, no data code, no colour literal, no emoji', ({ tree }) => {
    const src = read(tree);
    expect(src).toContain("from '@/components/legacy'");
    expect(src).not.toMatch(/@\/components\/g\b|@\/components\/g'|@\/components\/terminal|@\/components\/fo-classic|PageHeader/);
    expect(src).not.toMatch(/getDb|@\/lib\/data'/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsl\(/);
    expect(src).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(src).not.toMatch(/\bos-(text|muted|dim|border|surface|accent)/);
  });

  test('only /chats renders without the slab (FO draws Chats without one)', () => {
    expect(L_NO_SLAB).toContain('/chats');
    for (const r of ['/trading', '/usage', '/clients', '/lead-magnets']) expect(L_NO_SLAB).not.toContain(r);
  });

  test('the L1 CSS block is tokens only, l- prefixed and has a reduced-motion rule', () => {
    const css = read('app/globals.css');
    const block = css.slice(css.indexOf('/* ── L1 Legacy page trees'), css.indexOf('/* ── end L1 Legacy page trees ── */'));
    expect(block.length).toBeGreaterThan(1000);
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsl\(/);
    expect(block).toMatch(/prefers-reduced-motion: reduce/);
    const selectors = [...block.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(^|[\s,{}(])\.([a-zA-Z][\w-]*)/g)].map((m) => m[2]);
    expect(selectors.filter((c) => !c.startsWith('l-') && !/^(px|pt|mx|mb|block|w-full)/.test(c))).toEqual([]);
  });
});
