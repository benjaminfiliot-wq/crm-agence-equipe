import { afterEach, describe, expect, test, vi } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { burnOf, parseClaudeLine, parseCodexLine, readLocalUsage, resetUsageCache, scanLocalUsage, summarizeUsage } from '@/lib/usage';
import { usageAvailability } from '@/lib/usage-guard';
import { routeInterject } from '@/lib/interject';
import { dueCrons, matchesCron } from '@/lib/cron-scheduler';
import { foMode, sampleClients, sampleLeadMagnets, sampleTrading } from '@/lib/fo-sample';
import type { LeadMagnet, TradeActivity, TradingAccountSnapshot, TradingPosition, UsageReading } from '@/lib/schemas';

/** The pure halves the page lanes render (pages/*.md §2), pinned here. */

afterEach(() => {
  vi.unstubAllEnvs();
  resetUsageCache();
});

const NOW = Date.parse('2026-10-13T15:00:00.000Z');
const snap = (over: Partial<TradingAccountSnapshot> = {}): TradingAccountSnapshot => ({
  capturedAt: '2026-10-13T14:30:00.000Z', accountId: 'agentic', accountLabel: 'Agentic', accountValueUsd: 1000,
  buyingPowerUsd: 400, cashUsd: 400, dayPnlUsd: -3, totalPnlUsd: 0, source: 'agent', ...over,
});
const pos = (mv: number, accountId = 'agentic'): TradingPosition => ({ capturedAt: 'x', accountId, symbol: `S${mv}`, quantity: 1, avgCostUsd: mv, marketValueUsd: mv, unrealizedPnlUsd: 1 });
const act = (agent: string, status: TradeActivity['status'] = 'filled', at = '2026-10-13T14:40:00.000Z'): TradeActivity => ({
  id: `${agent}-${status}-${at}`, at, accountId: 'agentic', agent, action: 'buy', symbol: 'SPY', quantity: 1, priceUsd: 600, rationale: '', status,
});




describe('interject router (H-3)', () => {
  const agents = [{ id: 'daily-briefing', name: 'Daily Briefing' }, { id: 'comms-agent', name: 'Comms Agent' }];
  test('task, relay and note each land in the right kind', () => {
    expect(routeInterject('todo: send the invoice', agents)).toEqual({ kind: 'task', title: 'send the invoice', detail: '' });
    expect(routeInterject('Call the bank', agents)).toMatchObject({ kind: 'task', title: 'Call the bank' });
    expect(routeInterject('tell Daily Briefing to add the Q3 numbers', agents)).toMatchObject({ kind: 'relay', agentId: 'daily-briefing', title: 'add the Q3 numbers' });
    expect(routeInterject('@comms-agent check the inbox', agents)).toMatchObject({ kind: 'relay', agentId: 'comms-agent' });
    expect(routeInterject('note: the launch moves to May', agents)).toEqual({ kind: 'note', text: 'the launch moves to May' });
    expect(routeInterject('tell Nobody to do it', agents)).toMatchObject({ kind: 'task' });
    expect(routeInterject('   ', agents)).toBeNull();
  });
});


describe('cron scheduler (ported)', () => {
  test('matches fields and catches up after a restart, never twice in one window', () => {
    const at = new Date(2026, 9, 13, 7, 0);
    expect(matchesCron('0 7 * * *', at)).toBe(true);
    expect(matchesCron('*/15 * * * *', new Date(2026, 9, 13, 7, 30))).toBe(true);
    const job = { id: 'j', agentId: 'a', schedule: '0 7 * * *', description: '', enabled: true, lastRunAt: null as string | null };
    expect(dueCrons([job], new Date(2026, 9, 13, 7, 6)).map((j) => j.id)).toEqual(['j']); // restart at 07:06 still delivers
    expect(dueCrons([{ ...job, lastRunAt: new Date(2026, 9, 13, 7, 1).toISOString() }], new Date(2026, 9, 13, 7, 6))).toEqual([]);
    expect(dueCrons([{ ...job, enabled: false }], new Date(2026, 9, 13, 7, 6))).toEqual([]);
  });
});

describe('sample mode helper (AC-12)', () => {
  test('filming always wins; ?sample=1 only on a blank install', () => {
    expect(foMode('http://x/api/trading', true, true)).toBe('filming');
    expect(foMode('http://x/api/trading?sample=1', true, false)).toBe('sample');
    expect(foMode('http://x/api/trading?sample=1', false, false)).toBe('live');
    expect(foMode('http://x/api/trading', true, false)).toBe('live');
  });

  test('fixtures carry no money field on clients (CL-4)', () => {
    const s = sampleClients(new Date(NOW));
    expect(JSON.stringify(s)).not.toMatch(/usd|fee|revenue|amount/i);
  });
});
