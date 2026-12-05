import { requireUser } from '@/lib/auth';

import { WatchlistClient } from './watchlist-client';

export default async function WatchlistPage() {
  await requireUser('/watchlist');

  return <WatchlistClient />;
}
