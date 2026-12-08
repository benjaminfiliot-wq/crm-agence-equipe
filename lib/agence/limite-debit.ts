/**
 * Limite de débit en mémoire (fenêtre glissante), pour les routes ouvertes à un jeton (demandes du site).
 * Pure et testable : l'horloge est un paramètre. Une table qui grossit est purgée, sans jamais oublier une fenêtre en cours.
 * Une seule instance du CRM tourne : la mémoire du processus suffit, rien n'est écrit sur disque.
 */
export type ResultatLimite = { ok: true } | { ok: false; reessayerDansMs: number };

export function creerLimiteur(max: number, fenetreMs: number) {
  const appels = new Map<string, number[]>();
  return {
    /** Compte un appel pour `cle` ; refuse s'il y en a déjà `max` dans la fenêtre. Un appel refusé n'est pas compté. */
    essayer(cle: string, maintenant = Date.now()): ResultatLimite {
      const depuis = maintenant - fenetreMs;
      const liste = (appels.get(cle) ?? []).filter((t) => t > depuis);
      if (liste.length >= max) {
        appels.set(cle, liste);
        return { ok: false, reessayerDansMs: Math.max(1, liste[0] + fenetreMs - maintenant) };
      }
      liste.push(maintenant);
      appels.set(cle, liste);
      if (appels.size > 2000) for (const [k, v] of appels) if (!v.some((t) => t > depuis)) appels.delete(k);
      return { ok: true };
    },
    reinitialiser() {
      appels.clear();
    },
  };
}
