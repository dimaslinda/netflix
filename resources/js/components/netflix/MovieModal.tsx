import { router } from '@inertiajs/react';
import {
    Check,
    ChevronDown,
    Play,
    Plus,
    Star,
    Volume2,
    VolumeX,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import TrailerBackdrop from '@/components/netflix/TrailerBackdrop';
import { useBackHandler } from '@/hooks/use-back-handler';
import { useFocusScope } from '@/hooks/use-focus-scope';
import { useTvMode } from '@/hooks/use-tv-mode';
import { cn } from '@/lib/utils';
import {
    Movie,
    TmdbDetails,
    TmdbSeasonDetails,
    TmdbVideosApiResponse,
} from '@/types/tmdb';

interface MovieModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    movie: Movie | null;
    inMyList?: boolean;
    onToggleMyList?: (movie: Movie) => void;
}

type MediaType = 'movie' | 'tv';

/** Judul cadangan bila TMDB tidak mengirim judul apa pun. */
const UNTITLED = 'Tanpa judul';

function getMediaType(movie: Movie): MediaType {
    return movie.media_type === 'tv' ? 'tv' : 'movie';
}

function getTitle(movie: Movie): string {
    return movie.title || movie.name || movie.original_name || UNTITLED;
}

/**
 * embed_url dari server sudah membawa mute=1, dan YouTube hanya membaca nilai
 * pertama dari parameter yang sama. Menambahkan &mute=0 di belakang tidak
 * berpengaruh apa pun, jadi parameternya harus ditimpa.
 */
function withMute(embedUrl: string, muted: boolean): string {
    try {
        const url = new URL(embedUrl, window.location.origin);
        url.searchParams.set('mute', muted ? '1' : '0');

        return url.toString();
    } catch {
        return embedUrl;
    }
}

export default function MovieModal(props: MovieModalProps) {
    if (!props.open || !props.movie) {
        return null;
    }

    // Panel dipasang ulang untuk setiap judul. Dengan begitu rincian, musim,
    // dan keadaan suara dari judul sebelumnya lenyap dengan sendirinya, dan
    // tidak perlu efek pembersih yang menyetel ulang state satu per satu.
    return <MovieModalPanel key={props.movie.id} {...props} />;
}

function MovieModalPanel({
    open,
    onOpenChange,
    movie,
    inMyList = false,
    onToggleMyList,
}: MovieModalProps) {
    const mediaType = useMemo(
        () => (movie ? getMediaType(movie) : 'movie'),
        [movie],
    );
    const id = movie?.id;

    const [details, setDetails] = useState<TmdbDetails | null>(null);
    const [videos, setVideos] = useState<TmdbVideosApiResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [season, setSeason] = useState(1);
    const [loadedSeason, setLoadedSeason] = useState<{
        season: number;
        details: TmdbSeasonDetails | null;
    } | null>(null);
    const [isMuted, setIsMuted] = useState(true);
    const [hasTrailerPlayed, setHasTrailerPlayed] = useState(false);
    const [showSeasonDropdown, setShowSeasonDropdown] = useState(false);

    const isTv = useTvMode();
    const panelRef = useRef<HTMLDivElement>(null);
    const seasonMenuRef = useRef<HTMLDivElement>(null);

    // Panel ini dialog: fokus masuk saat dibuka, remote tidak bisa keluar ke
    // kartu di belakangnya, dan Kembali/Escape menutup lapisan teratas dulu.
    useFocusScope(panelRef, open);
    useFocusScope(seasonMenuRef, showSeasonDropdown);
    useBackHandler(() => onOpenChange(false), { enabled: open, overlay: true });
    useBackHandler(() => setShowSeasonDropdown(false), {
        enabled: showSeasonDropdown,
        overlay: true,
    });

    // Status memuat diturunkan dari perbandingan nomor musim, bukan disetel di
    // dalam efek. Respons musim lama juga tidak bisa menimpa musim yang baru.
    const seasonDetails =
        loadedSeason?.season === season ? loadedSeason.details : null;
    const seasonLoading = mediaType === 'tv' && loadedSeason?.season !== season;

    useEffect(() => {
        if (!open || !id || !movie) return;

        let cancelled = false;

        Promise.all([
            fetch(`/api/tmdb/${mediaType}/${id}`).then((r) => r.json()),
            fetch(`/api/tmdb/${mediaType}/${id}/videos`).then((r) => r.json()),
        ])
            .then(([detailJson, videosJson]) => {
                if (cancelled) return;
                setDetails(detailJson as TmdbDetails);
                setVideos(videosJson as TmdbVideosApiResponse);
            })
            .finally(() => {
                if (cancelled) return;
                setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [open, id, mediaType, movie]);

    useEffect(() => {
        if (!open || !id || mediaType !== 'tv') return;

        const controller = new AbortController();

        fetch(`/api/tmdb/tv/${id}/season/${season}`, {
            signal: controller.signal,
        })
            .then((r) => r.json())
            .then((json: TmdbSeasonDetails) =>
                setLoadedSeason({ season, details: json }),
            )
            .catch(() => {
                if (!controller.signal.aborted) {
                    // Musim yang gagal dimuat tetap dicatat sebagai selesai,
                    // supaya panel tidak berputar tanpa akhir.
                    setLoadedSeason({ season, details: null });
                }
            });

        return () => controller.abort();
    }, [open, id, mediaType, season]);

    if (!open || !movie) return null;

    const backdropPath = movie?.backdrop_path || details?.backdrop_path || null;
    const imageUrl = backdropPath
        ? `https://image.tmdb.org/t/p/original${backdropPath}`
        : 'https://placehold.co/1920x1080/1a1a1a/ffffff?text=Tanpa+Gambar';

    const title = getTitle(movie);
    const overview = details?.overview || movie?.overview || '';
    // Di TV cuplikan tidak diputar, cukup gambar latar. Banyak cuplikan
    // diblokir per wilayah sehingga panel hanya menampilkan pesan galat
    // YouTube, dan pemutar YouTube kedua terlalu berat untuk chip TV.
    const trailerEmbed =
        !isTv && videos?.best?.embed_url
            ? withMute(videos.best.embed_url, isMuted)
            : null;

    // Rata-rata penilaian TMDB apa adanya. Tidak ada skor kecocokan: aplikasi
    // ini tidak menyimpan riwayat tonton, jadi angka semacam itu hanya bisa
    // dikarang.
    const rating =
        typeof movie.vote_average === 'number' && movie.vote_average > 0
            ? movie.vote_average.toFixed(1)
            : null;

    const year =
        movie.release_date?.split('-')[0] ||
        movie.first_air_date?.split('-')[0] ||
        details?.release_date?.split('-')[0] ||
        details?.first_air_date?.split('-')[0] ||
        '';

    const runtime = details?.runtime ? `${details.runtime} menit` : null;

    const numberOfSeasons = details?.number_of_seasons;

    const handlePlay = () => {
        const query = new URLSearchParams();
        const finalTitle = title !== UNTITLED ? title : '';
        if (finalTitle) query.set('title', finalTitle);
        const poster = movie.poster_path || details?.poster_path;
        if (poster) query.set('poster', poster);
        const backdrop = movie.backdrop_path || details?.backdrop_path;
        if (backdrop) query.set('backdrop', backdrop);

        // Kunjungan Inertia, bukan muat ulang penuh: di TV muat ulang berarti
        // layar hitam beberapa detik. Panel sengaja tidak ditutup dulu, karena
        // di TV yang lambat beranda sempat tampil sebelum halaman tujuan.
        // Panel ikut terlepas bersama halaman ini.
        if (mediaType === 'tv') {
            query.set('season', String(season));
            query.set('episode', '1');
            router.visit(`/watch/tv/${movie.id}?${query.toString()}`);
        } else {
            const qs = query.toString() ? `?${query.toString()}` : '';
            router.visit(`/watch/movie/${movie.id}${qs}`);
        }
    };

    const handleMoreInfoPage = () => {
        const url =
            mediaType === 'tv'
                ? `/title/tv/${movie.id}`
                : `/title/movie/${movie.id}`;
        router.visit(url);
    };

    // Baris penilaian, tahun, durasi, dan jumlah musim. Di TV baris ini pindah
    // ke panel pembuka, di layar lain tetap di bawahnya.
    const metadataItems = (
        <>
            {rating && (
                <span className="flex items-center gap-1.5 font-semibold text-[var(--cinema-accent)]">
                    <Star
                        className="h-3.5 w-3.5 fill-current"
                        aria-hidden="true"
                    />
                    {rating}
                    <span className="font-normal text-[var(--cinema-ink-faint)]">
                        dari 10 di TMDB
                    </span>
                </span>
            )}
            {year && (
                <span className="text-[var(--cinema-ink-soft)]">{year}</span>
            )}
            {runtime && (
                <span className="text-[var(--cinema-ink-soft)]">
                    {runtime}
                </span>
            )}
            {numberOfSeasons && (
                <span className="text-[var(--cinema-ink-soft)]">
                    {numberOfSeasons} musim
                </span>
            )}
        </>
    );

    return (
        <div
            className="fixed inset-0 z-100 flex items-start justify-center overflow-y-auto bg-black/70 px-4 py-8 md:py-12"
            onClick={(e) => {
                if (e.target === e.currentTarget) onOpenChange(false);
            }}
        >
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="movie-modal-title"
                className="relative z-100 w-full max-w-4xl overflow-hidden rounded-xl bg-[#181818] shadow-2xl"
            >
                {/* Close Button */}
                {/* Di TV tombol ini bukan tujuan panah: letaknya di pojok
                    kanan atas membuatnya menyerobot Atas dari daftar musim,
                    dan OK di sana menutup panel. Kembali sudah menutupnya. */}
                <button
                    type="button"
                    data-tv-skip
                    aria-label="Tutup rincian"
                    className="cinema-focus absolute top-4 right-4 z-50 flex h-11 w-11 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-zinc-800"
                    onClick={() => onOpenChange(false)}
                >
                    <X className="h-5 w-5" aria-hidden="true" />
                </button>

                {/*
                    Di layar TV 960x540, panel 16:9 setinggi 504 piksel
                    mendorong tahun, penilaian, dan sinopsis ke luar layar, dan
                    remote melompatinya karena tidak ada yang bisa difokus.
                    Tinggi panel dibatasi agar layar pertama sudah menjelaskan
                    judul ini tanpa menggulir.
                */}
                <div className="relative aspect-video w-full overflow-hidden tv:aspect-auto tv:h-[60vh]">
                    <img
                        src={imageUrl}
                        alt={title}
                        className="h-full w-full object-cover"
                    />
                    {/* Cuplikan baru menimpa gambar sesudah berputar, supaya
                        cuplikan yang diblokir tidak meninggalkan pesan galat
                        YouTube di atas judul. */}
                    {trailerEmbed && (
                        <TrailerBackdrop
                            src={trailerEmbed}
                            title={title}
                            onVisibleChange={(visible) => {
                                if (visible) {
                                    setHasTrailerPlayed(true);
                                }
                            }}
                        />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-[#181818] via-[#181818]/80 to-transparent tv:h-full" />

                    {/* Bottom Controls */}
                    <div className="absolute right-0 bottom-0 left-0 p-6 md:p-10 tv:p-8">
                        <h2
                            id="movie-modal-title"
                            className="mb-4 text-3xl font-bold drop-shadow-lg md:text-4xl lg:text-5xl tv:mb-2 tv:line-clamp-2 tv:text-3xl"
                        >
                            {title}
                        </h2>

                        {isTv && (
                            <>
                                <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                                    {metadataItems}
                                </div>
                                <p className="mb-4 line-clamp-3 max-w-2xl text-sm leading-relaxed text-zinc-200">
                                    {overview ||
                                        (loading
                                            ? 'Memuat sinopsis...'
                                            : 'Sinopsis belum tersedia.')}
                                </p>
                            </>
                        )}

                        {/*
                            Tombol suka dan tidak suka dibuang: keduanya tidak
                            pernah menyimpan apa pun, dan di TV menjadi dua
                            persinggahan fokus yang tidak berbuat apa-apa.
                        */}
                        <div className="flex flex-wrap items-center gap-3">
                            <button
                                type="button"
                                data-tv-autofocus
                                className="cinema-focus flex min-h-11 items-center gap-2 rounded bg-white px-6 py-2 text-sm font-bold text-black transition hover:bg-white/80 md:px-8 md:py-2.5 md:text-lg"
                                onClick={handlePlay}
                            >
                                <Play
                                    className="h-5 w-5 md:h-6 md:w-6"
                                    fill="black"
                                    aria-hidden="true"
                                />
                                Putar
                            </button>

                            {onToggleMyList && (
                                <button
                                    type="button"
                                    className="cinema-focus flex h-11 w-11 items-center justify-center rounded-full border-2 border-zinc-400 text-white transition hover:border-white"
                                    onClick={() => onToggleMyList(movie)}
                                    aria-label={
                                        inMyList
                                            ? 'Hapus dari Daftar Saya'
                                            : 'Tambah ke Daftar Saya'
                                    }
                                    aria-pressed={inMyList}
                                >
                                    {inMyList ? (
                                        <Check
                                            className="h-5 w-5"
                                            aria-hidden="true"
                                        />
                                    ) : (
                                        <Plus
                                            className="h-5 w-5"
                                            aria-hidden="true"
                                        />
                                    )}
                                </button>
                            )}

                            <div className="ml-auto flex items-center gap-3">
                                {trailerEmbed && hasTrailerPlayed && (
                                    <button
                                        type="button"
                                        className="cinema-focus flex h-11 w-11 items-center justify-center rounded-full border-2 border-zinc-400 text-white transition hover:border-white"
                                        onClick={() => setIsMuted(!isMuted)}
                                        aria-label={
                                            isMuted
                                                ? 'Nyalakan suara cuplikan'
                                                : 'Bisukan cuplikan'
                                        }
                                    >
                                        {isMuted ? (
                                            <VolumeX
                                                className="h-5 w-5"
                                                aria-hidden="true"
                                            />
                                        ) : (
                                            <Volume2
                                                className="h-5 w-5"
                                                aria-hidden="true"
                                            />
                                        )}
                                    </button>
                                )}

                                {/*
                                    Klasifikasi umur tidak ditampilkan. TMDB
                                    hanya mengirim penanda adult berupa boolean,
                                    dan menerjemahkannya menjadi "TV-14" atau
                                    "PG-13" berarti mengarang keputusan lembaga
                                    sensor yang tidak pernah kita terima.
                                */}
                                {movie.adult && (
                                    <span className="rounded border border-[var(--cinema-line)] px-2 py-1 text-xs font-bold text-[var(--cinema-ink-soft)]">
                                        Konten dewasa
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Info Section */}
                {/*
                    Di TV kolom kiri disembunyikan: penilaian dan sinopsis sudah
                    tampil di panel pembuka, dan mengulang paragraf yang sama
                    tepat di bawahnya terlihat seperti galat. Sinopsis utuh ada
                    di halaman rincian lengkap.
                */}
                <div className="grid gap-6 p-6 md:grid-cols-3 md:gap-8 md:p-10 tv:grid-cols-1">
                    {/* Left Column - Main Info */}
                    <div className="md:col-span-2 tv:hidden">
                        {/* Metadata */}
                        {/*
                            Hanya nilai yang datang dari TMDB. Durasi dan jumlah
                            musim berasal dari respons rincian, jadi keduanya
                            tetap. Lencana resolusi dibuang: berkas yang akan
                            diputar belum dipilih saat panel ini terbuka, jadi
                            resolusinya belum diketahui.
                        */}
                        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                            {metadataItems}
                        </div>

                        {/* Overview */}
                        <p className="text-sm leading-relaxed text-zinc-200 md:text-base">
                            {loading
                                ? 'Memuat sinopsis...'
                                : overview || 'Sinopsis belum tersedia.'}
                        </p>
                    </div>

                    {/* Right Column - Details */}
                    <div className="space-y-3 text-sm">
                        {details?.genres && details.genres.length > 0 && (
                            <div>
                                <span className="text-zinc-500">Genre: </span>
                                <span className="text-zinc-200">
                                    {details.genres
                                        .map((g) => g.name)
                                        .join(', ')}
                                </span>
                            </div>
                        )}

                        {details?.production_companies &&
                            details.production_companies.length > 0 && (
                                <div>
                                    <span className="text-zinc-500">
                                        Studio:{' '}
                                    </span>
                                    <span className="text-zinc-200">
                                        {details.production_companies
                                            .slice(0, 2)
                                            .map((c) => c.name)
                                            .join(', ')}
                                    </span>
                                </div>
                            )}

                        {/* Baris "This movie is: Exciting, Suspenseful"
                            dibuang: teksnya ditulis mati dan tampil sama untuk
                            setiap judul. */}
                        <button
                            type="button"
                            className="cinema-focus mt-4 text-sm font-medium text-zinc-300 underline underline-offset-4 hover:text-white"
                            onClick={handleMoreInfoPage}
                        >
                            Lihat Rincian Lengkap
                        </button>
                    </div>
                </div>

                {/* Episodes Section (TV Shows) */}
                {mediaType === 'tv' && (
                    <div className="border-t border-zinc-800 p-6 md:p-10">
                        <div className="mb-6 flex items-center justify-between">
                            <h3 className="text-xl font-bold text-white md:text-2xl">
                                Episode
                            </h3>

                            {/* Season Selector */}
                            {numberOfSeasons && numberOfSeasons > 1 && (
                                <div className="relative">
                                    <button
                                        type="button"
                                        aria-expanded={showSeasonDropdown}
                                        aria-haspopup="true"
                                        className="cinema-focus flex min-h-11 items-center gap-2 rounded border border-zinc-600 bg-zinc-800 px-4 py-2 text-sm font-medium transition hover:border-zinc-400"
                                        onClick={() =>
                                            setShowSeasonDropdown(
                                                !showSeasonDropdown,
                                            )
                                        }
                                    >
                                        Musim {season}
                                        <ChevronDown
                                            className={cn(
                                                'h-4 w-4 transition-transform',
                                                showSeasonDropdown &&
                                                    'rotate-180',
                                            )}
                                        />
                                    </button>

                                    {showSeasonDropdown && (
                                        <div
                                            ref={seasonMenuRef}
                                            className="absolute right-0 z-50 mt-2 max-h-64 w-36 overflow-y-auto rounded border border-zinc-700 bg-zinc-900 py-1 shadow-xl"
                                        >
                                            {Array.from(
                                                { length: numberOfSeasons },
                                                (_, i) => i + 1,
                                            ).map((s) => (
                                                <button
                                                    key={s}
                                                    type="button"
                                                    aria-current={
                                                        s === season
                                                            ? 'true'
                                                            : undefined
                                                    }
                                                    data-tv-autofocus={
                                                        s === season
                                                            ? true
                                                            : undefined
                                                    }
                                                    className={cn(
                                                        'w-full px-4 py-2 text-left text-sm hover:bg-zinc-800 focus-visible:bg-zinc-800',
                                                        s === season &&
                                                            'bg-zinc-800 font-semibold text-[#E50914]',
                                                    )}
                                                    onClick={() => {
                                                        setSeason(s);
                                                        setShowSeasonDropdown(
                                                            false,
                                                        );
                                                    }}
                                                >
                                                    Musim {s}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {seasonLoading ? (
                            <div className="flex items-center gap-3 text-zinc-400">
                                <div className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-600 border-t-white" />
                                Memuat episode...
                            </div>
                        ) : seasonDetails?.episodes?.length ? (
                            <div className="space-y-4">
                                {seasonDetails.episodes.map((ep, idx) => (
                                    <button
                                        key={ep.id}
                                        type="button"
                                        className="cinema-focus group flex w-full items-start gap-4 rounded-lg p-3 text-left transition hover:bg-zinc-800 focus-visible:bg-zinc-800"
                                        onClick={() => {
                                            const query = new URLSearchParams();
                                            const finalTitle = title !== UNTITLED ? title : '';
                                            if (finalTitle) query.set('title', finalTitle);
                                            const poster = movie.poster_path || details?.poster_path;
                                            if (poster) query.set('poster', poster);
                                            const backdrop = movie.backdrop_path || details?.backdrop_path;
                                            if (backdrop) query.set('backdrop', backdrop);
                                            query.set('season', String(ep.season_number));
                                            query.set('episode', String(ep.episode_number));
                                            router.visit(`/watch/tv/${id}?${query.toString()}`);
                                        }}
                                    >
                                        {/* Episode Number */}
                                        <div className="flex h-8 w-8 flex-none items-center justify-center text-xl font-light text-zinc-500">
                                            {idx + 1}
                                        </div>

                                        {/* Thumbnail */}
                                        <div className="relative h-20 w-36 flex-none overflow-hidden rounded bg-zinc-800">
                                            {ep.still_path ? (
                                                <img
                                                    src={`https://image.tmdb.org/t/p/w300${ep.still_path}`}
                                                    alt={ep.name}
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                <div className="flex h-full w-full items-center justify-center text-xs text-zinc-600">
                                                    Tanpa gambar
                                                </div>
                                            )}
                                            <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                                                <Play
                                                    className="h-10 w-10 text-white"
                                                    fill="white"
                                                />
                                            </div>
                                        </div>

                                        {/* Info */}
                                        <div className="flex-1 space-y-1">
                                            <div className="flex items-center justify-between">
                                                <span className="font-medium text-white">
                                                    {ep.name}
                                                </span>
                                                {ep.runtime && (
                                                    <span className="text-sm text-zinc-500">
                                                        {ep.runtime} menit
                                                    </span>
                                                )}
                                            </div>
                                            <p className="line-clamp-2 text-sm text-zinc-400">
                                                {ep.overview ||
                                                    'Sinopsis episode belum tersedia.'}
                                            </p>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <p className="text-zinc-400">
                                Tidak ada episode untuk musim ini.
                            </p>
                        )}
                    </div>
                )}

                {/*
                    Bagian "Judul Serupa" dibuang: tidak ada daftar judul serupa
                    di mana pun, dan tautannya hanya membuka halaman rincian
                    yang juga tidak memuatnya.
                */}
            </div>
        </div>
    );
}
