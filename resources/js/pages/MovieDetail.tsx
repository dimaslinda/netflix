import { Head, router } from '@inertiajs/react';
import { ArrowLeft, Loader2, Play, Star } from 'lucide-react';
import { useEffect, useState } from 'react';

import Navbar from '@/components/netflix/Navbar';
import TrailerBackdrop from '@/components/netflix/TrailerBackdrop';
import { useTvMode } from '@/hooks/use-tv-mode';
import { focusInitial } from '@/lib/tv/spatial-navigation';
import { cn } from '@/lib/utils';
import {
    type TmdbDetails,
    type TmdbSeasonDetails,
    type TmdbVideosApiResponse,
} from '@/types/tmdb';

interface MovieDetailProps {
    type: 'movie' | 'tv';
    id: string;
}

type LoadStatus = 'loading' | 'ready' | 'error';

/**
 * Halaman rincian satu judul.
 *
 * Irama halaman ini sengaja berbeda dari beranda: satu panel pembuka besar,
 * lalu dua kolom teks. Tidak ada baris carousel sama sekali, karena pemirsa
 * yang sampai di sini sudah memilih dan tidak perlu ditawari judul lain.
 */
export default function MovieDetail({ type, id }: MovieDetailProps) {
    const isTv = useTvMode();
    const [status, setStatus] = useState<LoadStatus>('loading');
    const [details, setDetails] = useState<TmdbDetails | null>(null);
    const [videos, setVideos] = useState<TmdbVideosApiResponse | null>(null);

    const [season, setSeason] = useState(1);
    const [loadedSeason, setLoadedSeason] = useState<{
        season: number;
        details: TmdbSeasonDetails | null;
    } | null>(null);

    // Status memuat diturunkan dari perbandingan nomor musim, bukan disetel di
    // dalam efek. Respons musim lama juga tidak bisa menimpa musim yang baru.
    const seasonDetails =
        loadedSeason?.season === season ? loadedSeason.details : null;
    const isSeasonLoading = type === 'tv' && loadedSeason?.season !== season;

    useEffect(() => {
        const controller = new AbortController();

        Promise.all([
            fetch(`/api/tmdb/${type}/${id}`, {
                signal: controller.signal,
            }).then((response) => response.json()),
            fetch(`/api/tmdb/${type}/${id}/videos`, {
                signal: controller.signal,
            }).then((response) => response.json()),
        ])
            .then(([detailJson, videoJson]) => {
                setDetails(detailJson as TmdbDetails);
                setVideos(videoJson as TmdbVideosApiResponse);
                setStatus('ready');
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setStatus('error');
                }
            });

        return () => controller.abort();
    }, [type, id]);

    // Tombol Putar baru ada setelah rincian termuat. Selama memuat, fokus
    // remote jatuh ke bilah navigasi, jadi dipindah sekali ke Putar begitu
    // tombolnya muncul, kecuali pemirsa sudah memilih tempat lain.
    useEffect(() => {
        if (!isTv || status !== 'ready') {
            return;
        }

        const focused = document.activeElement;

        if (
            !focused ||
            focused === document.body ||
            focused.closest('header, [data-tv-rail]')
        ) {
            focusInitial();
        }
    }, [isTv, status]);

    useEffect(() => {
        if (type !== 'tv') {
            return;
        }

        const controller = new AbortController();

        fetch(`/api/tmdb/tv/${id}/season/${season}`, {
            signal: controller.signal,
        })
            .then((response) => response.json())
            .then((json: TmdbSeasonDetails) =>
                setLoadedSeason({ season, details: json }),
            )
            .catch(() => {
                if (!controller.signal.aborted) {
                    // Musim yang gagal dimuat tetap dicatat sebagai selesai,
                    // supaya daftar tidak berputar tanpa akhir.
                    setLoadedSeason({ season, details: null });
                }
            });

        return () => controller.abort();
    }, [type, id, season]);

    const title =
        details?.title ?? details?.name ?? details?.original_name ?? '';
    const year = (details?.release_date ?? details?.first_air_date)?.slice(
        0,
        4,
    );
    const rating =
        typeof details?.vote_average === 'number' && details.vote_average > 0
            ? details.vote_average.toFixed(1)
            : null;

    const artPath = details?.backdrop_path ?? details?.poster_path;
    const artUrl = artPath
        ? `https://image.tmdb.org/t/p/original${artPath}`
        : null;

    // Di TV cuplikan tidak diputar, cukup gambar latar. Banyak cuplikan
    // diblokir per wilayah sehingga panel hanya menampilkan pesan galat
    // YouTube, dan pemutar YouTube terlalu berat untuk chip TV.
    const trailerEmbed = isTv ? null : (videos?.best?.embed_url ?? null);

    // Kembali menuju halaman terakhir sebelum rincian, yang dicatat app.tsx.
    // history.back() dulu memantul di antara rincian dan pemutar tanpa pernah
    // sampai ke beranda. replace menjaga riwayat tidak menumpuk rincian.
    const goBack = () => {
        let parent = '/';

        try {
            parent = sessionStorage.getItem('tv:title-parent') || '/';
        } catch {
            // Penyimpanan diblokir: kembali ke beranda.
        }

        // Hanya alamat di aplikasi ini. Nilai lain jatuh ke beranda.
        if (!parent.startsWith('/') || parent.startsWith('//')) {
            parent = '/';
        }

        router.visit(parent, { replace: true });
    };

    const play = () => {
        const query = new URLSearchParams();
        if (title) query.set('title', title);
        if (details?.poster_path) query.set('poster', details.poster_path);
        if (details?.backdrop_path)
            query.set('backdrop', details.backdrop_path);

        if (type === 'tv') {
            query.set('season', String(season));
            query.set('episode', '1');
            router.visit(`/watch/tv/${id}?${query.toString()}`);
        } else {
            const qs = query.toString() ? `?${query.toString()}` : '';
            router.visit(`/watch/movie/${id}${qs}`);
        }
    };

    if (status === 'loading') {
        return (
            <PageShell title="Memuat">
                <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-[var(--cinema-ink-faint)]">
                    <Loader2
                        className="h-8 w-8 animate-spin"
                        aria-hidden="true"
                    />
                    <p className="text-sm">Memuat rincian judul...</p>
                </div>
            </PageShell>
        );
    }

    if (status === 'error' || !details) {
        return (
            <PageShell title="Gagal memuat">
                <div className="mx-auto mt-24 max-w-lg rounded-[var(--cinema-radius-panel)] border border-[var(--cinema-line)] bg-[var(--cinema-raised)] px-8 py-14 text-center">
                    <p className="font-semibold">Rincian tidak terbaca</p>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--cinema-ink-soft)]">
                        TMDB tidak merespons, atau judul ini tidak ada di sana.
                    </p>
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="cinema-focus mt-6 inline-flex min-h-11 items-center rounded bg-[var(--cinema-accent)] px-5 text-sm font-bold text-[var(--cinema-accent-ink)] transition hover:brightness-110"
                    >
                        Muat ulang
                    </button>
                </div>
            </PageShell>
        );
    }

    const genres = details.genres ?? [];
    // Musim 0 (Spesial) dibuang, sama seperti di halaman tonton. Tanpa ini
    // daftar dibuka dengan "Musim 0" yang tidak bisa dipilih di pemutar.
    const seasonList = (details.seasons ?? []).filter(
        (entry) => entry.season_number > 0,
    );

    return (
        <PageShell title={title}>
            <div className="relative h-[58vh] min-h-[420px] w-full overflow-hidden bg-[var(--cinema-raised)]">
                {artUrl && (
                    <img
                        src={artUrl}
                        alt=""
                        className="absolute inset-0 h-full w-full object-cover"
                    />
                )}

                {/* Cuplikan menimpa seni kunci hanya sesudah benar-benar
                    berputar. Dulu iframe langsung tampil, dan cuplikan yang
                    diblokir menaruh "Video ini tidak tersedia" serta logo
                    YouTube tepat di belakang judul. */}
                {trailerEmbed && (
                    <TrailerBackdrop
                        src={trailerEmbed}
                        title={title}
                        className="scale-150"
                    />
                )}

                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[var(--cinema-base)] via-[var(--cinema-base)]/50 to-transparent" />

                <button
                    type="button"
                    onClick={goBack}
                    aria-label="Kembali"
                    className="cinema-focus absolute top-20 left-4 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-[var(--cinema-ink)] transition hover:bg-black/80 md:left-12 tv:top-6"
                >
                    <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                </button>

                <div className="absolute inset-x-0 bottom-0 flex items-end gap-8 px-4 pb-8 md:px-12 md:pb-12 lg:px-16">
                    {/* Poster hanya di layar lebar. Di HP ia memakan separuh
                        panel dan mendorong tombol Putar keluar layar. */}
                    {details.poster_path && (
                        <img
                            src={`https://image.tmdb.org/t/p/w342${details.poster_path}`}
                            alt=""
                            className="hidden aspect-2/3 w-44 flex-none rounded-[var(--cinema-radius-panel)] border border-[var(--cinema-line)] object-cover shadow-2xl lg:block tv:block tv:w-36"
                        />
                    )}
                    <div className="min-w-0 flex-1">
                        <h1 className="max-w-3xl text-4xl leading-[1.05] font-bold tracking-tight md:text-5xl">
                            {title}
                        </h1>

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--cinema-ink-soft)]">
                            {rating && (
                                <span className="flex items-center gap-1.5 text-[var(--cinema-accent)]">
                                    <Star
                                        className="h-3.5 w-3.5 fill-current"
                                        aria-hidden="true"
                                    />
                                    {rating}
                                    <span className="text-[var(--cinema-ink-faint)]">
                                        dari 10 di TMDB
                                    </span>
                                </span>
                            )}
                            {year && <span>{year}</span>}
                            {details.runtime && (
                                <span>{details.runtime} menit</span>
                            )}
                            <span>{type === 'tv' ? 'Serial' : 'Film'}</span>
                        </div>

                        <button
                            type="button"
                            onClick={play}
                            data-tv-autofocus
                            className="cinema-focus mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[var(--cinema-accent)] px-7 text-[15px] font-bold text-[var(--cinema-accent-ink)] transition hover:brightness-110 active:scale-[0.98] sm:w-auto tv:text-lg"
                        >
                            <Play
                                className="h-5 w-5"
                                fill="currentColor"
                                aria-hidden="true"
                            />
                            Putar
                        </button>
                    </div>
                </div>
            </div>

            <main className="grid gap-10 px-4 py-12 md:grid-cols-[2fr_1fr] md:px-12 lg:px-16">
                <div className="space-y-10">
                    <section>
                        <h2 className="text-lg font-bold">Sinopsis</h2>
                        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-[var(--cinema-ink-soft)]">
                            {details.overview ??
                                'Sinopsis belum tersedia di TMDB.'}
                        </p>
                    </section>

                    {type === 'tv' && (
                        <section>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h2 className="text-lg font-bold">
                                    Episode
                                    <span className="ml-2 hidden text-sm font-normal text-[var(--cinema-ink-faint)] tv:inline">
                                        Musim {season}
                                    </span>
                                </h2>

                                {/*
                                    Di TV pilihan musim ada di daftar samping.
                                    Pemilih bawaan Android membuka dialog sistem
                                    yang tidak bergaya dan sulit dipakai dengan
                                    remote.
                                */}
                                <label className="flex items-center gap-2 text-sm tv:hidden">
                                    <span className="text-[var(--cinema-ink-faint)]">
                                        Musim
                                    </span>
                                    <select
                                        value={season}
                                        onChange={(event) =>
                                            setSeason(
                                                Number(event.target.value),
                                            )
                                        }
                                        className="cinema-focus min-h-11 rounded bg-[var(--cinema-raised)] px-3 text-sm font-semibold text-[var(--cinema-ink)]"
                                    >
                                        {seasonList.map((entry) => (
                                            <option
                                                key={entry.id}
                                                value={entry.season_number}
                                            >
                                                Musim {entry.season_number}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            </div>

                            {isSeasonLoading ? (
                                <p className="mt-6 flex items-center gap-2 text-sm text-[var(--cinema-ink-faint)]">
                                    <Loader2
                                        className="h-4 w-4 animate-spin"
                                        aria-hidden="true"
                                    />
                                    Memuat daftar episode...
                                </p>
                            ) : (seasonDetails?.episodes?.length ?? 0) === 0 ? (
                                <p className="mt-6 text-sm text-[var(--cinema-ink-faint)]">
                                    Daftar episode musim ini belum ada di TMDB.
                                </p>
                            ) : (
                                <ul className="mt-5 space-y-2.5">
                                    {seasonDetails?.episodes.map((episode) => (
                                        <li key={episode.id}>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const query =
                                                        new URLSearchParams();
                                                    if (title)
                                                        query.set(
                                                            'title',
                                                            title,
                                                        );
                                                    if (details?.poster_path)
                                                        query.set(
                                                            'poster',
                                                            details.poster_path,
                                                        );
                                                    if (details?.backdrop_path)
                                                        query.set(
                                                            'backdrop',
                                                            details.backdrop_path,
                                                        );
                                                    query.set(
                                                        'season',
                                                        String(
                                                            episode.season_number,
                                                        ),
                                                    );
                                                    query.set(
                                                        'episode',
                                                        String(
                                                            episode.episode_number,
                                                        ),
                                                    );
                                                    router.visit(
                                                        `/watch/tv/${id}?${query.toString()}`,
                                                    );
                                                }}
                                                className="cinema-focus flex w-full gap-4 rounded-[var(--cinema-radius-panel)] bg-[var(--cinema-raised)] p-3 text-left transition hover:bg-[var(--cinema-overlay)]"
                                            >
                                                <span className="aspect-video w-32 flex-none overflow-hidden rounded bg-[var(--cinema-overlay)]">
                                                    {episode.still_path && (
                                                        <img
                                                            src={`https://image.tmdb.org/t/p/w300${episode.still_path}`}
                                                            alt=""
                                                            loading="lazy"
                                                            className="h-full w-full object-cover"
                                                        />
                                                    )}
                                                </span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block text-sm font-semibold">
                                                        {episode.episode_number}
                                                        . {episode.name}
                                                    </span>
                                                    {episode.overview && (
                                                        <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-[var(--cinema-ink-faint)]">
                                                            {episode.overview}
                                                        </span>
                                                    )}
                                                </span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    )}
                </div>

                {/*
                    Di TV kolom samping menempel di bawah bilah atas. Remote
                    yang ditekan ke kanan dari episode mana pun langsung
                    menemukan daftar musim, bukan melompat ke bilah navigasi.
                    Daftar yang lebih tinggi dari layar menggulir sendiri, dan
                    padding menjaga cincin fokus tidak terpotong tepi gulirnya.
                */}
                <aside className="space-y-8 tv:sticky tv:top-6 tv:-m-4 tv:max-h-[calc(100vh-3rem)] tv:self-start tv:overflow-y-auto tv:p-4">
                    {genres.length > 0 && (
                        <section>
                            <h2 className="text-xs font-bold tracking-widest text-[var(--cinema-ink-faint)] uppercase">
                                Genre
                            </h2>
                            <ul className="mt-3 flex flex-wrap gap-2">
                                {genres.map((genre) => (
                                    <li
                                        key={genre.id}
                                        className="rounded-full border border-[var(--cinema-line)] bg-[var(--cinema-raised)] px-3.5 py-1.5 text-xs font-medium text-[var(--cinema-ink-soft)] tv:text-sm"
                                    >
                                        {genre.name}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {type === 'tv' && seasonList.length > 0 && (
                        <section>
                            <h2 className="text-xs font-bold tracking-widest text-[var(--cinema-ink-faint)] uppercase">
                                Musim
                            </h2>
                            {/*
                                Dulu daftar ini tampak bisa dipilih tetapi tidak
                                bisa difokus. Sekarang setiap baris tombol yang
                                mengganti daftar episode.
                            */}
                            {/* role=group: remote yang masuk ke daftar ini
                                mendarat di musim yang sedang tampil. */}
                            <ul
                                role="group"
                                aria-label="Pilih musim"
                                className="mt-3 space-y-1.5"
                            >
                                {seasonList.map((entry) => (
                                    <li key={entry.id}>
                                        <button
                                            type="button"
                                            aria-pressed={
                                                entry.season_number === season
                                            }
                                            onClick={() =>
                                                setSeason(entry.season_number)
                                            }
                                            className={cn(
                                                'cinema-focus flex min-h-11 w-full items-center justify-between rounded bg-[var(--cinema-raised)] px-3 py-2 text-left text-xs transition hover:bg-[var(--cinema-overlay)]',
                                                entry.season_number ===
                                                    season &&
                                                    'font-semibold ring-1 ring-[var(--cinema-accent)]/50',
                                            )}
                                        >
                                            <span>
                                                Musim {entry.season_number}
                                            </span>
                                            <span className="font-normal text-[var(--cinema-ink-faint)]">
                                                {entry.episode_count} episode
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </aside>
            </main>
        </PageShell>
    );
}

function PageShell({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    return (
        // tv:overflow-x-clip: overflow-x-hidden membuat wadah ini menjadi
        // wadah gulir, sehingga daftar musim yang sticky di TV ikut tergulir
        // pergi. clip tetap memotong ke samping tanpa efek itu.
        <div className="min-h-screen overflow-x-hidden bg-[var(--cinema-base)] text-[var(--cinema-ink)] tv:overflow-x-clip">
            <Head title={title} />
            <Navbar />
            {children}
        </div>
    );
}
