import { resolveCred } from '@/lib/creds';
import { clientKey } from '@/lib/auth';
import { ok } from '@/lib/agence/api';
import { enregistrerDemande } from '@/lib/agence/automatisations';
import { jetonPresente, jetonValide } from '@/lib/agence/jeton';
import { DemandeSiteSchema, MAX_OCTETS, limiteGlobale, limiteClient } from '@/lib/agence/demande-site';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Demande « Entreprise » envoyée par le site : POST /api/agence/demandes.
 *
 * Route OUVERTE au middleware (aucune session : c'est une machine qui l'appelle) mais fermée par un jeton partagé,
 * `CRM_JETON_DEMANDES` (hors dépôt, au moins 16 caractères), présenté en `Authorization: Bearer <jeton>`. À appeler depuis le
 * SERVEUR du site, jamais depuis le navigateur. Contrat complet : docs/API-DEMANDES.md.
 *
 *   503  jeton non configuré (honnête : la route est fermée tant qu'il n'existe pas)
 *   429  trop d'appels (limite par client puis globale), avec `Retry-After`
 *   401  jeton absent ou faux      413  corps trop gros      415  pas du JSON
 *   400  champ inattendu, manquant ou invalide (les chemins fautifs, jamais les valeurs)
 *   201  demande enregistrée : entreprise, contact et opportunité (étape « Qualification », admin), alerte dans « Aujourd'hui »
 */

export async function POST(req: Request) {
  const attendu = resolveCred('CRM_JETON_DEMANDES', []);
  if (!attendu) return ok({ error: 'Réception des demandes non configurée : CRM_JETON_DEMANDES est absent' }, 503);

  const limites = [limiteClient.essayer(clientKey(req)), limiteGlobale.essayer('global')];
  const refus = limites.find((l) => !l.ok);
  if (refus && !refus.ok) {
    const r = ok({ error: 'trop de demandes, réessayez plus tard' }, 429);
    r.headers.set('retry-after', String(Math.ceil(refus.reessayerDansMs / 1000)));
    return r;
  }

  if (!jetonValide(attendu, jetonPresente(req))) return ok({ error: 'jeton absent ou invalide' }, 401);
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return ok({ error: 'corps JSON attendu (Content-Type: application/json)' }, 415);

  const texte = await req.text();
  if (Buffer.byteLength(texte, 'utf8') > MAX_OCTETS) return ok({ error: `corps trop gros (${MAX_OCTETS} octets au plus)` }, 413);
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch {
    return ok({ error: 'JSON invalide' }, 400);
  }
  const parse = DemandeSiteSchema.safeParse(brut);
  if (!parse.success) {
    return ok({ error: 'requête invalide', details: parse.error.issues.map((i) => `${i.path.join('.') || '(corps)'} : ${i.code === 'unrecognized_keys' ? 'champ inattendu' : i.message}`) }, 400);
  }
  const bilan = enregistrerDemande(parse.data);
  return ok({ ok: true, ...bilan }, 201);
}
