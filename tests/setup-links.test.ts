import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { setupHrefFor } from '@/lib/integrations-catalog';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

/**
 * Setup-affordance contract : anything unconfigured shows
 * a Set up button that routes to the fix — never a raw config hint ("set
 * INBOX_1_HOST…") on a dashboard. The hint survives as the hover title; the
 * full guidance lives in the destination's connect flow.
 */
describe('every unconfigured surface routes to setup', () => {
  test('setupHrefFor deep-links known connectors and falls back to the board', () => {
    expect(setupHrefFor('whatsapp')).toBe('/integrations#whatsapp');
    expect(setupHrefFor('email')).toBe('/integrations#gmail');
    expect(setupHrefFor('slack')).toBe('/integrations#slack');
    expect(setupHrefFor('attio')).toBe('/integrations#attio');
    expect(setupHrefFor('zernio')).toBe('/integrations#zernio');
    expect(setupHrefFor('no-such-connector')).toBe('/integrations');
  });

  test('integration tiles carry slug anchors for the deep links', () => {
    const card = read('components/ConnectionCard.tsx');
    expect(card).toMatch(/id=\{entry\.slug\}/);
    expect(card).toContain('scroll-mt-24');
  });

  test('inbox channels show a Set up link when a connector is not configured', () => {
    // The old /comms page carried this guarantee; it retired into /inbox, and
    // the affordance has to travel with it — an unconfigured channel must
    // still route somewhere that fixes it.
    const triage = read('components/inbox/InboxTriage.tsx');
    expect(triage).toContain('SetupLink');
    expect(triage).toContain('setupHrefFor(s.id)');
    expect(triage).toMatch(/!connected\[s\.id\]/);
  });




  test('brain doctor-offline states and the radial empty state route to /setup', () => {
    expect(read('app/brain/page.tsx')).toMatch(/Doctor offline\s*<SetupLink/);
    expect(read('components/BrainCore.tsx')).toMatch(/Doctor offline\s*<SetupLink/);
    expect(read('components/GBrainRadial.tsx')).toMatch(/brain-store not mounted[\s\S]{0,300}SetupLink/);
  });










});


