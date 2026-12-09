import { notFound } from 'next/navigation';
import { MovieDetailPage } from '@/components/movie-detail-page';

export default async function MoviePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) {
    notFound();
  }

  const movieId = Number(id);
  if (!Number.isSafeInteger(movieId) || movieId <= 0) {
    notFound();
  }

  return <MovieDetailPage movieId={movieId} />;
}
