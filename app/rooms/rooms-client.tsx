'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { DoorOpen, Loader2, Plus, Users } from 'lucide-react';

import { PageShell } from '@/components/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';

type RoomListItem = {
  id: string;
  code: string;
  name: string;
  host_id: string;
  status: 'open' | 'closed';
  created_at: string;
  joined_at: string;
  memberCount: number;
};

function formatJoinedAt(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
  }).format(new Date(value));
}

function friendlyRoomError(message: string) {
  const lower = message.toLowerCase();
  if (lower.includes('room not found') || lower.includes('closed')) {
    return 'No open room matches that code. Check the 6-character code and try again.';
  }
  if (lower.includes('not authenticated')) {
    return 'Please sign in again to continue.';
  }
  return message || 'Something went wrong. Please try again.';
}

export function RoomsClient() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [rooms, setRooms] = useState<RoomListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roomName, setRoomName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchRooms = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError('You need to be signed in to view your rooms.');
      setRooms([]);
      setLoading(false);
      return;
    }

    const { data: memberships, error: membershipError } = await supabase
      .from('room_members')
      .select('room_id, joined_at')
      .eq('user_id', user.id)
      .order('joined_at', { ascending: false });

    if (membershipError) {
      setError('Could not load your rooms. Please try again.');
      setLoading(false);
      return;
    }

    const roomIds = (memberships ?? []).map((m) => m.room_id);
    if (roomIds.length === 0) {
      setRooms([]);
      setLoading(false);
      return;
    }

    const [{ data: roomRows, error: roomsError }, { data: memberRows, error: countError }] =
      await Promise.all([
        supabase
          .from('watch_rooms')
          .select('id, code, name, host_id, status, created_at')
          .in('id', roomIds),
        supabase.from('room_members').select('room_id').in('room_id', roomIds),
      ]);

    if (roomsError || countError) {
      setError('Could not load room details. Please try again.');
      setLoading(false);
      return;
    }

    const counts = new Map<string, number>();
    (memberRows ?? []).forEach((row) => {
      counts.set(row.room_id, (counts.get(row.room_id) ?? 0) + 1);
    });

    const roomById = new Map((roomRows ?? []).map((room) => [room.id, room]));
    const joinedAtById = new Map((memberships ?? []).map((m) => [m.room_id, m.joined_at]));

    const items: RoomListItem[] = roomIds.flatMap((id) => {
      const room = roomById.get(id);
      if (!room) return [];
      return [
        {
          ...room,
          joined_at: joinedAtById.get(id) ?? room.created_at,
          memberCount: counts.get(id) ?? 0,
        },
      ];
    });

    setRooms(items);
    setError(null);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    let active = true;
    void (async () => {
      await fetchRooms();
      if (!active) return;
    })();
    return () => {
      active = false;
    };
  }, [fetchRooms]);

  async function handleRefresh() {
    setLoading(true);
    setError(null);
    await fetchRooms();
  }

  async function handleCreate() {
    const name = roomName.trim();
    if (!name) {
      setFormError('Give your room a name so friends know what it is.');
      return;
    }
    if (name.length > 80) {
      setFormError('Room name should be 80 characters or less.');
      return;
    }

    setCreating(true);
    setFormError(null);

    const { data, error: rpcError } = await supabase.rpc('create_room', {
      room_name: name,
    });

    setCreating(false);

    if (rpcError || !data) {
      setFormError(friendlyRoomError(rpcError?.message ?? 'Could not create room.'));
      return;
    }

    setRoomName('');
    router.push(`/rooms/${data.id}`);
    router.refresh();
  }

  async function handleJoin() {
    const code = joinCode.trim();
    if (!code) {
      setFormError('Enter a room code to join.');
      return;
    }
    if (!/^[A-Za-z0-9]{6}$/.test(code)) {
      setFormError('Room codes are 6 letters or numbers.');
      return;
    }

    setJoining(true);
    setFormError(null);

    const { data, error: rpcError } = await supabase.rpc('join_room', {
      room_code: code,
    });

    setJoining(false);

    if (rpcError || !data) {
      setFormError(friendlyRoomError(rpcError?.message ?? 'Could not join room.'));
      return;
    }

    setJoinCode('');
    router.push(`/rooms/${data.id}`);
    router.refresh();
  }

  return (
    <PageShell
      eyebrow="Watch Party"
      title="Pick a movie together, in real time."
      description="Create a room, share the code, nominate movies, and vote. The winner is decided by the group."
    >
      <div className="grid gap-6 xl:grid-cols-[0.95fr,1.05fr]">
        <div className="space-y-4">
          <Card className="border-white/10 bg-slate-950/85 text-white">
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Create a room</p>
                  <p className="text-xs text-slate-400">
                    You&apos;ll get a 6-character code to share.
                  </p>
                </div>
                <Badge variant="accent">
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  New room
                </Badge>
              </div>

              <label className="block space-y-2">
                <span className="text-xs uppercase tracking-[0.18em] text-slate-400">
                  Room name
                </span>
                <Input
                  value={roomName}
                  onChange={(event) => setRoomName(event.target.value)}
                  placeholder="Friday movie night"
                  maxLength={80}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void handleCreate();
                    }
                  }}
                />
              </label>

              <Button type="button" variant="accent" onClick={() => void handleCreate()} disabled={creating}>
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {creating ? 'Creating...' : 'Create room'}
              </Button>
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-slate-950/85 text-white">
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Join with a code</p>
                  <p className="text-xs text-slate-400">
                    Ask the host for their 6-character room code.
                  </p>
                </div>
                <Users className="h-4 w-4 text-cyan-300" />
              </div>

              <label className="block space-y-2">
                <span className="text-xs uppercase tracking-[0.18em] text-slate-400">
                  Room code
                </span>
                <Input
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                  placeholder="ABC123"
                  maxLength={6}
                  className="uppercase tracking-[0.2em]"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void handleJoin();
                    }
                  }}
                />
              </label>

              <Button type="button" variant="outline" onClick={() => void handleJoin()} disabled={joining}>
                {joining ? <Loader2 className="h-4 w-4 animate-spin" /> : <DoorOpen className="h-4 w-4" />}
                {joining ? 'Joining...' : 'Join room'}
              </Button>

              {formError ? (
                <p className="rounded-2xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
                  {formError}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="border-white/10 bg-slate-950/85 text-white">
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Your rooms</p>
                  <p className="mt-1 text-sm text-slate-300">Rooms you created or joined.</p>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => void handleRefresh()} disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Refresh'}
                </Button>
              </div>

              {loading ? (
                <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading your rooms...
                </div>
              ) : error ? (
                <div className="space-y-3 rounded-2xl border border-rose-400/20 bg-rose-500/10 p-4">
                  <p className="text-sm text-rose-100">{error}</p>
                  <Button type="button" variant="secondary" size="sm" onClick={() => void handleRefresh()}>
                    Try again
                  </Button>
                </div>
              ) : rooms.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 bg-white/5 p-5 text-sm text-slate-300">
                  <p className="font-medium text-white">No rooms yet</p>
                  <p className="mt-1 text-slate-400">
                    Create a room to host a movie night, or join one with a code from a friend.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {rooms.map((room) => (
                    <Link
                      key={room.id}
                      href={`/rooms/${room.id}`}
                      className="block rounded-2xl border border-white/10 bg-white/5 p-4 transition hover:border-cyan-400/30 hover:bg-white/[0.07]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{room.name}</p>
                          <p className="mt-1 text-xs text-slate-400">
                            Code <span className="font-mono tracking-[0.18em] text-slate-200">{room.code}</span>
                            <span className="mx-2 text-slate-600">•</span>
                            {room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">Joined {formatJoinedAt(room.joined_at)}</p>
                        </div>
                        <Badge variant={room.status === 'open' ? 'success' : 'secondary'}>
                          {room.status === 'open' ? 'Open' : 'Closed'}
                        </Badge>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </PageShell>
  );
}
