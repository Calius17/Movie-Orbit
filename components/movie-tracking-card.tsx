'use client';

import { useState } from 'react';
import { Eye, Plus, Trash2 } from 'lucide-react';

import {
  type WatchStatus,
  type WatchlistItem,
  useMovieOrbitState,
} from '@/components/movie-orbit-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { WATCH_STATUS_LABELS, WATCH_STATUSES } from '@/lib/watchlist';

type MovieTrackingCardProps = {
  item: WatchlistItem | null;
  onAdd: () => Promise<{ ok: boolean; message: string }>;
  onUpdate: (patch: {
    status?: WatchStatus;
    notes?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  onRemove: () => Promise<{ ok: boolean; message: string }>;
};

export function MovieTrackingCard({
  item,
  onAdd,
  onUpdate,
  onRemove,
}: MovieTrackingCardProps) {
  const { state } = useMovieOrbitState();
  const [notesDraft, setNotesDraft] = useState(item?.notes ?? '');
  const [busy, setBusy] = useState<'status' | 'notes' | 'add' | 'remove' | null>(
    null,
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleStatusChange(status: WatchStatus) {
    setBusy('status');
    const result = await onUpdate({ status });
    setBusy(null);
    setFeedback(result.message);
  }

  async function handleSaveNotes() {
    setBusy('notes');
    const result = await onUpdate({ notes: notesDraft });
    setBusy(null);
    setFeedback(result.message);
  }

  async function handleAdd() {
    setBusy('add');
    const result = await onAdd();
    setBusy(null);
    setFeedback(result.message);
  }

  async function handleRemove() {
    setBusy('remove');
    const result = await onRemove();
    setBusy(null);
    setFeedback(result.message);
  }

  return (
    <Card className='border-white/10 bg-slate-950/85 text-white'>
      <CardContent className='space-y-4 p-5'>
        <div className='flex items-center justify-between'>
          <h2 className='text-lg font-semibold'>Your tracking</h2>
          <Badge variant={item ? 'success' : 'secondary'}>
            {item ? 'In watchlist' : 'Not tracked'}
          </Badge>
        </div>

        {item ? (
          <div className='space-y-3'>
            <Select
              value={item.status}
              disabled={busy !== null}
              onChange={(event) =>
                void handleStatusChange(event.target.value as WatchStatus)
              }
            >
              {WATCH_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {WATCH_STATUS_LABELS[status]}
                </option>
              ))}
            </Select>

            <label className='block space-y-2'>
              <span className='text-xs uppercase tracking-[0.18em] text-slate-400'>
                Private notes
              </span>
              <Textarea
                value={notesDraft}
                maxLength={2000}
                onChange={(event) => setNotesDraft(event.target.value)}
                placeholder='Where you paused, who recommended it, or anything to remember.'
              />
            </label>

            <div className='flex flex-wrap gap-2'>
              <Button
                type='button'
                variant='secondary'
                onClick={() => void handleSaveNotes()}
                disabled={busy !== null || notesDraft === item.notes}
              >
                {busy === 'notes' ? 'Saving...' : 'Save notes'}
              </Button>
              <Button
                type='button'
                variant='secondary'
                onClick={() => void handleStatusChange('watched')}
                disabled={busy !== null || item.status === 'watched'}
              >
                <Eye className='h-4 w-4' />
                Mark watched
              </Button>
              <Button
                type='button'
                variant='outline'
                onClick={() => void handleRemove()}
                disabled={busy !== null}
              >
                <Trash2 className='h-4 w-4' />
                Remove
              </Button>
            </div>
          </div>
        ) : (
          <div className='space-y-3 rounded-3xl border border-dashed border-white/10 bg-white/5 p-5 text-sm text-slate-300'>
            <p>
              Add this movie to start tracking it. Ratings and reviews are saved
              separately below.
            </p>
            <Button
              type='button'
              onClick={() => void handleAdd()}
              disabled={busy !== null}
            >
              <Plus className='h-4 w-4' />
              {busy === 'add' ? 'Adding...' : 'Add to watchlist'}
            </Button>
          </div>
        )}

        {feedback ? (
          <p className='text-sm text-slate-300'>{feedback}</p>
        ) : null}

        {!state.isAuthenticated ? (
          <p className='text-xs text-slate-400'>
            You need an account to keep a watchlist. You will be redirected to
            log in.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
