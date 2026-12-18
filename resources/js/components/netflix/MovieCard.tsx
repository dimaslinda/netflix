import { Star } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import { Movie } from '@/types/tmdb';

interface MovieCardProps {
    movie: Movie;
    onSelect?: (movie: Movie) => void;
    size?: 'default' | 'large' | 'poster';
    isSearchCard?: boolean;
    /** Tidak dipakai lagi: judul kini selalu tampil di bawah seni. */
    showTitleBelow?: boolean;
    onHover?: (movie: Movie, rect: DOMRect) => void;
}

/** Jeda sebelum pratinjau melayang muncul, supaya tetikus yang hanya lewat
 *  di atas satu baris tidak memicu selusin pratinjau berturut-turut. */
const HOVER_INTENT_MS = 400;

export default function MovieCard({
    movie,
    onSelect,
    size = 'default',
    isSearchCard = false,
    onHover,
}: MovieCardProps) {
    const cardRef = useRef<HTMLButtonElement>(null);
    const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [isImageLoaded, setIsImageLoaded] = useState(false);
    const [hasImageFailed, setHasImageFailed] = useState(false);

    useEffect(
        () => () => {
            if (hoverTimerRef.current) {
                clearTimeout(hoverTimerRef.current);
            }
        },
        [],
    );

    const artPath =
        size === 'poster'
            ? movie.poster_path
            : (movie.backdrop_path ?? movie.poster_path);

    const imageUrl = artPath
        ? `https://image.tmdb.org/t/p/${size === 'poster' ? 'w500' : 'w500'}${artPath}`
        : null;

    const title = movie.title ?? movie.name ?? 'Tanpa judul';

    // Angka yang tampil harus benar-benar datang dari TMDB. Tidak ada skor
    // kecocokan karangan: aplikasi ini tidak punya riwayat tonton untuk
    // menghitungnya, jadi yang jujur adalah rata-rata penilaian TMDB.
    const rating =
        typeof movie.vote_average === 'number' && movie.vote_average > 0
            ? movie.vote_average.toFixed(1)
            : null;

    const year =
        movie.release_date?.slice(0, 4) || movie.first_air_date?.slice(0, 4);

    const handleMouseEnter = () => {
        if (hoverTimerRef.current) {
            clearTimeout(hoverTimerRef.current);
        }

        if (!onHover || isSearchCard) {
            return;
        }

        hoverTimerRef.current = setTimeout(() => {
            if (cardRef.current) {
                onHover(movie, cardRef.current.getBoundingClientRect());
            }
        }, HOVER_INTENT_MS);
    };

    const handleMouseLeave = () => {
        if (hoverTimerRef.current) {
            clearTimeout(hoverTimerRef.current);
        }
    };

    return (
        <button
            ref={cardRef}
            type="button"
            onClick={() => onSelect?.(movie)}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            aria-label={`Buka ${title}`}
            title={title}
            // Penanda kartu untuk memulihkan fokus remote sesudah kembali dari
            // pemutar atau halaman rincian. Lihat lib/tv/return-focus.ts.
            data-tv-id={`${movie.media_type ?? 'movie'}-${movie.id}`}
            className="cinema-focus group/card relative block w-full cursor-pointer text-left"
        >
            <div
                className={cn(
                    'relative overflow-hidden bg-[var(--cinema-raised)] transition-[transform,box-shadow] duration-300 ease-out',
                    'group-hover/card:shadow-[0_12px_32px_rgba(0,0,0,0.6)] group-hover/card:brightness-110',
                    size === 'poster' ? 'aspect-2/3' : 'aspect-video',
                )}
                style={{ borderRadius: 'var(--cinema-radius-panel)' }}
            >
                {imageUrl && !hasImageFailed ? (
                    <>
                        {/* Rangka penahan agar baris tidak berkedut saat gambar
                            masuk satu per satu. Di TV denyutnya dimatikan:
                            puluhan animasi serentak membebani GPU perangkat TV
                            dan membuat geser remote tersendat. */}
                        {!isImageLoaded && (
                            <div className="absolute inset-0 animate-pulse bg-[var(--cinema-overlay)] tv:animate-none" />
                        )}
                        <img
                            src={imageUrl}
                            alt=""
                            loading="lazy"
                            onLoad={() => setIsImageLoaded(true)}
                            onError={() => setHasImageFailed(true)}
                            className={cn(
                                'h-full w-full object-cover transition-opacity duration-500',
                                isImageLoaded ? 'opacity-100' : 'opacity-0',
                            )}
                        />
                    </>
                ) : (
                    <div className="flex h-full w-full items-center justify-center px-3 text-center text-[11px] leading-snug font-medium text-[var(--cinema-ink-faint)]">
                        {title}
                    </div>
                )}
            </div>

            {/* Judul dan keterangan selalu tampil di bawah seni, bukan hanya
                saat disentuh tetikus: di HP dan TV tidak ada tetikus, dan
                poster tanpa nama memaksa pemirsa menebak. Semua angka datang
                dari TMDB apa adanya. */}
            <span className="mt-2.5 block truncate text-[13px] leading-snug font-semibold text-[var(--cinema-ink)] md:text-sm tv:text-base">
                {title}
            </span>
            {(year || rating) && (
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--cinema-ink-faint)] tv:text-sm">
                    {year && <span>{year}</span>}
                    {year && rating && <span aria-hidden="true">·</span>}
                    {rating && (
                        <span className="flex items-center gap-1">
                            <Star
                                className="h-3 w-3 fill-[var(--cinema-accent)] text-[var(--cinema-accent)]"
                                aria-hidden="true"
                            />
                            {rating}
                            <span className="sr-only">dari 10 di TMDB</span>
                        </span>
                    )}
                </span>
            )}
        </button>
    );
}
