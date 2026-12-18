import { ScreenOrientation } from '@capacitor/screen-orientation';
import { Head, router } from '@inertiajs/react';
import Hls from 'hls.js';
import {
    ChevronLeft,
    ChevronRight,
    Loader2,
    Maximize,
    Minimize,
    Play,
    Radio,
    RotateCw,
    Search,
    Tv,
    Volume2,
    VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import Navbar from '@/components/netflix/Navbar';
import { useBackHandler } from '@/hooks/use-back-handler';
import { useFocusScope } from '@/hooks/use-focus-scope';
import { useTvMode } from '@/hooks/use-tv-mode';
import { TV_EDGE_EVENT, type TvEdgeEventDetail } from '@/lib/tv/spatial-navigation';
import { cn } from '@/lib/utils';

export interface LiveChannel {
    id: string;
    name: string;
    category: string;
    logo: string;
    stream_url: string;
    badge?: string;
    is_live?: boolean;
    description?: string;
}

export interface LiveCategory {
    id: string;
    name: string;
}

interface LiveTvProps {
    channels: LiveChannel[];
    categories: LiveCategory[];
    initialChannelId?: string;
    initialCategory?: string;
}

interface ChannelLogoProps {
    src?: string;
    name: string;
    className?: string;
    iconSize?: string;
}

function ChannelLogo({
    src,
    name,
    className = 'h-full w-full object-contain',
    iconSize = 'h-5 w-5',
}: ChannelLogoProps) {
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const isFailed = !src || failedSrc === src;

    if (isFailed) {
        const cleanName = name.replace(/\s*(HD|FHD)\s*$/i, '');
        const initials = cleanName
            .split(' ')
            .filter(Boolean)
            .map((w) => w[0])
            .join('')
            .slice(0, 3)
            .toUpperCase();

        return (
            <div className="flex h-full w-full items-center justify-center rounded bg-linear-to-br from-zinc-800 to-zinc-950 text-[11px] font-black tracking-wider text-zinc-300 select-none">
                {initials || <Tv className={cn(iconSize, 'text-zinc-400')} />}
            </div>
        );
    }

    return (
        <img
            src={src}
            alt=""
            loading="lazy"
            onError={() => setFailedSrc(src)}
            className={className}
        />
    );
}

export default function LiveTv({
    channels = [],
    categories = [],
    initialChannelId,
    initialCategory = 'all',
}: LiveTvProps) {
    const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
    const [searchQuery, setSearchQuery] = useState<string>('');

    // Channel yang sedang aktif diputar
    const [activeChannelId, setActiveChannelId] = useState<string>(() => {
        if (initialChannelId && channels.some((c) => c.id === initialChannelId)) {
            return initialChannelId;
        }
        return channels[0]?.id ?? '';
    });

    const activeChannel = useMemo(() => {
        return channels.find((c) => c.id === activeChannelId) ?? channels[0];
    }, [channels, activeChannelId]);

    // State Video Player (Murni HTML5 Native Player Tunggal)
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const hlsRef = useRef<Hls | null>(null);
    const [isPlaying, setIsPlaying] = useState<boolean>(true);
    const [isMuted, setIsMuted] = useState<boolean>(false);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [hasError, setHasError] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string>('');
    const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

    // Layar penuh versi CSS untuk TV. Fullscreen API di WebView TV tidak
    // selalu tersedia, sedangkan pemutar yang memenuhi jendela cukup karena
    // aplikasi TV sendiri sudah memenuhi layar.
    const [isExpanded, setIsExpanded] = useState<boolean>(false);
    const isTheater = isFullscreen || isExpanded;
    const isTv = useTvMode();
    const playerContainerRef = useRef<HTMLDivElement | null>(null);

    // Kontrol UI mengambang di player
    const [showPlayerControls, setShowPlayerControls] = useState<boolean>(true);
    const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Filter daftar channel berdasarkan kategori dan pencarian
    const filteredChannels = useMemo(() => {
        return channels.filter((channel) => {
            const matchesCategory =
                selectedCategory === 'all' || channel.category === selectedCategory;
            const matchesQuery =
                !searchQuery.trim() ||
                channel.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                channel.description?.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesCategory && matchesQuery;
        });
    }, [channels, selectedCategory, searchQuery]);

    // Timer sembunyikan kontrol player otomatis
    const resetControlsTimer = useCallback(() => {
        setShowPlayerControls(true);
        if (controlsTimeoutRef.current) {
            clearTimeout(controlsTimeoutRef.current);
        }
        controlsTimeoutRef.current = setTimeout(() => {
            setShowPlayerControls(false);
        }, 3500);
    }, []);

    // Screen Wake Lock (Layar tidak sleep saat nonton TV)
    useEffect(() => {
        let wakeLock: { release: () => Promise<void> } | null = null;
        const requestWakeLock = async () => {
            if ('wakeLock' in navigator && document.visibilityState === 'visible') {
                try {
                    const nav = navigator as unknown as {
                        wakeLock: {
                            request: (type: string) => Promise<{ release: () => Promise<void> }>;
                        };
                    };
                    wakeLock = await nav.wakeLock.request('screen');
                } catch {
                    // Abaikan jika tidak didukung
                }
            }
        };
        requestWakeLock();

        const handleVisChange = () => {
            if (document.visibilityState === 'visible') {
                requestWakeLock();
            }
        };
        document.addEventListener('visibilitychange', handleVisChange);

        return () => {
            document.removeEventListener('visibilitychange', handleVisChange);
            if (wakeLock) {
                wakeLock.release().catch(() => {});
            }
        };
    }, []);

    // Deteksi Orientasi Layar (Potret vs Lanskap)
    const [isLandscape, setIsLandscape] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        return window.innerWidth > window.innerHeight;
    });

    useEffect(() => {
        const handleResize = () => {
            setIsLandscape(window.innerWidth > window.innerHeight);
        };
        window.addEventListener('resize', handleResize);
        window.addEventListener('orientationchange', handleResize);

        let removeOrientationListener: (() => void) | null = null;
        try {
            ScreenOrientation.addListener('screenOrientationChange', (res) => {
                setIsLandscape(res.type.includes('landscape'));
            })
                .then((h) => {
                    removeOrientationListener = () => h.remove();
                })
                .catch(() => {});
        } catch {
            // Bukan native Capacitor
        }

        return () => {
            window.removeEventListener('resize', handleResize);
            window.removeEventListener('orientationchange', handleResize);
            if (removeOrientationListener) {
                removeOrientationListener();
            }
            try {
                ScreenOrientation.unlock().catch(() => {});
            } catch {
                // Abaikan kesalahan unlock
            }
        };
    }, []);

    // Tombol Putar Layar (Screen Rotation Toggle)
    const toggleRotation = useCallback(async () => {
        const nextLandscape = !isLandscape;
        setIsLandscape(nextLandscape);
        resetControlsTimer();

        try {
            if (nextLandscape) {
                await ScreenOrientation.lock({ orientation: 'landscape' });
            } else {
                await ScreenOrientation.lock({ orientation: 'portrait' });
            }
            return;
        } catch {
            // Native lock gagal atau bukan runtime Capacitor
        }

        try {
            const so = (
                screen as unknown as {
                    orientation?: {
                        lock: (orientation: string) => Promise<void>;
                    };
                }
            ).orientation;
            if (so && typeof so.lock === 'function') {
                await so.lock(nextLandscape ? 'landscape' : 'portrait');
                return;
            }
        } catch {
            // Web screen orientation lock gagal
        }

        try {
            if (nextLandscape && !document.fullscreenElement) {
                document.documentElement.requestFullscreen?.().catch(() => {});
            } else if (!nextLandscape && document.fullscreenElement) {
                document.exitFullscreen?.().catch(() => {});
            }
        } catch {
            // Fullscreen fallback
        }
    }, [isLandscape, resetControlsTimer]);

    // Pelacak Fullscreen
    useEffect(() => {
        const handleFsChange = () => {
            setIsFullscreen(Boolean(document.fullscreenElement));
        };
        document.addEventListener('fullscreenchange', handleFsChange);
        return () => document.removeEventListener('fullscreenchange', handleFsChange);
    }, []);

    const toggleFullscreen = useCallback(async () => {
        if (isTv) {
            setIsExpanded((expanded) => !expanded);

            return;
        }

        try {
            if (!document.fullscreenElement) {
                const el = document.getElementById('live-player-container');
                if (el?.requestFullscreen) {
                    await el.requestFullscreen();
                } else if (document.documentElement.requestFullscreen) {
                    await document.documentElement.requestFullscreen();
                }
            } else {
                if (document.exitFullscreen) {
                    await document.exitFullscreen();
                }
            }
        } catch {
            // Fullscreen gagal
        }
    }, [isTv]);

    // Tombol fisik Back di Android: keluar dari layar penuh lebih dulu, baru
    // kembali ke beranda.
    useBackHandler(() => router.visit('/'));
    useBackHandler(() => void toggleFullscreen(), {
        enabled: isTheater,
        overlay: true,
    });

    // Saat layar penuh, remote hanya bergerak di antara kontrol pemutar.
    // Daftar kanal di belakangnya masih ada di DOM dan tidak boleh dituju.
    useFocusScope(playerContainerRef, isTheater);

    // Muat & Putar Siaran HLS saat Channel Aktif Berubah
    const loadStream = useCallback((streamUrl: string) => {
        const video = videoRef.current;
        if (!video || !streamUrl) return;

        setIsLoading(true);
        setHasError(false);
        setErrorMessage('');

        // Halaman HTTPS tidak boleh memuat siaran HTTP (mixed content), dan
        // peramban menolaknya tanpa pesan. Aplikasi Android mengizinkannya.
        if (
            window.location.protocol === 'https:' &&
            streamUrl.startsWith('http://') &&
            !/Android.*; wv\)/.test(navigator.userAgent)
        ) {
            if (hlsRef.current) {
                hlsRef.current.destroy();
                hlsRef.current = null;
            }
            setHasError(true);
            setErrorMessage(
                'Kanal ini hanya menyediakan siaran HTTP, yang diblokir peramban di situs HTTPS. Buka lewat aplikasi Android.',
            );
            setIsLoading(false);

            return;
        }

        // Prioritaskan suara langsung aktif (unmuted)
        video.muted = false;
        video.volume = 1.0;
        setIsMuted(false);

        if (Hls.isSupported()) {
            if (hlsRef.current) {
                hlsRef.current.destroy();
                hlsRef.current = null;
            }

            const hls = new Hls({
                enableWorker: true,
                lowLatencyMode: false,
                backBufferLength: 30,
                maxBufferLength: 30,
                maxMaxBufferLength: 60,
                liveSyncDurationCount: 3,
                liveMaxLatencyDurationCount: 6,
            });

            hlsRef.current = hls;
            hls.loadSource(streamUrl);
            hls.attachMedia(video);

            hls.on(Hls.Events.MANIFEST_PARSED, () => {
                setIsLoading(false);
                video.muted = false;
                video.volume = 1.0;
                video.play()
                    .then(() => {
                        setIsPlaying(true);
                        setIsMuted(false);
                    })
                    .catch(() => {
                        // Jika cold-load dicegah oleh browser autoplay policy tanpa interaksi user,
                        // fallback mute agar video tetap mulai jalan (tidak macet)
                        video.muted = true;
                        setIsMuted(true);
                        video.play().catch(() => {});
                    });
            });

            // Dulu galat jaringan fatal diulang tanpa batas, jadi kanal yang
            // mati di sumbernya hanya menampilkan lingkaran memuat selamanya.
            // Sekarang dicoba ulang dua kali, lalu pemirsa diberi tahu.
            let networkRetries = 0;
            let mediaRecoveries = 0;
            let hasBuffered = false;

            const fail = (message: string) => {
                if (hlsRef.current !== hls) return;

                window.clearTimeout(watchdog);
                setHasError(true);
                setErrorMessage(message);
                setIsLoading(false);
                hls.destroy();
                hlsRef.current = null;
            };

            // Daftar putar bisa terbaca padahal potongan videonya tidak
            // pernah datang. Tanpa batas waktu, layar hanya hitam.
            const watchdog = window.setTimeout(() => {
                if (!hasBuffered) {
                    fail(
                        'Siaran tidak merespons. Kanal ini kemungkinan sedang tidak mengudara.',
                    );
                }
            }, 20000);

            hls.on(Hls.Events.FRAG_BUFFERED, () => {
                hasBuffered = true;
                networkRetries = 0;
                window.clearTimeout(watchdog);
                setIsLoading(false);
            });

            hls.on(Hls.Events.DESTROYING, () => {
                window.clearTimeout(watchdog);
            });

            hls.on(Hls.Events.ERROR, (_event, data) => {
                if (!data.fatal) return;

                if (
                    data.type === Hls.ErrorTypes.NETWORK_ERROR &&
                    networkRetries < 2
                ) {
                    networkRetries += 1;
                    const isManifest =
                        data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR ||
                        data.details === Hls.ErrorDetails.MANIFEST_LOAD_TIMEOUT;

                    window.setTimeout(() => {
                        if (hlsRef.current !== hls) return;

                        if (isManifest) {
                            hls.loadSource(streamUrl);
                        } else {
                            hls.startLoad();
                        }
                    }, 1500);

                    return;
                }

                if (
                    data.type === Hls.ErrorTypes.MEDIA_ERROR &&
                    mediaRecoveries < 2
                ) {
                    mediaRecoveries += 1;
                    hls.recoverMediaError();

                    return;
                }

                fail(
                    data.type === Hls.ErrorTypes.NETWORK_ERROR
                        ? 'Siaran tidak bisa dijangkau. Sumbernya sedang mati atau menolak diputar dari sini.'
                        : 'Siaran sedang mengalami gangguan atau offline sementara.',
                );
            });
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            // Dukungan native HLS di Apple Safari / iOS
            video.src = streamUrl;
            video.muted = false;
            video.volume = 1.0;
            video.addEventListener('loadedmetadata', () => {
                setIsLoading(false);
                video.play()
                    .then(() => {
                        setIsPlaying(true);
                        setIsMuted(false);
                    })
                    .catch(() => {
                        video.muted = true;
                        setIsMuted(true);
                        video.play().catch(() => {});
                    });
            });
            video.addEventListener('error', () => {
                setHasError(true);
                setErrorMessage('Siaran tidak dapat dimuat pada peramban ini.');
                setIsLoading(false);
            });
        } else {
            setHasError(true);
            setErrorMessage('Peramban Anda tidak mendukung pemutaran siaran HLS langsung.');
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        const streamUrl = activeChannel?.stream_url;
        if (streamUrl) {
            const timer = setTimeout(() => {
                loadStream(streamUrl);
            }, 0);
            return () => {
                clearTimeout(timer);
                if (hlsRef.current) {
                    hlsRef.current.destroy();
                    hlsRef.current = null;
                }
            };
        }

        return () => {
            if (hlsRef.current) {
                hlsRef.current.destroy();
                hlsRef.current = null;
            }
        };
    }, [activeChannel, loadStream]);

    // Ganti channel (channel zapping)
    const selectChannel = useCallback((channel: LiveChannel) => {
        if (channel.id === activeChannelId) return;
        setActiveChannelId(channel.id);
        // Pastikan langsung bersuara pada interaksi klik user
        setIsMuted(false);
        if (videoRef.current) {
            videoRef.current.muted = false;
            videoRef.current.volume = 1.0;
        }
        resetControlsTimer();
    }, [activeChannelId, resetControlsTimer]);

    // Tombol Next / Prev Channel
    const currentIndex = useMemo(() => {
        return channels.findIndex((c) => c.id === activeChannelId);
    }, [channels, activeChannelId]);

    const handleNextChannel = useCallback(() => {
        if (channels.length === 0) return;
        const nextIdx = (currentIndex + 1) % channels.length;
        selectChannel(channels[nextIdx]);
    }, [channels, currentIndex, selectChannel]);

    const handlePrevChannel = useCallback(() => {
        if (channels.length === 0) return;
        const prevIdx = (currentIndex - 1 + channels.length) % channels.length;
        selectChannel(channels[prevIdx]);
    }, [channels, currentIndex, selectChannel]);

    // Toggle Play/Pause
    const togglePlay = useCallback(() => {
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) {
            video.muted = false;
            video.volume = 1.0;
            setIsMuted(false);
            video.play().then(() => setIsPlaying(true)).catch(() => {});
        } else {
            video.pause();
            setIsPlaying(false);
        }
        resetControlsTimer();
    }, [resetControlsTimer]);

    // Toggle Mute
    const toggleMute = useCallback(() => {
        const video = videoRef.current;
        if (!video) return;
        video.muted = !video.muted;
        setIsMuted(video.muted);
        resetControlsTimer();
    }, [resetControlsTimer]);

    // Unmute langsung
    const handleUnmute = useCallback(() => {
        const video = videoRef.current;
        if (!video) return;
        video.muted = false;
        video.volume = 1.0;
        setIsMuted(false);
        resetControlsTimer();
    }, [resetControlsTimer]);

    // Tombol khusus remote: ganti kanal dan putar/jeda bekerja dari mana pun
    // fokusnya berada. Tombol apa pun juga memunculkan kontrol pemutar.
    useEffect(() => {
        if (!isTv) {
            return;
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            resetControlsTimer();

            switch (event.key) {
                case 'ChannelUp':
                case 'PageUp':
                    event.preventDefault();
                    handlePrevChannel();
                    break;
                case 'ChannelDown':
                case 'PageDown':
                    event.preventDefault();
                    handleNextChannel();
                    break;
                case 'MediaPlayPause':
                case 'MediaPlay':
                case 'MediaPause':
                    event.preventDefault();
                    togglePlay();
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyDown);

        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isTv, resetControlsTimer, handlePrevChannel, handleNextChannel, togglePlay]);

    // Di layar penuh, panah atas/bawah tidak punya tujuan di bilah kontrol
    // yang mendatar, jadi dipakai untuk pindah kanal seperti remote TV biasa.
    useEffect(() => {
        const container = playerContainerRef.current;

        if (!container || !isTheater) {
            return;
        }

        const handleEdge = (event: Event) => {
            const { direction } = (event as CustomEvent<TvEdgeEventDetail>).detail;

            if (direction === 'up') {
                event.preventDefault();
                handlePrevChannel();
            } else if (direction === 'down') {
                event.preventDefault();
                handleNextChannel();
            }
        };

        container.addEventListener(TV_EDGE_EVENT, handleEdge);

        return () => container.removeEventListener(TV_EDGE_EVENT, handleEdge);
    }, [isTheater, handlePrevChannel, handleNextChannel]);

    return (
        <div className="min-h-screen bg-(--cinema-base) text-(--cinema-ink) flex flex-col font-sans select-none overflow-x-hidden">
            <Head title={`Live TV: ${activeChannel?.name ?? 'Siaran Langsung'} - Netflix`} />

            {/* Navbar Utama (Hanya terlihat di mode normal, disembunyikan saat fullscreen) */}
            {!isTheater && <Navbar activePath="/live-tv" />}

            <main className={cn('flex-1 flex flex-col', !isTheater && 'pt-16')}>
                {/* GRID UTAMA LIVE TV. Di TV (lebar sekitar 960px) pemutar dan
                    daftar kanal berdampingan, supaya ganti kanal tidak perlu
                    menggulir ke bawah pemutar. */}
                <div className="flex-1 w-full max-w-7xl mx-auto p-3 sm:p-5 lg:p-8 flex flex-col lg:flex-row gap-5 lg:gap-8 tv:flex-row">
                    {/* KOLOM KIRI / ATAS: PEMUTAR VIDEO LIVE */}
                    <div className="flex-1 flex flex-col min-w-0">
                        <div
                            ref={playerContainerRef}
                            id="live-player-container"
                            onMouseMove={resetControlsTimer}
                            onTouchStart={resetControlsTimer}
                            className={cn(
                                'relative aspect-video w-full bg-black rounded-xl overflow-hidden shadow-2xl border border-white/10 group',
                                isTheater && 'fixed inset-0 z-50 h-screen w-screen rounded-none border-none aspect-auto',
                            )}
                        >
                            {/* Video Element Tunggal (Murni Native HTML5 Video - Tanpa Iframe) */}
                            <video
                                ref={videoRef}
                                playsInline
                                className="h-full w-full object-contain bg-black cursor-pointer"
                                onClick={isMuted ? handleUnmute : togglePlay}
                            />

                            {/* Tombol Cepat Unmute jika Autoplay Awal Terbisukan oleh Kebijakan Browser */}
                            {isMuted && !isLoading && (
                                <button
                                    type="button"
                                    onClick={handleUnmute}
                                    className="cinema-focus absolute top-14 left-4 z-30 flex min-h-11 items-center gap-2 rounded-full bg-red-600/90 px-4 text-sm font-bold text-white shadow-xl backdrop-blur-md hover:bg-red-600 transition active:scale-95 border border-white/20"
                                >
                                    <VolumeX className="h-4 w-4" />
                                    <span>Nyalakan suara</span>
                                </button>
                            )}

                            {/* Loading Spinner */}
                            {isLoading && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-xs gap-3 z-20 pointer-events-none">
                                    <Loader2 className="h-10 w-10 animate-spin text-[#E50914]" />
                                    <span className="text-xs font-semibold text-zinc-300">
                                        Menghubungkan ke siaran {activeChannel?.name}...
                                    </span>
                                </div>
                            )}

                            {/* Error Fallback State */}
                            {hasError && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/90 p-6 text-center gap-3 z-25">
                                    <Radio className="h-12 w-12 text-red-500 animate-pulse" />
                                    <h3 className="text-base font-bold text-white">
                                        Siaran Tidak Dapat Dimuat
                                    </h3>
                                    <p className="text-xs text-zinc-400 max-w-md">
                                        {errorMessage || 'Server penyedia siaran sedang offline atau mengalami gangguan.'}
                                    </p>
                                    <div className="flex items-center gap-2 mt-2">
                                        {activeChannel?.stream_url && (
                                            <button
                                                type="button"
                                                onClick={() => activeChannel.stream_url && loadStream(activeChannel.stream_url)}
                                                className="cinema-focus flex min-h-11 items-center gap-1.5 rounded-full bg-[#E50914] px-4 text-sm font-bold text-white hover:bg-red-700 transition active:scale-95"
                                            >
                                                <RotateCw className="h-3.5 w-3.5" />
                                                <span>Coba Lagi</span>
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={handleNextChannel}
                                            className="cinema-focus flex min-h-11 items-center gap-1.5 rounded-full bg-white/10 px-4 text-sm font-bold text-white hover:bg-white/20 transition active:scale-95"
                                        >
                                            <ChevronRight className="h-4 w-4" />
                                            <span>Channel Berikutnya</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Top Watermark & Live Badge (Selalu Tampil / Sinematik) */}
                            <div className="absolute top-3 inset-x-3.5 flex items-center justify-between pointer-events-none z-20">
                                <div className="flex items-center gap-2">
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600/90 px-2.5 py-0.5 text-xs font-black tracking-wider text-white shadow-md backdrop-blur-md animate-pulse">
                                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                        LIVE
                                    </span>
                                    {activeChannel?.badge && (
                                        <span className="rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-bold text-zinc-300 border border-white/10 backdrop-blur-md">
                                            {activeChannel.badge}
                                        </span>
                                    )}
                                </div>

                                <div className="flex items-center gap-2 bg-black/60 px-2.5 py-1 rounded-full border border-white/15 backdrop-blur-md">
                                    <div className="flex h-4 max-w-15 shrink-0 items-center justify-center">
                                        <ChannelLogo
                                            src={activeChannel?.logo}
                                            name={activeChannel?.name || ''}
                                            className="h-4 w-auto object-contain max-w-15"
                                            iconSize="h-3 w-3"
                                        />
                                    </div>
                                    <span className="text-xs font-bold text-white">
                                        {activeChannel?.name}
                                    </span>
                                </div>
                            </div>

                            {/* Floating Overlay Controls Bar */}
                            <div
                                className={cn(
                                    // focus-within: kontrol tidak boleh memudar
                                    // selagi salah satu tombolnya difokus remote.
                                    'absolute inset-x-0 bottom-0 z-30 bg-linear-to-t from-black/95 via-black/70 to-transparent p-3 sm:p-4 flex items-center justify-between transition-opacity duration-300 focus-within:opacity-100 focus-within:pointer-events-auto',
                                    // Di TV kontrol selalu tampil: kontrol yang
                                    // transparan tidak bisa dituju panah remote.
                                    showPlayerControls || !isPlaying || isTv ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none',
                                )}
                            >
                                {/* Sisi Kiri: Play/Pause, Channel Switcher & Volume */}
                                <div className="flex items-center gap-2 sm:gap-3">
                                    <button
                                        type="button"
                                        onClick={togglePlay}
                                        aria-label={isPlaying ? 'Jeda' : 'Putar'}
                                        className="cinema-focus flex h-9 w-9 sm:h-10 sm:w-10 pointer-coarse:h-11 pointer-coarse:w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 text-white transition active:scale-95 border border-white/10"
                                    >
                                        {isPlaying ? <span className="h-3 w-3 bg-white block rounded-xs" /> : <Play className="h-4 w-4 fill-white" />}
                                    </button>

                                    <div className="flex items-center gap-1 bg-black/50 rounded-full border border-white/10 p-0.5">
                                        <button
                                            type="button"
                                            onClick={handlePrevChannel}
                                            aria-label="Channel Sebelumnya"
                                            title="Channel Sebelumnya"
                                            className="cinema-focus flex h-8 w-8 pointer-coarse:h-11 pointer-coarse:w-11 items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition active:scale-95"
                                        >
                                            <ChevronLeft className="h-4 w-4" />
                                        </button>
                                        <span className="text-xs font-bold text-zinc-300 px-0.5 min-w-6 text-center">
                                            {currentIndex + 1}/{channels.length}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleNextChannel}
                                            aria-label="Channel Berikutnya"
                                            title="Channel Berikutnya"
                                            className="cinema-focus flex h-8 w-8 pointer-coarse:h-11 pointer-coarse:w-11 items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition active:scale-95"
                                        >
                                            <ChevronRight className="h-4 w-4" />
                                        </button>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={toggleMute}
                                        aria-label={isMuted ? 'Nyalakan Suara' : 'Bisukan Suara'}
                                        className="cinema-focus flex h-9 w-9 pointer-coarse:h-11 pointer-coarse:w-11 items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition active:scale-95"
                                    >
                                        {isMuted ? <VolumeX className="h-4 w-4 text-red-500" /> : <Volume2 className="h-4 w-4" />}
                                    </button>
                                </div>

                                {/* Sisi Kanan: Putar Layar & Fullscreen */}
                                <div className="flex items-center gap-1.5 sm:gap-2">
                                    <button
                                        type="button"
                                        onClick={toggleRotation}
                                        aria-label={isLandscape ? 'Mode Potret' : 'Putar Layar ke Lanskap'}
                                        title={isLandscape ? 'Mode Potret' : 'Putar Layar'}
                                        className="cinema-focus flex h-8 sm:h-9 pointer-coarse:h-11 pointer-coarse:min-w-11 items-center justify-center gap-1 rounded-full bg-white/15 px-2.5 sm:px-3 text-xs font-semibold text-white border border-white/15 transition hover:bg-white/25 active:scale-95 tv:hidden"
                                    >
                                        <RotateCw className="h-3.5 w-3.5" />
                                        <span className="hidden xs:inline">{isLandscape ? 'Potret' : 'Putar'}</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={toggleFullscreen}
                                        aria-label={isTheater ? 'Keluar Layar Penuh' : 'Layar Penuh'}
                                        className="cinema-focus flex h-8 w-8 sm:h-9 sm:w-9 pointer-coarse:h-11 pointer-coarse:w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 text-white transition active:scale-95 border border-white/15"
                                    >
                                        {isTheater ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Info Detail Channel yang Sedang Tayang */}
                        <div className="mt-4 rounded-xl border border-white/10 bg-zinc-900/60 p-4 backdrop-blur-xs flex items-start gap-3.5">
                            <div className="h-12 w-12 shrink-0 rounded-lg bg-black/80 border border-white/15 p-1.5 flex items-center justify-center overflow-hidden">
                                <ChannelLogo
                                    src={activeChannel?.logo}
                                    name={activeChannel?.name || ''}
                                    className="h-full w-full object-contain"
                                    iconSize="h-6 w-6"
                                />
                            </div>

                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                    <h1 className="text-base sm:text-lg font-bold text-white truncate">
                                        {activeChannel?.name}
                                    </h1>
                                    <span className="rounded bg-[#E50914]/20 border border-[#E50914]/50 px-2 py-0.5 text-[11px] font-bold text-red-400 uppercase">
                                        {activeChannel?.category}
                                    </span>
                                </div>
                                <p className="mt-1 text-xs text-zinc-400 line-clamp-2">
                                    {activeChannel?.description || 'Menayangkan program siaran langsung berkualitas.'}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* KOLOM KANAN / BAWAH: DAFTAR CHANNEL & KATEGORI (EPG Mini) */}
                    <div className="w-full lg:w-96 flex flex-col gap-4 tv:w-72 tv:shrink-0">
                        {/* Filter Kategori Chips */}
                        <div
                            data-tv-row
                            className="flex items-center gap-1.5 overflow-x-auto p-1 no-scrollbar"
                        >
                            {categories.map((cat) => {
                                const isSelected = selectedCategory === cat.id;
                                return (
                                    <button
                                        key={cat.id}
                                        type="button"
                                        onClick={() => setSelectedCategory(cat.id)}
                                        className={cn(
                                            'cinema-focus flex min-h-8 shrink-0 items-center rounded-full px-3 text-xs font-semibold transition active:scale-95 pointer-coarse:min-h-11 pointer-coarse:px-4 pointer-coarse:text-sm tv:min-h-10 tv:text-sm',
                                            isSelected
                                                ? 'bg-[#E50914] text-white shadow-md'
                                                : 'bg-zinc-900/80 text-zinc-400 hover:bg-zinc-800 hover:text-white border border-white/5',
                                        )}
                                    >
                                        {cat.name}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Bilah Pencarian Channel */}
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Cari nama channel TV..."
                                aria-label="Cari channel"
                                className="cinema-focus min-h-11 w-full rounded-lg border border-white/20 bg-zinc-900/80 py-2 pr-3 pl-9 text-sm text-white placeholder-zinc-400 focus:border-[#E50914]"
                            />
                        </div>

                        {/* List Channel Cards (Scrollable) */}
                        {/* p-1 memberi ruang bagi cincin fokus remote, yang
                            kalau tidak terpotong oleh wadah gulir ini. */}
                        <div className="space-y-2 max-h-130 overflow-y-auto no-scrollbar p-1 tv:max-h-[calc(100dvh-13rem)]">
                            {filteredChannels.length === 0 ? (
                                <div className="p-8 text-center text-sm text-zinc-400">
                                    Tidak ada channel yang cocok dengan pencarian Anda.
                                </div>
                            ) : (
                                filteredChannels.map((channel) => {
                                    const isCurrent = channel.id === activeChannelId;
                                    return (
                                        <div
                                            key={channel.id}
                                            onClick={() => selectChannel(channel)}
                                            role="button"
                                            tabIndex={0}
                                            aria-current={isCurrent ? 'true' : undefined}
                                            // Remote mulai dari kanal yang
                                            // sedang tayang: atas/bawah lalu OK
                                            // langsung berganti kanal.
                                            data-tv-autofocus={isCurrent ? true : undefined}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    selectChannel(channel);
                                                }
                                            }}
                                            className={cn(
                                                'cinema-focus group flex items-center gap-3 rounded-lg border p-2.5 cursor-pointer transition',
                                                isCurrent
                                                    ? 'border-[#E50914] bg-[#E50914]/10 shadow-md ring-1 ring-[#E50914]/40'
                                                    : 'border-white/5 bg-zinc-900/50 hover:border-white/20 hover:bg-zinc-900',
                                            )}
                                        >
                                            {/* Channel Logo */}
                                            <div className="relative h-10 w-12 shrink-0 rounded bg-black/70 border border-white/10 p-1 flex items-center justify-center overflow-hidden">
                                                <ChannelLogo
                                                    src={channel.logo}
                                                    name={channel.name}
                                                    className="h-full w-full object-contain"
                                                    iconSize="h-4 w-4"
                                                />
                                                {isCurrent && (
                                                    <span className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-red-600 animate-pulse" />
                                                )}
                                            </div>

                                            {/* Channel Info */}
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-1">
                                                    <p
                                                        className={cn(
                                                            'truncate text-sm font-bold',
                                                            isCurrent ? 'text-red-400' : 'text-white',
                                                        )}
                                                    >
                                                        {channel.name}
                                                    </p>
                                                    {channel.badge && (
                                                        <span className="shrink-0 text-[11px] font-bold text-zinc-400 bg-white/5 px-1 py-0.5 rounded">
                                                            {channel.badge}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="mt-0.5 truncate text-xs text-zinc-400">
                                                    {channel.description || channel.category}
                                                </p>
                                            </div>

                                            {/* Status Badge */}
                                            {isCurrent ? (
                                                <div className="flex items-center gap-1 rounded bg-[#E50914] px-1.5 py-0.5 text-[11px] font-black text-white shrink-0">
                                                    <span>DIPUTAR</span>
                                                </div>
                                            ) : (
                                                <div className="flex items-center gap-1 text-zinc-400 group-hover:text-zinc-200 shrink-0" aria-hidden="true">
                                                    <Play className="h-3 w-3" />
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
