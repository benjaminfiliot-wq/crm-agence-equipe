import { FinancesAgence } from '@/components/agence/FinancesAgence';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Finances de l'agence : paiements, abonnements, coûts et marges, en euros. Réservé à l'admin (middleware, puis
 * route d'API). L'ancien écran de FounderOS (processeurs de paiement, relevés, dépenses en dollars) est retiré.
 */
export default function FinancesPage() {
  return <FinancesAgence />;
}
