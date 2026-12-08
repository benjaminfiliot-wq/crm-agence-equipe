import { describe, expect, test } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { NAV_GROUPS, NAV_ITEMS, NAV_ORDER, NAV_EXTRA, DIGIT_VIEWS, activeHref, groupOf, navTooltip } from '@/lib/nav';
import { EXTERNAL_COMMANDS, filterCommands, viewCommands } from '@/lib/palette';

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), 'utf8');
const hrefsOf = (id: string) => NAV_GROUPS.find((g) => g.id === id)!.items.map((i) => i.href);
const pageFor = (href: string) => (href === '/' ? 'app/page.tsx' : `app/${href.replace(/^\//, '')}/page.tsx`);

describe('navigation du CRM', () => {
  test('six groups in order; the command group at the top is untitled', () => {
    expect(NAV_GROUPS.map((g) => [g.id, g.title])).toEqual([
      ['command', null],
      ['revenue', 'Ventes'],
      ['workforce', 'Livraison'],
      ['growth', 'Pilotage'],
      ['knowledge', 'Connaissances'],
      ['system', 'Système'],
    ]);
    // Accessible name for the untitled group (role="group" aria-label).
    expect(NAV_GROUPS[0].label).toBe('Commande');
  });

  test('exact items per group', () => {
    expect(hrefsOf('command')).toEqual(['/', '/prospection', '/appels', '/inbox']);
    expect(hrefsOf('revenue')).toEqual(['/entreprises', '/contacts', '/opportunites', '/suivi', '/funnel', '/rdv', '/offres']);
    expect(hrefsOf('workforce')).toEqual(['/projets', '/tasks', '/clients']);
    expect(hrefsOf('growth')).toEqual(['/equipe', '/journal', '/finances']);
    expect(hrefsOf('knowledge')).toEqual(['/knowledge', '/connaissances']);
    expect(hrefsOf('system')).toEqual(['/integrations', '/setup']);
  });

  test('libellés français', () => {
    const label = (href: string) => NAV_ITEMS.find((i) => i.href === href)?.label;
    expect(label('/inbox')).toBe('Boîte de réception');
    expect(label('/setup')).toBe('Réglages');
    expect(label('/rdv')).toBe('Rendez-vous');
  });

  test('NAV_ORDER is NAV_GROUPS flattened; no duplicate hrefs across the nav and NAV_EXTRA', () => {
    expect(NAV_ORDER).toEqual(NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href)));
    const all = [...NAV_ORDER, ...NAV_EXTRA.map((i) => i.href)];
    expect(new Set(all).size).toBe(all.length);
  });

  test.each(['/trading', '/brand-deals', '/social', '/adpilot', '/creative-engine', '/lead-magnets', '/wizard', '/lab', '/blueprint'])('%s hors navigation et palette', (href) => {
    expect(groupOf(href)).toBeUndefined();
    expect(viewCommands().some((c) => c.href === href)).toBe(false);
  });

  test('removed surfaces are gone: Reference Model and Personas', () => {
    const all = [...NAV_ORDER, ...NAV_EXTRA.map((i) => i.href)];
    expect(all).not.toContain('/reference');
    expect(all).not.toContain('/personas');
    const labels = [...NAV_ITEMS, ...NAV_EXTRA].map((i) => i.label).concat(NAV_GROUPS.map((g) => g.title ?? ''));
    for (const gone of ['Reference Model', 'Personas', 'Variants', 'Intelligence', 'Operate']) expect(labels).not.toContain(gone);
  });

  test('every nav and palette-only view is a real page route', () => {
    for (const { href } of [...NAV_ITEMS, ...NAV_EXTRA]) {
      expect(existsSync(path.join(process.cwd(), pageFor(href))), `${href} should have a page.tsx`).toBe(true);
    }
  });

  test('every item has search keywords', () => {
    for (const i of [...NAV_ITEMS, ...NAV_EXTRA]) expect(i.keywords.trim().length, i.href).toBeGreaterThan(0);
  });

  test('aucune entrée ne porte l’accent AdPilot', () => {
    expect(NAV_ITEMS.some((i) => i.accent === 'adpilot')).toBe(false);
  });
});

describe('digit shortcuts', () => {
  test('1–9: les premières vues visibles', () => {
    expect(DIGIT_VIEWS).toEqual([
      '/', '/prospection', '/appels', '/inbox', '/entreprises', '/contacts', '/opportunites', '/suivi', '/funnel',
    ]);
    expect(DIGIT_VIEWS).not.toContain('/creative-engine');
  });


  test('CommandPalette consumes the shared DIGIT_VIEWS (no private stale copy)', () => {
    const src = read('components/CommandPalette.tsx');
    expect(src).toMatch(/from '@\/lib\/nav'/);
    expect(src).not.toMatch(/const DIGIT_VIEWS\s*=/);
  });
});

describe('activeHref: one highlight, longest prefix', () => {
  const cases: [string, string | null][] = [
    ['/', '/'],
    ['/funnel', '/funnel'],
    ['/integrations/whatsapp', '/integrations'],
    ['/social/beehiiv', null],
    ['/contacts/fiche', '/contacts'],
    ['/prospection?pour=chef-projet', '/prospection'],
    ['/workflows/abc', null],
    ['/creative-engine', null],
    ['/ad-engine', null],
    ['/connaissances', '/connaissances'],
    ['/login', null],
    ['/personas', null],
    ['/reference', null],
    ['/nope', null],
  ];
  test.each(cases)('%s → %s', (pathname, want) => {
    expect(activeHref(pathname)).toBe(want);
  });

  test('"/" never matches a nested path', () => {
    expect(activeHref('/funnel/x')).toBe('/funnel');
    expect(activeHref('/unknown/x')).toBeNull();
  });

  test('/creative-engine highlights Creative Engine, never AdPilot', () => {
    expect(activeHref('/creative-engine/anything')).not.toBe('/adpilot');
  });
});

describe('command palette mirrors the nav (S12 FR-3, C34)', () => {
  const cmds = [...viewCommands(), ...EXTERNAL_COMMANDS];

  test('every nav label returns its own view as the top result (AC12.10)', () => {
    for (const item of [...NAV_ITEMS, ...NAV_EXTRA]) {
      expect(filterCommands(cmds, item.label)[0]?.href, item.label).toBe(item.href);
    }
  });

  test('old words and new views are findable', () => {
    const top = (q: string) => filterCommands(cmds, q)[0]?.href;
    expect(top('funnel')).toBe('/funnel');
    expect(top('rappels')).toBe('/prospection');
    expect(top('paiements')).toBe('/finances');
    expect(top('incidents')).toBe('/suivi');
    expect(top('settings')).toBe('/setup');
  });

  test('group titles are searchable', () => {
    const system = filterCommands(cmds, 'système').map((c) => c.href);
    for (const href of hrefsOf('system')) expect(system).toContain(href);
  });

  test('derived ids are stable (nav-<label slug>)', () => {
    expect(viewCommands().find((c) => c.href === '/prospection')?.id).toBe('nav-prospection');
  });

  test('app/layout.tsx and lib/palette.ts hand-write no view list (only external https links)', () => {
    // Agent and tool rows in layout.tsx point at /agents and /integrations;
    // what must never come back is a literal view command.
    for (const rel of ['app/layout.tsx', 'lib/palette.ts']) {
      const src = read(rel);
      expect(src, rel).not.toMatch(/hint:\s*'view'\s*}/);
      expect(src, rel).not.toMatch(/id:\s*'nav-/);
    }
    expect(read('lib/palette.ts')).not.toMatch(/href:\s*'\//);
    for (const c of EXTERNAL_COMMANDS) expect(c.href).toMatch(/^https:\/\//);
  });
});

describe('palette action commands (S09 FR-15)', () => {
  test('CommandPalette fires an action command as a window event instead of navigating', () => {
    const src = read('components/CommandPalette.tsx');
    expect(src).toMatch(/if \(command\.action\) window\.dispatchEvent\(new CustomEvent\(command\.action\)\)/);
  });
});

describe('sidebar tooltips (S09 FR-14, S12 §4.4)', () => {
  test('rail: the first item of a titled group names its group; digit chips follow DIGIT_VIEWS', () => {
    expect(navTooltip('/entreprises', 'rail')).toEqual({ group: 'Ventes', label: 'Entreprises', digit: 5 });
    expect(navTooltip('/funnel', 'rail')).toEqual({ group: null, label: 'Funnel', digit: 9 });
    expect(navTooltip('/', 'rail')).toEqual({ group: null, label: "Aujourd'hui", digit: 1 });
    expect(navTooltip('/adpilot', 'rail')).toBeNull();
    expect(navTooltip('/funnel', 'full')?.group).toBeNull();
    expect(navTooltip('/nope', 'rail')).toBeNull();
  });
});

describe('Content Lab est hors navigation sur toutes ses pages', () => {
  test.each(['/lab', '/lab/radar', '/lab/breakouts', '/lab/playbook', '/lab/studio', '/lab/ledger', '/lab/creatorverse'])('%s', (p) => {
    expect(activeHref(p)).toBeNull();
  });
});
