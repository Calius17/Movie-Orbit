'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Loader2,
  Lock,
  Search,
  Trash2,
  Trophy,
  Vote,
} from 'lucide-react';

import { MovieAvailability } from '@/components/movie-availability';
import { PageShell } from '@/components/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';
import type { WatchlistItemDto } from '@/lib/watchlist';

type Room = {
  id: string;
  code: string;
  name: string;
  host_id: string;
  status: 'open' | 'closed';
  created_at: string;
};

type Member = {
  user_id: string;
  display_name: string | null;
  joined_at: string;
};

type Nomination = {
  id: string;
  room_id: string;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  nominated_by: string;
  created_at: string;
};

type RoomVote = {
  room_id: string;
  user_id: string;
  nomination_id: string;
  created_at: string;
};

type SearchResult = {
  id: number;
  title: string;
  releaseDate: string;
  rating: number;
  posterPath: string | null;
  overview: string;
};

type Props = {
  roomId: string;
  initialRoom: Room;
  currentUserId: string;
  currentUserName: string;
};

function posterUrl(path: string | null, size: 'w185' | 'w342' = 'w342') {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
}

function displayName(member: Member, currentUserId: string) {
  if (member.user_id === currentUserId) return 'You';
  return member.display_name?.trim() || 'Member';
}

function nominationName(nomination: Nomination, members: Member[], currentUserId: string) {
  if (nomination.nominated_by === currentUserId) return 'You';
  const member = members.find((m) => m.user_id === nomination.nominated_by);
  return member?.display_name?.trim() || 'A member';
}

function friendlyNominationError(message: string) {
  const lower = message.toLowerCase();
  if (lower.includes('duplicate') || lower.includes('unique') || lower.includes('23505')) {
    return 'That movie has already been nominated in this room.';
  }
  if (lower.includes('row-level security') || lower.includes('violates')) {
    return 'You can only nominate while the room is open and you are a member.';
  }
  return message || 'Could not nominate this movie.';
}

export function RoomDetailClient({
  roomId,
  initialRoom,
  currentUserId,
  currentUserName,
}: Props) {
  const [supabase] = useState(() => createClient());
  const [room, setRoom] = useState<Room>(initialRoom);
  const [members, setMembers] = useState<Member[]>([]);
  const [nominations, setNominations] = useState<Nomination[]>([]);
  const [votes, setVotes] = useState<RoomVote[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [live, setLive] = useState(false);

  const [watchlist, setWatchlist] = useState<WatchlistItemDto[]>([]);
  const [watchlistLoading, setWatchlistLoading] = useState(false);
  const [watchlistLoaded, setWatchlistLoaded] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [actionMessage, setActionMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busyNominationId, setBusyNominationId] = useState<string | null>(null);
  const [busyTmdbId, setBusyTmdbId] = useState<number | null>(null);
  const [closing, setClosing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nominateTab, setNominateTab] = useState<'watchlist' | 'search'>('watchlist');

  const isHost = room.host_id === currentUserId;
  const isClosed = room.status === 'closed';
  const channelStatusRef = useRef<string>('INIT');

  const loadRoomData = useCallback(async () => {
    const [roomRes, membersRes, nominationsRes, votesRes] = await Promise.all([
      supabase
        .from('watch_rooms')
        .select('id, code, name, host_id, status, created_at')
        .eq('id', roomId)
        .maybeSingle(),
      supabase
        .from('room_members')
        .select('user_id, display_name, joined_at')
        .eq('room_id', roomId)
        .order('joined_at', { ascending: true }),
      supabase
        .from('room_nominations')
        .select('id, room_id, tmdb_id, title, poster_path, nominated_by, created_at')
        .eq('room_id', roomId)
        .order('created_at', { ascending: true }),
      supabase
        .from('room_votes')
        .select('room_id, user_id, nomination_id, created_at')
        .eq('room_id', roomId),
    ]);

    if (roomRes.error || !roomRes.data) {
      setLoadError('This room could not be loaded. You may have lost access.');
      setLoading(false);
      return;
    }

    // Members/nominations/votes errors are surfaced softly; room is the source of truth.
    if (membersRes.error || nominationsRes.error || votesRes.error) {
      setLoadError('Some room data could not be loaded. Try refreshing.');
    } else {
      setLoadError(null);
    }

    setRoom(roomRes.data);
    setMembers((membersRes.data ?? []) as Member[]);
    setNominations((nominationsRes.data ?? []) as Nomination[]);
    setVotes((votesRes.data ?? []) as RoomVote[]);
    setLoading(false);
  }, [roomId, supabase]);

  useEffect(() => {
    void loadRoomData();
  }, [loadRoomData]);

  // Realtime subscription + polling fallback.
  useEffect(() => {
    const channel = supabase
      .channel(`room-${roomId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_votes', filter: `room_id=eq.${roomId}` },
        () => {
          void loadRoomData();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_nominations', filter: `room_id=eq.${roomId}` },
        () => {
          void loadRoomData();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_members', filter: `room_id=eq.${roomId}` },
        () => {
          void loadRoomData();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'watch_rooms', filter: `id=eq.${roomId}` },
        () => {
          void loadRoomData();
        },
      )
      .subscribe((status) => {
        channelStatusRef.current = status;
        setLive(status === 'SUBSCRIBED');
      });

    const poll = window.setInterval(() => {
      if (channelStatusRef.current !== 'SUBSCRIBED') {
        void loadRoomData();
      }
    }, 4000);

    return () => {
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [loadRoomData, roomId, supabase]);

  const loadWatchlist = useCallback(async () => {
    if (watchlistLoaded || watchlistLoading) return;
    setWatchlistLoading(true);
    try {
      const response = await fetch('/api/watchlist', { cache: 'no-store' });
      const payload = (await response.json()) as { items?: WatchlistItemDto[]; error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? 'Could not load your watchlist.');
      }
      setWatchlist(payload.items ?? []);
      setWatchlistLoaded(true);
    } catch (err) {
      setActionMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not load your watchlist.',
      });
    } finally {
      setWatchlistLoading(false);
    }
  }, [watchlistLoaded, watchlistLoading]);

  useEffect(() => {
    if (nominateTab === 'watchlist') {
      void loadWatchlist();
    }
  }, [nominateTab, loadWatchlist]);

  const voteCountByNomination = useMemo(() => {
    const counts = new Map<string, number>();
    for (const vote of votes) {
      counts.set(vote.nomination_id, (counts.get(vote.nomination_id) ?? 0) + 1);
    }
    return counts;
  }, [votes]);

  const myVote = useMemo(
    () => votes.find((v) => v.user_id === currentUserId) ?? null,
    [votes, currentUserId],
  );

  const totalVotes = votes.length;
  const maxVotes = Math.max(1, ...nominations.map((n) => voteCountByNomination.get(n.id) ?? 0));

  const sortedNominations = useMemo(() => {
    return [...nominations].sort((a, b) => {
      const diff = (voteCountByNomination.get(b.id) ?? 0) - (voteCountByNomination.get(a.id) ?? 0);
      if (diff !== 0) return diff;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });
  }, [nominations, voteCountByNomination]);

  const winner = useMemo(() => {
    if (!isClosed || nominations.length === 0) return null;
    let best: Nomination | null = null;
    let bestVotes = -1;
    for (const n of nominations) {
      const count = voteCountByNomination.get(n.id) ?? 0;
      const isBetter =
        count > bestVotes ||
        (count === bestVotes &&
          best !== null &&
          new Date(n.created_at).getTime() < new Date(best.created_at).getTime());
      if (best === null || isBetter) {
        best = n;
        bestVotes = count;
      }
    }
    return best ? { nomination: best, votes: Math.max(0, bestVotes) } : null;
  }, [isClosed, nominations, voteCountByNomination]);

  function setMessage(tone: 'ok' | 'err', text: string) {
    setActionMessage({ tone, text });
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setMessage('err', 'Could not copy the code. You can still copy it manually.');
    }
  }

  async function nominateMovie(movie: { tmdbId: number; title: string; posterPath: string | null }) {
    if (isClosed) {
      setMessage('err', 'This room is closed. Nominations are no longer allowed.');
      return;
    }

    setBusyTmdbId(movie.tmdbId);
    setActionMessage(null);

    const { error } = await supabase.from('room_nominations').insert({
      room_id: roomId,
      tmdb_id: movie.tmdbId,
      title: movie.title,
      poster_path: movie.posterPath,
      nominated_by: currentUserId,
    });

    setBusyTmdbId(null);

    if (error) {
      setMessage('err', friendlyNominationError(error.message));
      return;
    }

    setMessage('ok', `"${movie.title}" nominated.`);
    await loadRoomData();
  }

  async function handleRemoveNomination(nomination: Nomination) {
    if (isClosed) {
      setMessage('err', 'This room is closed. Nominations can no longer be changed.');
      return;
    }

    setBusyNominationId(nomination.id);
    setActionMessage(null);

    const { error } = await supabase
      .from('room_nominations')
      .delete()
      .eq('id', nomination.id)
      .eq('nominated_by', currentUserId);

    setBusyNominationId(null);

    if (error) {
      setMessage('err', 'Could not remove that nomination.');
      return;
    }

    setMessage('ok', 'Nomination removed.');
    await loadRoomData();
  }

  async function handleVote(nominationId: string) {
    if (isClosed) {
      setMessage('err', 'Voting is closed for this room.');
      return;
    }

    setBusyNominationId(nominationId);
    setActionMessage(null);

    // Upsert on (room_id, user_id) so changing vote is a single operation.
    const { error } = await supabase.from('room_votes').upsert(
      {
        room_id: roomId,
        user_id: currentUserId,
        nomination_id: nominationId,
      },
      { onConflict: 'room_id,user_id' },
    );

    setBusyNominationId(null);

    if (error) {
      const lower = error.message.toLowerCase();
      if (lower.includes('row-level security') || lower.includes('violates')) {
        setMessage('err', 'Voting is not allowed right now. The room may be closed.');
      } else {
        setMessage('err', 'Could not record your vote. Please try again.');
      }
      return;
    }

    await loadRoomData();
  }

  async function handleCloseVoting() {
    if (!isHost || isClosed) return;
    const confirmed = window.confirm(
      'Close voting for this room? No one will be able to nominate or vote after this.',
    );
    if (!confirmed) return;

    setClosing(true);
    setActionMessage(null);

    const { error } = await supabase
      .from('watch_rooms')
      .update({ status: 'closed' })
      .eq('id', roomId)
      .eq('host_id', currentUserId);

    setClosing(false);

    if (error) {
      setMessage('err', 'Could not close voting. Please try again.');
      return;
    }

    setMessage('ok', 'Voting is closed. The winner is locked in.');
    await loadRoomData();
  }

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchQuery.trim();
    if (!query) {
      setSearchResults([]);
      setSearchError(null);
      return;
    }

    setSearching(true);
    setSearchError(null);
    try {
      const response = await fetch(`/api/tmdb/search?q=${encodeURIComponent(query)}`, {
        cache: 'no-store',
      });
      const payload = (await response.json()) as { results?: SearchResult[]; error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? 'Search failed.');
      }
      setSearchResults(payload.results ?? []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed.');
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  const nominatedTmdbIds = useMemo(() => new Set(nominations.map((n) => n.tmdb_id)), [nominations]);

  return (
    <PageShell
      eyebrow="Watch Party"
      title={room.name}
      description="Nominate movies and vote together. Updates show up live for everyone in the room."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isClosed ? 'secondary' : 'success'}>{isClosed ? 'Closed' : 'Open'}</Badge>
          <Badge variant={live ? 'accent' : 'secondary'}>{live ? 'Live' : 'Syncing'}</Badge>
        </div>
      }
    >
      {loadError ? (
        <div className="rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
          {loadError}
        </div>
      ) : null}

      {actionMessage ? (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm ${
            actionMessage.tone === 'ok'
              ? 'border-emerald-400/20 bg-emerald-500/10 text-emerald-100'
              : 'border-rose-400/20 bg-rose-500/10 text-rose-100'
          }`}
        >
          {actionMessage.text}
        </div>
      ) : null}

      {isClosed && winner ? (
        <Card className="overflow-hidden border-amber-300/20 bg-gradient-to-r from-amber-500/10 via-slate-950/90 to-slate-950/90 text-white">
          <CardContent className="grid gap-5 p-5 md:grid-cols-[auto,1fr] md:items-center">
            <div className="relative h-44 w-28 overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
              {posterUrl(winner.nomination.poster_path, 'w342') ? (
                <Image
                  src={posterUrl(winner.nomination.poster_path, 'w342')!}
                  alt={winner.nomination.title}
                  fill
                  unoptimized
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-400">No poster</div>
              )}
            </div>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="accent">
                  <Trophy className="mr-1 h-3.5 w-3.5" />
                  Winner
                </Badge>
                <span className="text-sm text-slate-300">
                  {winner.votes} {winner.votes === 1 ? 'vote' : 'votes'}
                </span>
              </div>
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  {winner.nomination.title}
                </h2>
                <p className="mt-1 text-sm text-slate-300">
                  Nominated by {nominationName(winner.nomination, members, currentUserId)}. Ties go to the earliest nomination.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : isClosed ? (
        <Card className="border-white/10 bg-slate-950/85 text-white">
          <CardContent className="p-5">
            <p className="flex items-center gap-2 text-sm font-medium text-white">
              <Lock className="h-4 w-4 text-slate-300" />
              Voting is closed. No nominations were made, so there is no winner yet.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[0.9fr,1.1fr]">
        <div className="space-y-4">
          <Card className="border-white/10 bg-slate-950/85 text-white">
            <CardContent className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Room code</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tracking-[0.24em] text-white">
                    {room.code}
                  </p>
                  <p className="mt-2 text-sm text-slate-400">
                    Share this code so friends can join from the Watch Party page.
                  </p>
                </div>
                <Button type="button" variant="secondary" size="sm" onClick={() => void handleCopyCode()}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-slate-300">
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
                  {members.length} {members.length === 1 ? 'member' : 'members'}
                </span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
                  {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'} cast
                </span>
              </div>

              {isHost ? (
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <p className="text-sm font-medium text-white">Host controls</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Close voting when everyone is done. This locks nominations and votes.
                  </p>
                  <div className="mt-3">
                    <Button
                      type="button"
                      variant={isClosed ? 'secondary' : 'outline'}
                      onClick={() => void handleCloseVoting()}
                      disabled={isClosed || closing}
                    >
                      {closing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                      {isClosed ? 'Voting closed' : 'Close voting'}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  {isClosed ? 'The host has closed voting.' : 'Only the host can close voting.'}
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-slate-950/85 text-white">
            <CardContent className="space-y-3 p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold">Members</p>
                <Badge variant="secondary">{members.length}</Badge>
              </div>
              {loading ? (
                <div className="flex items-center gap-2 text-sm text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading members...
                </div>
              ) : members.length === 0 ? (
                <p className="text-sm text-slate-400">No members found.</p>
              ) : (
                <ul className="space-y-2">
                  {members.map((member) => (
                    <li
                      key={member.user_id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white">
                          {(member.display_name || 'M').slice(0, 1).toUpperCase()}
                        </span>
                        <span className="truncate text-sm text-white">
                          {displayName(member, currentUserId)}
                          {member.user_id === currentUserId && member.display_name ? (
                            <span className="text-slate-400"> ({member.display_name})</span>
                          ) : null}
                        </span>
                      </div>
                      {member.user_id === room.host_id ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/10 px-2 py-1 text-[11px] font-medium text-amber-200">
                          <Crown className="h-3 w-3" />
                          Host
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-slate-950/85 text-white">
            <CardContent className="space-y-4 p-5">
              <div>
                <p className="text-sm font-semibold">Nominate a movie</p>
                <p className="text-xs text-slate-400">
                  {isClosed ? 'Nominations are closed.' : 'Pick from your watchlist or search TMDB.'}
                </p>
              </div>

              <div className="flex gap-2 rounded-full border border-white/10 bg-black/10 p-1">
                <button
                  type="button"
                  onClick={() => setNominateTab('watchlist')}
                  className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                    nominateTab === 'watchlist' ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  From my watchlist
                </button>
                <button
                  type="button"
                  onClick={() => setNominateTab('search')}
                  className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                    nominateTab === 'search' ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  Search TMDB
                </button>
              </div>

              {nominateTab === 'watchlist' ? (
                <div className="space-y-2">
                  {watchlistLoading ? (
                    <div className="flex items-center gap-2 text-sm text-slate-300">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading your watchlist...
                    </div>
                  ) : watchlist.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-white/10 bg-white/5 p-4 text-sm text-slate-300">
                      Your watchlist is empty. Use the TMDB search tab, or add movies from Browse first.
                    </p>
                  ) : (
                    <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                      {watchlist.map((item) => {
                        const already = nominatedTmdbIds.has(item.tmdbId);
                        return (
                          <div
                            key={item.id}
                            className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2"
                          >
                            <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                              {posterUrl(item.posterPath, 'w185') ? (
                                <Image
                                  src={posterUrl(item.posterPath, 'w185')!}
                                  alt={item.title}
                                  fill
                                  unoptimized
                                  className="object-cover"
                                />
                              ) : null}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-white">{item.title}</p>
                              <p className="text-xs text-slate-400">{item.status === 'watched' ? 'Watched' : item.status === 'watching' ? 'Watching' : 'Plan to watch'}</p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant={already ? 'secondary' : 'outline'}
                              disabled={isClosed || already || busyTmdbId === item.tmdbId}
                              onClick={() =>
                                void nominateMovie({
                                  tmdbId: item.tmdbId,
                                  title: item.title,
                                  posterPath: item.posterPath,
                                })
                              }
                            >
                              {busyTmdbId === item.tmdbId ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : already ? (
                                'Added'
                              ) : (
                                'Nominate'
                              )}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <form onSubmit={handleSearch} className="flex gap-2">
                    <Input
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Search for a movie..."
                      disabled={isClosed}
                    />
                    <Button type="submit" variant="secondary" disabled={isClosed || searching}>
                      {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                      Search
                    </Button>
                  </form>
                  {searchError ? <p className="text-sm text-rose-200">{searchError}</p> : null}
                  {searchResults.length > 0 ? (
                    <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                      {searchResults.map((result) => {
                        const already = nominatedTmdbIds.has(result.id);
                        return (
                          <div
                            key={result.id}
                            className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2"
                          >
                            <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                              {posterUrl(result.posterPath, 'w185') ? (
                                <Image
                                  src={posterUrl(result.posterPath, 'w185')!}
                                  alt={result.title}
                                  fill
                                  unoptimized
                                  className="object-cover"
                                />
                              ) : null}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-white">{result.title}</p>
                              <p className="text-xs text-slate-400">
                                {result.releaseDate ? result.releaseDate.slice(0, 4) : 'Year unknown'}
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant={already ? 'secondary' : 'outline'}
                              disabled={isClosed || already || busyTmdbId === result.id}
                              onClick={() =>
                                void nominateMovie({
                                  tmdbId: result.id,
                                  title: result.title,
                                  posterPath: result.posterPath,
                                })
                              }
                            >
                              {busyTmdbId === result.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : already ? (
                                'Added'
                              ) : (
                                'Nominate'
                              )}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="border-white/10 bg-slate-950/85 text-white">
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Nominations</p>
                  <p className="text-xs text-slate-400">
                    {isClosed ? 'Voting is closed. Results are final.' : 'One vote per person. Click a different movie to change your vote.'}
                  </p>
                </div>
                <Badge variant="accent">
                  <Vote className="mr-1 h-3.5 w-3.5" />
                  {nominations.length}
                </Badge>
              </div>

              {loading ? (
                <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading nominations...
                </div>
              ) : sortedNominations.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 bg-white/5 p-5 text-sm text-slate-300">
                  <p className="font-medium text-white">No nominations yet</p>
                  <p className="mt-1 text-slate-400">
                    Be the first to nominate a movie from your watchlist or TMDB search.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {sortedNominations.map((nomination) => {
                    const count = voteCountByNomination.get(nomination.id) ?? 0;
                    const isMine = myVote?.nomination_id === nomination.id;
                    const isMyNomination = nomination.nominated_by === currentUserId;
                    const percent = maxVotes > 0 ? Math.round((count / maxVotes) * 100) : 0;
                    const leader = count === maxVotes && count > 0;

                    return (
                      <div
                        key={nomination.id}
                        className={`rounded-2xl border p-3 transition ${
                          isMine
                            ? 'border-cyan-400/40 bg-cyan-500/10'
                            : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <div className="flex gap-3">
                          <div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-900">
                            {posterUrl(nomination.poster_path, 'w185') ? (
                              <Image
                                src={posterUrl(nomination.poster_path, 'w185')!}
                                alt={nomination.title}
                                fill
                                unoptimized
                                className="object-cover"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center px-2 text-center text-[10px] text-slate-400">
                                No poster
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-white">{nomination.title}</p>
                                <p className="mt-1 text-xs text-slate-400">
                                  Nominated by {nominationName(nomination, members, currentUserId)}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                {leader ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/10 px-2 py-1 text-[11px] font-medium text-amber-200">
                                    <Trophy className="h-3 w-3" />
                                    Leading
                                  </span>
                                ) : null}
                                {isMine ? <Badge variant="accent">Your vote</Badge> : null}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
                                <span>
                                  {count} {count === 1 ? 'vote' : 'votes'}
                                </span>
                                <span className="text-slate-500">
                                  {totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0}% of votes
                                </span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    isMine ? 'bg-cyan-400' : leader ? 'bg-amber-300' : 'bg-sky-400/80'
                                  }`}
                                  style={{ width: `${percent}%` }}
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant={isMine ? 'accent' : 'outline'}
                                disabled={isClosed || busyNominationId === nomination.id}
                                onClick={() => void handleVote(nomination.id)}
                              >
                                {busyNominationId === nomination.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : isMine ? (
                                  <Check className="h-4 w-4" />
                                ) : (
                                  <Vote className="h-4 w-4" />
                                )}
                                {isMine ? 'Voted' : myVote ? 'Switch vote' : 'Vote'}
                              </Button>

                              {isMyNomination && !isClosed ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={busyNominationId === nomination.id}
                                  onClick={() => void handleRemoveNomination(nomination)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                  Remove
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {isClosed && winner ? (
            <MovieAvailability movieId={winner.nomination.tmdb_id} />
          ) : null}
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Signed in as {currentUserName}. {live ? 'Live updates are connected.' : 'Live updates are reconnecting; the room refreshes every few seconds.'}
      </p>
    </PageShell>
  );
}
