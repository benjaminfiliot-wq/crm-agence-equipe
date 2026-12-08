'use client';

import { Pressable } from '@/components/legacy';
import { ETAPES_LIVRAISON, ETAPES_LIVRAISON_LABELS, type EtapeLivraison } from '@/lib/agence/referentiel';
import { useEnvoi } from './useEnvoi';

/** Étape d'un projet de livraison, modifiable en place (admin). Chaque changement laisse une ligne dans le journal des étapes. */
export function ChampEtapeProjet({ id, etape }: { id: string; etape: EtapeLivraison }) {
  const { envoyer, occupe, erreur } = useEnvoi();
  return (
    <span>
      <select
        aria-label="Étape du projet"
        className="l-select"
        style={{ height: 28, fontSize: 11.5 }}
        defaultValue={etape}
        disabled={occupe}
        onChange={(e) => envoyer('/api/agence/projets', 'PATCH', { id, etape: e.target.value })}
      >
        {ETAPES_LIVRAISON.map((k) => (
          <option key={k} value={k}>
            {ETAPES_LIVRAISON_LABELS[k]}
          </option>
        ))}
      </select>
      {erreur && <span className="l-login-error"> {erreur}</span>}
    </span>
  );
}

/** Bloque (avec son motif) ou débloque un projet (admin). */
export function BoutonBlocage({ id, bloque }: { id: string; bloque: boolean }) {
  const { envoyer, occupe, erreur } = useEnvoi();
  const basculer = async () => {
    if (bloque) return void (await envoyer('/api/agence/projets', 'PATCH', { id, bloque: false }));
    const motif = window.prompt('Motif du blocage (obligatoire)');
    if (motif?.trim()) await envoyer('/api/agence/projets', 'PATCH', { id, bloque: true, motifBlocage: motif.trim() });
  };
  return (
    <span className="l-ag-actions">
      <Pressable disabled={occupe} onClick={basculer}>{bloque ? 'Débloquer' : 'Bloquer'}</Pressable>
      {erreur && <span className="l-login-error">{erreur}</span>}
    </span>
  );
}

/** Coche ou décoche un jalon (admin). */
export function BoutonJalon({ id, fait }: { id: string; fait: boolean }) {
  const { envoyer, occupe, erreur } = useEnvoi();
  return (
    <span className="l-ag-actions">
      <Pressable disabled={occupe} onClick={() => envoyer('/api/agence/projets/jalons', 'PATCH', { id, fait: !fait })}>{fait ? 'Rouvrir' : 'Marquer fait'}</Pressable>
      {erreur && <span className="l-login-error">{erreur}</span>}
    </span>
  );
}

/** Marque une tâche de suivi comme faite. */
export function BoutonTache({ id }: { id: string }) {
  const { envoyer, occupe, erreur } = useEnvoi();
  return (
    <span className="l-ag-actions">
      <Pressable disabled={occupe} onClick={() => envoyer('/api/agence/taches', 'PATCH', { id, faite: true })}>Fait</Pressable>
      {erreur && <span className="l-login-error">{erreur}</span>}
    </span>
  );
}
