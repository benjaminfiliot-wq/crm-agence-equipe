'use client';

import { useEnvoi } from './useEnvoi';

/**
 * Réattribution d'une entreprise (ou d'un contact) à une autre personne : réservée à l'admin (route
 * /api/agence/attributions). Réattribuer une entreprise emmène tous ses contacts.
 */
export function ChampAttribution({
  objet, id, actuel, equipe,
}: {
  objet: 'entreprise' | 'contact' | 'opportunite';
  id: string;
  actuel: string | null;
  equipe: { identifiant: string; nom: string }[];
}) {
  const { envoyer, occupe, erreur } = useEnvoi();
  return (
    <span>
      <select
        aria-label="Attribuer à"
        className="l-select"
        style={{ height: 28, fontSize: 11.5 }}
        defaultValue={actuel ?? ''}
        disabled={occupe}
        onChange={(e) => {
          if (e.target.value) void envoyer('/api/agence/attributions', 'POST', { objet, ids: [id], proprietaire: e.target.value });
        }}
      >
        {!actuel && <option value="">Non attribuée</option>}
        {equipe.map((p) => (
          <option key={p.identifiant} value={p.identifiant}>
            {p.nom}
          </option>
        ))}
      </select>
      {erreur && <span className="l-login-error"> {erreur}</span>}
    </span>
  );
}
