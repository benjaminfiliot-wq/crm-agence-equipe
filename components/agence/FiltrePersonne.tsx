import { Pressable } from '@/components/legacy';
import { equipeAffichee } from '@/lib/agence/page';
import { utilisateurCourant } from '@/lib/agence/session';

/**
 * Filtre « par personne » de l'admin (M3 §1) : toute l'équipe, ou une personne. Les autres rôles ne le voient pas :
 * leur page est déjà bornée à eux côté serveur (lib/agence/perimetre.ts), le lien ne leur donnerait rien.
 * Les autres paramètres de l'adresse (vue, statut…) sont conservés.
 */
export function FiltrePersonne({
  chemin, courante, params = {},
}: {
  chemin: string;
  courante: string | null;
  params?: Record<string, string | string[] | undefined>;
}) {
  const u = utilisateurCourant();
  if (!u || u.role !== 'admin') return null;
  const lien = (p: string | null) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (k !== 'personne' && typeof v === 'string') q.set(k, v);
    if (p) q.set('personne', p);
    const s = q.toString();
    return s ? `${chemin}?${s}` : chemin;
  };
  return (
    <div className="l-ag-actions" role="group" aria-label="Filtrer par personne" style={{ padding: '0 0 10px' }}>
      <Pressable tone={courante ? 'secondary' : 'primary'} href={lien(null)}>Toute l’équipe</Pressable>
      {equipeAffichee().map((p) => (
        <Pressable key={p.identifiant} tone={p.identifiant === courante ? 'primary' : 'secondary'} href={lien(p.identifiant)}>
          {p.nom}
        </Pressable>
      ))}
    </div>
  );
}
