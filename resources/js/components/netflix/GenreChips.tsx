import { Link } from '@inertiajs/react';

/**
 * Deret chip genre di bawah panel pembuka beranda.
 *
 * Setiap chip menunjuk rute /browse yang sungguh terdaftar. data-tv-row
 * membuat Kiri/Kanan remote berhenti di ujung deret, sama seperti baris film.
 */
const GENRES = [
    { label: 'Laga', href: '/browse/action' },
    { label: 'Komedi', href: '/browse/comedy' },
    { label: 'Horor', href: '/browse/horror' },
    { label: 'Fiksi Ilmiah', href: '/browse/scifi' },
    { label: 'Drama Korea', href: '/browse/korean' },
    { label: 'Anime', href: '/browse/anime' },
    { label: 'Dokumenter', href: '/browse/documentaries' },
    { label: 'Anak-anak', href: '/browse/kids' },
] as const;

export default function GenreChips() {
    return (
        <nav aria-label="Jelajah menurut genre">
            <ul
                data-tv-row
                className="scrollbar-hide flex gap-2.5 overflow-x-auto px-4 py-2 md:px-12 lg:px-16"
            >
                {GENRES.map((genre) => (
                    <li key={genre.href} className="flex-none">
                        <Link
                            href={genre.href}
                            className="cinema-focus flex min-h-11 items-center rounded-full border border-[var(--cinema-line)] bg-[var(--cinema-raised)] px-5 text-sm font-medium text-[var(--cinema-ink-soft)] transition hover:border-[var(--cinema-ink-faint)] hover:text-[var(--cinema-ink)] tv:text-base"
                        >
                            {genre.label}
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
