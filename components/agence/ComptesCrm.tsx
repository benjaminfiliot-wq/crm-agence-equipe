import { listerComptes, comptesDbPath } from '@/lib/comptes';
import { ROLES_LABELS } from '@/lib/agence/droits';
import { dateCourte } from '@/lib/agence/referentiel';
import { ReinitialiserCompte } from './ReinitialiserCompte';

/**
 * Réglages → Sécurité : les comptes du CRM. Liste sans aucun
 * hachage ; réinitialisation par l'admin (mot de passe temporaire montré une
 * fois, changement imposé). Les comptes initiaux se créent par `npm run comptes:init`.
 */
export function ComptesCrm() {
  const comptes = listerComptes();
  return (
    <div id="comptes" className="text-[12.5px]">
      {comptes.length === 0 ? (
        <p className="text-os-dim">
          Aucun compte : FounderOS reste ouvert sur cette machine seulement. Créez les comptes de l’équipe (un admin, des prospecteurs « Prospection et
          RDV ») avec <span className="font-mono">npm run comptes:init</span> ; les mots de passe initiaux sont écrits hors du dépôt.
        </p>
      ) : (
        <table className="w-full">
          <thead>
            <tr className="text-left text-os-dim">
              <th className="py-1.5 font-normal">Identifiant</th>
              <th className="py-1.5 font-normal">Nom</th>
              <th className="py-1.5 font-normal">Rôle</th>
              <th className="py-1.5 font-normal">Mot de passe</th>
              <th className="py-1.5 font-normal">Créé le</th>
              <th className="py-1.5 font-normal" />
            </tr>
          </thead>
          <tbody>
            {comptes.map((c) => (
              <tr key={c.identifiant} className="border-t border-os-border">
                <td className="py-1.5 font-mono">{c.identifiant}</td>
                <td className="py-1.5">{c.nom}</td>
                <td className="py-1.5">{ROLES_LABELS[c.role]}</td>
                <td className="py-1.5">{c.doitChanger ? 'initial, à changer' : 'personnel'}</td>
                <td className="py-1.5">{dateCourte(c.creeLe)}</td>
                <td className="py-1.5 text-right">
                  <ReinitialiserCompte identifiant={c.identifiant} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-2 text-[11px] text-os-dim">Base des comptes : {comptesDbPath().split(/[\\/]/).slice(-2).join('/')} (hors dépôt, ignorée par git).</p>
    </div>
  );
}
