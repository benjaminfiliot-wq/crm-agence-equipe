/** Ce que le site peut envoyer (M5 §2) : un schéma strict, des limites de débit. Hors du fichier de route (Next n'y tolère que les méthodes HTTP). */
import { z } from 'zod';
import { creerLimiteur } from './limite-debit';

export const MAX_OCTETS = 8_192;

/** Chaîne vide = champ absent. */
const optionnel = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);

export const DemandeSiteSchema = z
  .object({
    entreprise: z.string().trim().min(1).max(200),
    prenom: optionnel(120),
    nom: z.string().trim().min(1).max(120),
    fonction: optionnel(120),
    email: z.string().trim().toLowerCase().email().max(200),
    telephone: optionnel(40),
    niche: optionnel(120),
    taille: optionnel(60),
    ville: optionnel(120),
    site: optionnel(300),
    message: optionnel(2000),
    origine: optionnel(80),
  })
  .strict();

export const limiteClient = creerLimiteur(10, 60_000);
export const limiteGlobale = creerLimiteur(120, 3_600_000);
/** Pour les tests. */
export const reinitialiserLimites = () => { limiteClient.reinitialiser(); limiteGlobale.reinitialiser(); };

