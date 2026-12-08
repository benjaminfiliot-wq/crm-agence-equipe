import { beforeAll, describe, expect, test } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Route handlers read the DB path from GLADOS_DB at first access, so the
// env var must be set before any handler module is imported. FUNNEL_PROVIDER
// pins /api/funnel to the seeded set — tests never hit the live Attio API.
beforeAll(() => {
  process.env.GLADOS_DB = path.join(mkdtempSync(path.join(tmpdir(), 'glados-test-')), 'test.db');
  process.env.FUNNEL_PROVIDER = 'seed';
  process.env.GBRAIN_BIN = path.join(tmpdir(), 'glados-no-gbrain-cli');
});

describe('API route handlers', () => {
  test('GET /api/agents returns seeded agents grouped with their department', async () => {
    const { GET } = await import('@/app/api/agents/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.agents)).toBe(true);
    expect(body.agents.length).toBeGreaterThanOrEqual(5);
    expect(body.agents[0]).toHaveProperty('name');
    expect(body.agents[0]).toHaveProperty('departmentId');
  });

  test('GET /api/departments returns ordered departments', async () => {
    const { GET } = await import('@/app/api/departments/route');
    const res = await GET();
    const body = await res.json();
    expect(body.departments.length).toBeGreaterThanOrEqual(4);
    const orders = body.departments.map((d: { order: number }) => d.order);
    expect([...orders].sort((a: number, b: number) => a - b)).toEqual(orders);
  });

  test('GET /api/tools returns the integrations grid', async () => {
    const { GET } = await import('@/app/api/tools/route');
    const res = await GET();
    const body = await res.json();
    expect(body.tools).toEqual([]);
  });

  test('POST /api/agents/[id]/run executes a real agent and persists the run', async () => {
    const { POST } = await import('@/app/api/agents/[id]/run/route');
    const res = await POST(new Request('http://localhost/api/agents/data-agent/run', { method: 'POST' }), {
      params: { id: 'data-agent' },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.run.agentId).toBe('data-agent');
    expect(typeof body.run.ok).toBe('boolean');
    expect(body.run.summary.length).toBeGreaterThan(0);
  });


  test('GET /api/metrics returns analytics metrics', async () => {
    const { GET } = await import('@/app/api/metrics/route');
    const res = await GET();
    const body = await res.json();
    expect(body.metrics).toEqual([]);
  });

  test('POST /api/agents/broadcast fans a message out to every agent', async () => {
    const { POST } = await import('@/app/api/agents/broadcast/route');
    const res = await POST(
      new Request('http://localhost/api/agents/broadcast', {
        method: 'POST',
        body: JSON.stringify({ message: 'status report, everyone' }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.broadcast.message).toBe('status report, everyone');
    const { realAgents } = await import('@/lib/agents/real');
    expect(body.broadcast.replies).toHaveLength(realAgents.length);
    for (const reply of body.broadcast.replies) {
      expect(typeof reply.ok).toBe('boolean');
      expect(reply.reply.length).toBeGreaterThan(0);
    }
  }, 30_000);

  test('POST /api/agents/broadcast rejects an empty message', async () => {
    const { POST } = await import('@/app/api/agents/broadcast/route');
    const res = await POST(
      new Request('http://localhost/api/agents/broadcast', { method: 'POST', body: JSON.stringify({ message: ' ' }) }),
    );
    expect(res.status).toBe(400);
  });

  test('GET /api/brain/overview returns the store tree and doctor checks', async () => {
    const { GET } = await import('@/app/api/brain/overview/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.store.path.length).toBeGreaterThan(0);
    expect(body.store.totalFiles).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(body.store.folders)).toBe(true);
    expect(typeof body.doctor.connected).toBe('boolean');
    expect(Array.isArray(body.doctor.checks)).toBe(true);
    expect(body.doctor.detail.length).toBeGreaterThan(0);
  });





  test('GET /api/funnel returns a validated summary + journeys', async () => {
    const { GET } = await import('@/app/api/funnel/route');
    const res = await GET(new Request('http://localhost/api/funnel'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.summary.clients).toBe(0);
    expect(body.summary.stages.map((s: { stage: string }) => s.stage)).toEqual([
      'first_touch', 'engaged', 'nurtured', 'opted_in', 'converted',
    ]);
    expect(body.journeys).toEqual([]);
    expect(Array.isArray(body.archived)).toBe(true);
  });

  test('GET /api/funnel?venture= filters journeys to one venture', async () => {
    const { GET } = await import('@/app/api/funnel/route');
    const res = await GET(new Request('http://localhost/api/funnel?venture=default'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.journeys).toEqual([]);
  });

  test('GET /api/funnel rejects an unknown venture', async () => {
    const { GET } = await import('@/app/api/funnel/route');
    const res = await GET(new Request('http://localhost/api/funnel?venture=bogus'));
    expect(res.status).toBe(400);
  });







  test('GET /api/brain reports real gbrain status', async () => {
    const { GET } = await import('@/app/api/brain/route');
    const res = await GET(new Request('http://localhost/api/brain'));
    const body = await res.json();
    expect(body.provider).toBe('gbrain');
    expect(typeof body.connected).toBe('boolean');
    expect(body.detail.length).toBeGreaterThan(0);
  });

  test('GET /api/brain?q= runs a brain search through the provider', async () => {
    const previous = process.env.BRAIN_PROVIDER;
    process.env.BRAIN_PROVIDER = 'stub';
    try {
      const { GET } = await import('@/app/api/brain/route');
      const res = await GET(new Request('http://localhost/api/brain?q=acme%20pool%20split'));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.query).toBe('acme pool split');
      expect(body.provider).toBe('stub');
      expect(Array.isArray(body.results)).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.BRAIN_PROVIDER;
      else process.env.BRAIN_PROVIDER = previous;
    }
  });
});

describe('GET /api/funnel/lead-message — last thread for the dossier (AC54)', () => {
  test('400 when no name is given', async () => {
    const { GET } = await import('@/app/api/funnel/lead-message/route');
    const res = await GET(new Request('http://localhost/api/funnel/lead-message'));
    expect(res.status).toBe(400);
  });

  test('answers a well-formed shape for a lead with no thread', async () => {
    const { GET } = await import('@/app/api/funnel/lead-message/route');
    const res = await GET(
      new Request('http://localhost/api/funnel/lead-message?name=Nonexistent%20Lead%20XYZQ&email=nobody%40example.invalid'),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    // either an honest miss or an honest "feed unavailable" — never a guess
    expect(body).toHaveProperty('message');
    expect(body).toHaveProperty('unavailable');
    if (!body.unavailable) expect(body.message).toBeNull();
  });
});
