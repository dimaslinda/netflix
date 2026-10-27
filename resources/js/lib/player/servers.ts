export interface EmbedTarget {
    id: string;
    type: 'movie' | 'tv';
    season: string;
    episode: string;
}

export interface StreamServer {
    id: string;
    name: string;
    shortName: string;
    getUrl: (target: EmbedTarget) => string;
}

/**
 * frameXTV sudah menggabungkan puluhan sumber di dalam pemutarnya dan pindah
 * sendiri ke sumber lain bila satu sumber mati. Karena itu ia dipasang sebagai
 * satu-satunya server utama.
 *
 * Semua sumber itu tetap lewat halaman dan backend frameXTV. Bila frameXTV
 * sendiri mati, semuanya ikut mati. VidLink dipanggil langsung sebagai
 * cadangan supaya pemirsa masih punya jalan keluar saat itu terjadi.
 *
 * Jalur movie/ dan tv/ ditulis eksplisit. Jalur pendek /embed/{id} menebak
 * jenis dari ada tidaknya musim, padahal id film dan serial di TMDB bisa sama.
 */
const FRAMEX_BASE_URL = 'https://framextv.cc';

const framex: StreamServer = {
    id: 'framex',
    name: 'Server Utama',
    shortName: 'Utama',
    getUrl: ({ id, type, season, episode }) =>
        type === 'tv'
            ? `${FRAMEX_BASE_URL}/embed/tv/${id}/${season}/${episode}`
            : `${FRAMEX_BASE_URL}/embed/movie/${id}`,
};

const vidlink: StreamServer = {
    id: 'vidlink',
    name: 'Server Cadangan',
    shortName: 'Cadangan',
    getUrl: ({ id, type, season, episode }) => {
        const base = 'https://vidlink.pro';
        const query = [
            'primaryColor=e50914',
            'secondaryColor=ffffff',
            'iconColor=e50914',
            'icons=default',
            'player=default',
            'title=true',
            'poster=true',
            'autoplay=false',
            'nextbutton=true',
        ].join('&');
        return type === 'tv'
            ? `${base}/tv/${id}/${season}/${episode}?${query}`
            : `${base}/movie/${id}?${query}`;
    },
};

export const STREAM_SERVERS: readonly StreamServer[] = [framex, vidlink];

export const DEFAULT_SERVER_ID = framex.id;

export function findStreamServer(serverId: string): StreamServer {
    return STREAM_SERVERS.find((server) => server.id === serverId) ?? framex;
}
