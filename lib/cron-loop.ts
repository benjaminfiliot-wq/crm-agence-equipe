/**
 * The 60-second cron tick, ported from the 2026-10-06 parts bin.
 * instrumentation.ts imports this only on the node runtime, and only when
 * GLADOS_CRON=1 at boot; the tick route checks the switch again on every call.
 * This file must stay free of node: imports (no lib/creds, no fs): Next
 * compiles instrumentation for the edge bundle too.
 *
 * It POSTs /api/agence/cron-interne over loopback rather than importing the
 * runner, so jobs run in the same module graph as every other route (one db
 * handle). That route is open to the middleware and refuses anything that does
 * not carry the in-process secret below: with CRM accounts there is no operator
 * session cookie for the loop to present, so the loop proves itself with a
 * random secret it creates at boot and keeps in process.env (same process as
 * the route handlers). Nothing outside this process can know it.
 */
export function cronBootEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.GLADOS_CRON === '1';
}

/** En-tête qui porte le secret interne de la boucle. */
export const CRON_HEADER = 'x-crm-cron';

/** Le secret interne : celui du processus s'il existe, sinon un secret aléatoire créé ici (Web Crypto, sans import node). */
export function secretInterne(env: Record<string, string | undefined> = process.env): string {
  if (!env.CRM_CRON_INTERNE) {
    const octets = new Uint8Array(32);
    crypto.getRandomValues(octets);
    env.CRM_CRON_INTERNE = Array.from(octets, (o) => o.toString(16).padStart(2, '0')).join('');
  }
  return env.CRM_CRON_INTERNE;
}

export function tickHeaders(env: Record<string, string | undefined> = process.env): Record<string, string> {
  return { [CRON_HEADER]: secretInterne(env) };
}

let started = false;

export function startCronLoop(): void {
  if (started || !cronBootEnabled()) return;
  started = true;
  const port = (process.env.PORT || '').trim() || '4100';
  const url = `http://127.0.0.1:${port}/api/agence/cron-interne`;
  let busy = false;

  const tick = async () => {
    if (busy) return; // a slow job is still running; the next tick catches up
    busy = true;
    try {
      const res = await fetch(url, { method: 'POST', headers: tickHeaders() });
      if (!res.ok) {
        console.warn(`[cron] tick answered ${res.status}`);
        return;
      }
      const body = (await res.json()) as { ran?: { cronId: string; ok: boolean; summary: string }[] };
      for (const r of body.ran ?? []) console.log(`[cron] ${r.cronId} ${r.ok ? 'ok' : 'FAILED'}: ${r.summary.slice(0, 200)}`);
    } catch (err) {
      console.warn('[cron] tick failed:', err instanceof Error ? err.message : err);
    } finally {
      busy = false;
    }
  };

  setTimeout(tick, 30_000).unref?.();
  setInterval(tick, 60_000).unref?.();
  console.log('[cron] runner on (GLADOS_CRON=1), ticking every 60s');
}
