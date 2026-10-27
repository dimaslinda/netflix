import { useEffect, useMemo, useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import { loadYoutubeIframeApi, withPlayerApi } from '@/lib/youtube-iframe-api';

interface TrailerBackdropProps {
    /** Alamat sematan YouTube dari server, termasuk parameter mute. */
    src: string;
    title: string;
    className?: string;
    /** Dikabari setiap kali cuplikan mulai atau berhenti tampil. */
    onVisibleChange?: (visible: boolean) => void;
}

/**
 * Cuplikan YouTube sebagai latar dekoratif di atas seni kunci.
 *
 * Iframe tetap transparan sampai pemutarnya melapor sedang berputar. Bila
 * cuplikan diblokir, dilarang disematkan, atau skrip YouTube gagal dimuat,
 * iframe tidak pernah muncul dan gambar di bawahnya tetap terlihat. Cuplikan
 * yang selesai juga disembunyikan lagi, supaya layar akhir YouTube tidak
 * menutupi judul.
 */
export default function TrailerBackdrop({
    src,
    title,
    className,
    onVisibleChange,
}: TrailerBackdropProps) {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const [visibleSrc, setVisibleSrc] = useState<string | null>(null);
    const playerSrc = useMemo(() => withPlayerApi(src), [src]);

    // Diturunkan dari alamat, bukan disetel ulang di efek: alamat baru
    // (misalnya sesudah tombol suara ditekan) otomatis mulai tersembunyi lagi.
    const isVisible = visibleSrc === playerSrc;

    useEffect(() => {
        onVisibleChange?.(isVisible);
    }, [isVisible, onVisibleChange]);

    useEffect(() => {
        const iframe = iframeRef.current;

        if (!iframe) {
            return;
        }

        let cancelled = false;

        loadYoutubeIframeApi()
            .then((YT) => {
                if (cancelled) {
                    return;
                }

                new YT.Player(iframe, {
                    events: {
                        onStateChange: ({ data }) => {
                            if (cancelled) {
                                return;
                            }

                            if (data === YT.PlayerState.PLAYING) {
                                setVisibleSrc(playerSrc);
                            } else if (data === YT.PlayerState.ENDED) {
                                setVisibleSrc(null);
                            }
                        },
                        onError: () => {
                            if (!cancelled) {
                                setVisibleSrc(null);
                            }
                        },
                    },
                });
            })
            .catch(() => {
                // Tanpa API, cuplikan tidak pernah ditampilkan. Seni kunci
                // tetap jadi latar, jadi tidak ada yang perlu dilaporkan.
            });

        return () => {
            cancelled = true;
        };
    }, [playerSrc]);

    return (
        <iframe
            ref={iframeRef}
            src={playerSrc}
            title={`Cuplikan ${title}`}
            allow="autoplay; encrypted-media"
            // Latar dekoratif tanpa interaksi. Bila iframe bisa difokus, remote
            // TV yang masuk ke dalamnya tidak bisa keluar lagi.
            tabIndex={-1}
            aria-hidden="true"
            className={cn(
                'pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-700',
                isVisible ? 'opacity-100' : 'opacity-0',
                className,
            )}
        />
    );
}
