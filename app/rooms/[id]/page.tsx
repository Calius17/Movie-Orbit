import Link from 'next/link';

import { getProfile } from '@/lib/auth';
import { PageShell } from '@/components/page-shell';
import { Card, CardContent } from '@/components/ui/card';
import { createClient } from '@/lib/supabase/server';

import { RoomDetailClient } from './room-detail-client';

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function RoomDetailPage({ params }: PageProps) {
  const { id: roomId } = await params;
  const auth = await getProfile();

  if (!auth) {
    return (
      <PageShell
        eyebrow="Watch Party"
        title="Sign in to join this room."
        description="Watch party rooms are shared with signed-in members."
      >
        <Card className="border-white/10 bg-slate-950/85 text-white">
          <CardContent className="space-y-4 p-6">
            <p className="text-sm leading-7 text-slate-300">
              You need an account to view this room and vote on nominations.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`}
                className="inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/5 px-4 text-sm text-white transition hover:bg-white/10"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className="inline-flex h-10 items-center justify-center rounded-full bg-white px-4 text-sm font-medium text-slate-950 transition hover:bg-slate-100"
              >
                Sign up
              </Link>
            </div>
          </CardContent>
        </Card>
      </PageShell>
    );
  }

  const supabase = await createClient();

  const { data: room, error } = await supabase
    .from('watch_rooms')
    .select('id, code, name, host_id, status, created_at')
    .eq('id', roomId)
    .maybeSingle();

  // RLS means a non-member cannot select the room. Treat "not found" as no access.
  if (error || !room) {
    return (
      <PageShell
        eyebrow="Watch Party"
        title="You don't have access to this room."
        description="Rooms are only visible to members. Ask the host for the 6-character code to join."
      >
        <Card className="border-white/10 bg-slate-950/85 text-white">
          <CardContent className="space-y-4 p-6">
            <p className="text-sm leading-7 text-slate-300">
              If you have a code, you can join from the Watch Party page. Once you join, this room will open normally.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/rooms"
                className="inline-flex h-10 items-center justify-center rounded-full bg-white px-4 text-sm font-medium text-slate-950 transition hover:bg-slate-100"
              >
                Go to Watch Party
              </Link>
              <Link
                href="/browse"
                className="inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/5 px-4 text-sm text-white transition hover:bg-white/10"
              >
                Browse movies
              </Link>
            </div>
          </CardContent>
        </Card>
      </PageShell>
    );
  }

  return (
    <RoomDetailClient
      roomId={room.id}
      initialRoom={room}
      currentUserId={auth.user.id}
      currentUserName={auth.sessionProfile.displayName}
    />
  );
}
