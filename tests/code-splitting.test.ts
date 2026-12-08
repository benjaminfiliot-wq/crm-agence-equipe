import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

/**
 * Bundle contract: the heavy interaction-driven visualizations must reach the
 * browser via next/dynamic with ssr:false and a dimension-matched placeholder,
 * so route First Load JS stays lean and nothing shifts when they hydrate.
 * (Home/comms graphs are lightweight hand-rolled SVG with no heavy deps, so
 * they are intentionally left eager.)
 */
describe('code-splitting the heavy graphs', () => {
  test('BrainGraphView loads KnowledgeGraph lazily, client-only', () => {
    const src = read('components/BrainGraphView.tsx');
    expect(src).toMatch(/dynamic\(\s*\(\)\s*=>\s*import\('@\/components\/KnowledgeGraph'\)/);
    expect(src).toMatch(/ssr:\s*false/);
    // dimension-matched skeleton: the wheel canvas is 680px tall
    expect(src).toContain('h-[680px]');
    // no eager import remains
    expect(src).not.toMatch(/import \{ KnowledgeGraph \}/);
  });


  test('the funnel page carries no heavy board: the retired visualizations stay gone', () => {
    const page = read('app/funnel/page.tsx');
    expect(page).not.toMatch(/FunnelNeural|FunnelRadialLazy|FunnelSpaceLazy|FunnelBoardLazy|FunnelJourneyBoard/);
    for (const f of ['FunnelNeural', 'FunnelRadial', 'FunnelSpace', 'FunnelJourneyBoard', 'FunnelBoardLazy', 'FunnelNodeCard']) {
      expect(existsSync(join(process.cwd(), `components/${f}.tsx`))).toBe(false);
    }
  });
});
