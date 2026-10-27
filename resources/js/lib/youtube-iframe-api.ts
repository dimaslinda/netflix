/**
 * Pemuat YouTube IFrame Player API.
 *
 * Dipakai hanya untuk satu hal: mengetahui apakah cuplikan benar-benar
 * berputar. Banyak cuplikan diblokir per wilayah atau melarang disematkan, dan
 * tanpa kabar dari pemutarnya iframe menampilkan "Video ini tidak tersedia"
 * persis di belakang judul.
 *
 * Skrip dimuat sekali per halaman dan dipakai bersama oleh semua cuplikan.
 */

export interface YoutubePlayerEvent {
    data: number;
}

export interface YoutubePlayerOptions {
    events?: {
        onStateChange?: (event: YoutubePlayerEvent) => void;
        onError?: (event: YoutubePlayerEvent) => void;
    };
}

export interface YoutubeNamespace {
    Player: new (
        element: HTMLIFrameElement,
        options: YoutubePlayerOptions,
    ) => unknown;
    PlayerState: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
    };
}

declare global {
    interface Window {
        YT?: YoutubeNamespace;
        onYouTubeIframeAPIReady?: () => void;
    }
}

let apiPromise: Promise<YoutubeNamespace> | null = null;

export function loadYoutubeIframeApi(): Promise<YoutubeNamespace> {
    if (typeof window === 'undefined') {
        return Promise.reject(
            new Error('YouTube API hanya berjalan di peramban.'),
        );
    }

    if (window.YT?.Player) {
        return Promise.resolve(window.YT);
    }

    apiPromise ??= new Promise<YoutubeNamespace>((resolve, reject) => {
        const previous = window.onYouTubeIframeAPIReady;

        window.onYouTubeIframeAPIReady = () => {
            previous?.();

            if (window.YT) {
                resolve(window.YT);
            }
        };

        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        script.onerror = () => {
            // Biarkan percobaan berikutnya memuat ulang, misalnya sesudah
            // koneksi kembali.
            apiPromise = null;
            reject(new Error('Skrip YouTube tidak termuat.'));
        };
        document.head.appendChild(script);
    });

    return apiPromise;
}

/**
 * Tambahkan parameter yang dibutuhkan API ke alamat sematan dari server.
 * origin wajib ada supaya pemutar mau mengirim kabar keadaannya ke halaman ini.
 */
export function withPlayerApi(embedUrl: string): string {
    try {
        const url = new URL(embedUrl, window.location.origin);
        url.searchParams.set('enablejsapi', '1');
        url.searchParams.set('playsinline', '1');
        url.searchParams.set('origin', window.location.origin);

        return url.toString();
    } catch {
        return embedUrl;
    }
}
