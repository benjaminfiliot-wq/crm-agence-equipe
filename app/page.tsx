import { Aujourdhui } from '@/components/agence/Aujourdhui';

// « Aujourd'hui » : le centre de commande de FounderOS recentré sur l'agence
//. La console d'origine reste dans components/Home6Console.tsx.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function HomePage() {
  return <Aujourdhui />;
}
