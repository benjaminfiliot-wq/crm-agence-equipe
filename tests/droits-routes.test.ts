/// <reference types="vite/client" />
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { API_PROSPECTION, LECTURE_SEULE, peutAcceder } from '@/lib/agence/droits';
import { SESSION_COOKIE, decideGate, isOpenPath } from '@/lib/auth-gate';
import { changerMotDePasse, creerCompte, fermerComptes } from '@/lib/comptes';
import { getDb } from '@/lib/data';

// Les handlers sans paramètre (GET()) lisent la session par next/headers : on la simule, un jeton à la fois.
let jetonCourant: string | undefined;
vi.mock('next/headers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/headers')>()),
  cookies: () => ({ get: (n: string) => (n === 'glados_session' && jetonCourant ? { name: n, value: jetonCourant } : undefined) }),
}));

/**
 * Les droits couvrent CHAQUE route de l'API (M3 §1). Pour chaque fichier app/api/**\/route.ts et chaque méthode
 * qu'il exporte :
 *   - hors liste blanche du rôle « Prospection et RDV » : le middleware refuse (403), le handler lui-même refuse
 *     (403) avec la session d'un prospecteur et répond 401 sans session — double vérification, côté serveur ;
 *   - sur la liste blanche : le middleware laisse passer le prospecteur, et répond 401 sans session ;
 *   - les routes ouvertes (connexion, sonde du middleware, webhooks, ingestion à jeton) sont listées en dur.
 * Comptes fictifs, base en mémoire ; aucune route n'est appelée avec la session de l'admin (effets de bord réels).
 */
const MODULES = import.meta.glob('/app/api/**/route.ts') as Record<string, () => Promise<Record<string, unknown>>>;
const METHODES = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
const mdp = 'Mot de passe fictif pour Vitest';

/** /app/api/a/[id]/b/route.ts → { chemin: '/api/a/x/b', params: { id: 'x' } } */
function chemin(fichier: string) {
  const params: Record<string, string> = {};
  const morceaux = fichier.replace(/^\/app/, '').replace(/\/route\.ts$/, '').split('/').map((m) => {
    const dyn = /^\[(?:\.\.\.)?(\w+)\]$/.exec(m);
    if (!dyn) return m;
    params[dyn[1]] = 'x';
    return 'x';
  });
  return { chemin: morceaux.join('/'), params };
}

/** Routes sans session, par construction : on vérifie que la liste est exactement celle du middleware. */
const OUVERTES = ['/api/auth/login', '/api/auth/check', '/api/auth/logout', '/api/plaud/ingest', '/api/agence/demandes', '/api/agence/cron-interne'];

let admin: string;
let prospecteur: string;

beforeAll(() => {
  vi.stubEnv('GLADOS_DB', ':memory:');
  vi.stubEnv('CRM_COMPTES_DB', ':memory:');
  creerCompte({ identifiant: 'directeur', nom: 'Directeur', role: 'admin', motDePasse: mdp });
  creerCompte({ identifiant: 'chef-projet', nom: 'Chef de projet', role: 'prospection-rdv', motDePasse: mdp });
  admin = changerMotDePasse('directeur', mdp);
  prospecteur = changerMotDePasse('chef-projet', mdp);
  getDb();
});

afterAll(() => {
  fermerComptes();
  getDb().close();
  vi.unstubAllEnvs();
});

const toutes = Object.keys(MODULES).sort().map((f) => ({ fichier: f, ...chemin(f) }));
const sur = (path: string) => API_PROSPECTION.some((a) => path === a || path.startsWith(`${a}/`));

describe('inventaire des routes', () => {
  it('trouve toutes les routes de l’API et chacune exporte au moins une méthode', async () => {
    expect(toutes.length).toBeGreaterThan(40);
    for (const t of toutes) {
      const m = await MODULES[t.fichier]();
      expect(METHODES.some((x) => typeof m[x] === 'function'), t.fichier).toBe(true);
    }
  });

  it('les routes ouvertes sont exactement celles que le middleware laisse ouvertes', () => {
    for (const o of OUVERTES.filter((x) => x !== '/api/auth/logout')) expect(isOpenPath(o), o).toBe(true);
    for (const t of toutes) {
      const attendue = OUVERTES.includes(t.chemin) || t.chemin.startsWith('/api/webhooks/');
      if (t.chemin === '/api/auth/logout') continue; // exige une session, mais reste permise à tous les rôles
      expect(isOpenPath(t.chemin), t.chemin).toBe(attendue);
    }
  });
});

describe('le middleware : chaque route, chaque méthode', () => {
  const gate = (path: string, method: string, over: Record<string, unknown>) =>
    decideGate({ pathname: path, method, hostname: 'localhost', origin: null, requestOrigin: 'http://localhost:4100', configured: true, authed: true, ...over }).kind;

  for (const t of toutes) {
    const ouverte = OUVERTES.includes(t.chemin) || t.chemin.startsWith('/api/webhooks/');
    if (ouverte) continue;
    it(`${t.chemin}`, async () => {
      const m = await MODULES[t.fichier]();
      for (const methode of METHODES.filter((x) => typeof m[x] === 'function')) {
        expect(gate(t.chemin, methode, { authed: false }), `${methode} sans session`).toBe('unauthorized-api');
        expect(gate(t.chemin, methode, { role: 'admin' }), `${methode} admin`).toBe('pass');
        const lisible = sur(t.chemin);
        expect(peutAcceder('prospection-rdv', t.chemin, methode), `${methode} prospecteur`).toBe(lisible && !(methode !== 'GET' && LECTURE_SEULE.some((a) => t.chemin === a || t.chemin.startsWith(`${a}/`))));
        if (!lisible) expect(gate(t.chemin, methode, { role: 'prospection-rdv' }), `${methode} prospecteur`).toBe('forbidden');
      }
    });
  }
});

describe('le handler lui-même : 403 pour le prospecteur, 401 sans session (hors liste blanche)', () => {
  for (const t of toutes) {
    const ouverte = OUVERTES.includes(t.chemin) || t.chemin.startsWith('/api/webhooks/');
    if (ouverte || sur(t.chemin)) continue;
    it(`${t.chemin}`, async () => {
      const m = await MODULES[t.fichier]();
      for (const methode of METHODES.filter((x) => typeof m[x] === 'function')) {
        const appeler = (jeton?: string) => {
          const headers = new Headers({ 'content-type': 'application/json' });
          if (jeton) headers.set('cookie', `${SESSION_COOKIE}=${jeton}`);
          const body = methode === 'GET' ? undefined : '{}';
          jetonCourant = jeton;
          return (m[methode] as (r: Request, c: unknown) => Promise<Response>)(new Request(`http://localhost${t.chemin}`, { method: methode, headers, body }), { params: t.params });
        };
        expect((await appeler(prospecteur)).status, `${methode} avec la session d'un prospecteur`).toBe(403);
        expect((await appeler()).status, `${methode} sans session`).toBe(401);
      }
    });
  }

  it('la session de l’admin n’est jamais refusée par la garde (vérifié sur les routes en lecture sans effet de bord)', async () => {
    for (const chemin of ['/api/agence/finances', '/api/agence/equipe', '/api/comptes']) {
      const t = toutes.find((x) => x.chemin === chemin)!;
      const m = await MODULES[t.fichier]();
      const res = await (m.GET as (r: Request) => Promise<Response>)(new Request(`http://localhost${chemin}`, { headers: { cookie: `${SESSION_COOKIE}=${admin}` } }));
      expect(res.status, chemin).toBe(200);
    }
  });
});

describe('la liste blanche du prospecteur ne contient que des routes qui existent', () => {
  it('chaque entrée correspond à au moins une route', () => {
    for (const a of API_PROSPECTION) {
      expect(toutes.some((t) => t.chemin === a || t.chemin.startsWith(`${a}/`)), a).toBe(true);
    }
  });
});
