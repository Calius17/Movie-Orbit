import { requireUser } from '@/lib/auth';

import { RoomsClient } from './rooms-client';

export default async function RoomsPage() {
  await requireUser('/rooms');

  return <RoomsClient />;
}
