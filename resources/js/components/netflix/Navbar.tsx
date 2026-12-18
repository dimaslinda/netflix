import { Link, router, usePage } from '@inertiajs/react';
import {
    Baby,
    Bookmark,
    ChevronDown,
    Clapperboard,
    Clock,
    Film,
    Home,
    LogOut,
    type LucideIcon,
    Menu,
    Radio,
    Search,
    Tv,
    User as UserIcon,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { useBackHandler } from '@/hooks/use-back-handler';
import { useFocusScope } from '@/hooks/use-focus-scope';
import { useTvMode } from '@/hooks/use-tv-mode';
import { cn } from '@/lib/utils';

import BrandMark from './BrandMark';
import NetflixAvatar from './NetflixAvatar';

interface NavbarProps {
    /** Rute yang sedang aktif, dipakai untuk menandai tautan terpilih. */
    activePath?: string;
}

/**
 * Setiap tautan di sini menunjuk rute yang benar-benar terdaftar di
 * routes/web.php. Menu yang belum punya halaman tidak dipasang, karena tautan
 * buntu lebih merusak kepercayaan daripada menu yang pendek.
 */
const PRIMARY_LINKS: readonly NavLink[] = [
    { label: 'Beranda', href: '/', icon: Home },
    { label: 'Film', href: '/browse/trending', icon: Film },
    { label: 'Serial', href: '/browse/popular-tv', icon: Tv },
    { label: 'Anak-anak', href: '/browse/kids', icon: Baby },
    { label: 'Live TV', href: '/live-tv', icon: Radio, isLive: true },
    { label: 'Baru Tayang', href: '/browse/now-playing', icon: Clapperboard },
    { label: 'Daftar Saya', href: '/account?tab=bookmarks', icon: Bookmark },
];

interface NavLink {
    label: string;
    href: string;
    icon: LucideIcon;
    isLive?: boolean;
}

const GENRE_LINKS = [
    { label: 'Laga', href: '/browse/action' },
    { label: 'Komedi', href: '/browse/comedy' },
    { label: 'Horor', href: '/browse/horror' },
    { label: 'Fiksi Ilmiah', href: '/browse/scifi' },
    { label: 'Drama Korea', href: '/browse/korean' },
    { label: 'Anime', href: '/browse/anime' },
    { label: 'Dokumenter', href: '/browse/documentaries' },
] as const;

interface AuthUser {
    id: number;
    name: string;
    email: string;
    avatar?: string;
}

export default function Navbar({ activePath }: NavbarProps) {
    const { auth } = usePage<{ auth?: { user?: AuthUser | null } }>().props;
    const user = auth?.user;
    const isTv = useTvMode();

    const [isScrolled, setIsScrolled] = useState(false);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const profileRef = useRef<HTMLDivElement>(null);
    const profileMenuRef = useRef<HTMLDivElement>(null);
    const mobileMenuRef = useRef<HTMLElement>(null);

    // Menu profil dan laci navigasi adalah lapisan: remote tidak keluar dari
    // dalamnya, dan Kembali/Escape menutupnya sambil mengembalikan fokus ke
    // tombol pembuka.
    useFocusScope(profileMenuRef, isProfileOpen);
    useFocusScope(mobileMenuRef, isMenuOpen);
    useBackHandler(() => setIsProfileOpen(false), {
        enabled: isProfileOpen,
        overlay: true,
    });
    useBackHandler(() => setIsMenuOpen(false), {
        enabled: isMenuOpen,
        overlay: true,
    });

    // Pantau scroll untuk memberi latar belakang pekat saat halaman bergeser
    useEffect(() => {
        const handleScroll = () => {
            setIsScrolled(window.scrollY > 10);
        };

        handleScroll();
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    // Tutup dropdown profil jika pengguna mengeklik di luar area
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                profileRef.current &&
                !profileRef.current.contains(event.target as Node)
            ) {
                setIsProfileOpen(false);
            }
        };

        if (isProfileOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isProfileOpen]);

    // Kunci scroll halaman utama ketika laci menu mobile sedang terbuka
    useEffect(() => {
        if (isMenuOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => {
            document.body.style.overflow = '';
        };
    }, [isMenuOpen]);

    // Penanda di <html>: CSS memberi ruang untuk rel kiri (TV) atau bilah tab
    // bawah (HP) hanya di halaman yang benar-benar memasang navigasi ini.
    useEffect(() => {
        document.documentElement.classList.add('layar-nav');

        return () => document.documentElement.classList.remove('layar-nav');
    }, []);

    const fallbackPath =
        activePath ??
        (typeof window !== 'undefined' ? window.location.pathname : '/');
    // "Daftar Saya" dan "Akun" sama-sama di /account dan dibedakan lewat
    // kueri, jadi alamat lengkap dicocokkan lebih dulu.
    const fullPath =
        typeof window !== 'undefined'
            ? window.location.pathname + window.location.search
            : fallbackPath;
    const resolvedActivePath = [
        ...PRIMARY_LINKS,
        ...GENRE_LINKS,
        { href: '/account' },
    ].some((link) => link.href === fullPath)
        ? fullPath
        : fallbackPath;
    const isOnSearch = resolvedActivePath === '/search';
    const accountHref = user ? '/account' : '/login';

    const handleLogout = () => {
        router.post('/logout');
    };

    const handleSearchClick = () => {
        // Di halaman cari, kunjungan ulang ke /search menghapus kueri yang
        // sedang diketik. Cukup kembalikan fokus ke kolomnya.
        if (isOnSearch) {
            document.getElementById('search-input')?.focus();

            return;
        }

        router.visit('/search');
    };

    if (isTv) {
        return (
            <TvRail
                activePath={resolvedActivePath}
                accountHref={accountHref}
                accountLabel={user ? 'Akun' : 'Masuk'}
                onSearch={handleSearchClick}
            />
        );
    }

    return (
        <>
            <header
                className={cn(
                    'fixed top-0 z-50 flex h-16 w-full items-center transition-colors duration-300',
                    isScrolled
                        ? 'bg-[var(--cinema-base)]/95 shadow-md backdrop-blur-md'
                        : 'bg-gradient-to-b from-black/80 via-black/40 to-transparent',
                )}
            >
                <nav
                    aria-label="Navigasi Utama"
                    className="flex w-full items-center px-4 md:px-12 lg:px-16"
                >
                    <Link
                        href="/"
                        aria-label="LAYAR, ke beranda"
                        className="cinema-focus rounded-sm"
                    >
                        <BrandMark />
                    </Link>

                    <ul className="ml-10 hidden items-center gap-6 lg:flex">
                        {PRIMARY_LINKS.map((link) => (
                            <li key={link.href}>
                                <Link
                                    href={link.href}
                                    aria-current={
                                        resolvedActivePath === link.href
                                            ? 'page'
                                            : undefined
                                    }
                                    className={cn(
                                        'cinema-focus relative flex h-16 items-center rounded-sm text-sm transition',
                                        resolvedActivePath === link.href
                                            ? 'font-semibold text-[var(--cinema-ink)] after:absolute after:inset-x-0 after:bottom-3.5 after:h-0.5 after:rounded-full after:bg-[var(--cinema-accent)]'
                                            : 'text-[var(--cinema-ink-soft)] hover:text-[var(--cinema-ink)]',
                                    )}
                                >
                                    {link.isLive && <LiveDot />}
                                    {link.label}
                                </Link>
                            </li>
                        ))}
                    </ul>

                    <div className="ml-auto flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleSearchClick}
                            aria-label="Cari judul"
                            aria-current={isOnSearch ? 'page' : undefined}
                            className="cinema-focus flex h-11 w-11 items-center justify-center rounded-full text-[var(--cinema-ink)] transition hover:bg-white/10"
                        >
                            <Search className="h-5 w-5" aria-hidden="true" />
                        </button>

                        {/* Bagian Akun / Autentikasi Pengguna */}
                        {user ? (
                            <div
                                className="relative hidden lg:block"
                                ref={profileRef}
                            >
                                <button
                                    type="button"
                                    onClick={() =>
                                        setIsProfileOpen((prev) => !prev)
                                    }
                                    aria-label="Menu profil akun"
                                    aria-expanded={isProfileOpen}
                                    className="cinema-focus flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-sm p-1 transition hover:opacity-85"
                                >
                                    <NetflixAvatar
                                        avatarId={user.avatar}
                                        size="sm"
                                    />
                                    <ChevronDown
                                        className={cn(
                                            'h-3.5 w-3.5 text-zinc-400 transition-transform duration-200',
                                            isProfileOpen && 'rotate-180',
                                        )}
                                        aria-hidden="true"
                                    />
                                </button>

                                {isProfileOpen && (
                                    <div
                                        ref={profileMenuRef}
                                        className="absolute right-0 mt-2 w-56 rounded-[var(--cinema-radius-panel)] border border-[var(--cinema-line)] bg-[var(--cinema-overlay)] p-1.5 shadow-2xl"
                                    >
                                        <div className="flex items-center gap-2.5 border-b border-white/10 px-3 py-2.5">
                                            <NetflixAvatar
                                                avatarId={user.avatar}
                                                size="sm"
                                            />
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-xs font-bold text-white">
                                                    {user.name}
                                                </p>
                                                <p className="truncate text-xs text-zinc-400">
                                                    {user.email}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="py-1">
                                            <Link
                                                href="/account?tab=bookmarks"
                                                onClick={() =>
                                                    setIsProfileOpen(false)
                                                }
                                                className="cinema-focus flex min-h-11 items-center gap-2.5 rounded px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white"
                                            >
                                                <Bookmark className="h-4 w-4 text-zinc-400" />
                                                <span>Daftar Saya</span>
                                            </Link>

                                            <Link
                                                href="/account?tab=history"
                                                onClick={() =>
                                                    setIsProfileOpen(false)
                                                }
                                                className="cinema-focus flex min-h-11 items-center gap-2.5 rounded px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white"
                                            >
                                                <Clock className="h-4 w-4 text-zinc-400" />
                                                <span>Riwayat Tontonan</span>
                                            </Link>

                                            <Link
                                                href="/account"
                                                onClick={() =>
                                                    setIsProfileOpen(false)
                                                }
                                                className="cinema-focus flex min-h-11 items-center gap-2.5 rounded px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white"
                                            >
                                                <UserIcon className="h-4 w-4 text-zinc-400" />
                                                <span>Pengaturan Akun</span>
                                            </Link>
                                        </div>

                                        <div className="border-t border-white/10 pt-1">
                                            <button
                                                type="button"
                                                onClick={handleLogout}
                                                className="cinema-focus flex min-h-11 w-full items-center gap-2.5 rounded px-3 py-2 text-xs font-medium text-red-400 transition hover:bg-red-500/10 hover:text-red-300 focus-visible:bg-red-500/10"
                                            >
                                                <LogOut className="h-4 w-4" />
                                                <span>Keluar</span>
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <Link
                                href="/login"
                                className="cinema-focus hidden min-h-10 items-center rounded-md bg-[var(--cinema-accent)] px-4 text-sm font-bold text-[var(--cinema-accent-ink)] transition hover:brightness-110 lg:flex"
                            >
                                Masuk
                            </Link>
                        )}

                        {/* Tombol Pemicu Menu Mobile */}
                        <button
                            type="button"
                            onClick={() => setIsMenuOpen(true)}
                            aria-label="Buka menu navigasi"
                            className="cinema-focus flex h-11 w-11 items-center justify-center rounded-full text-[var(--cinema-ink)] transition hover:bg-white/10 lg:hidden"
                        >
                            <Menu className="h-6 w-6" aria-hidden="true" />
                        </button>
                    </div>
                </nav>
            </header>

            {/* Bilah tab bawah untuk HP dan tablet: empat tujuan tersering
                dalam jangkauan jempol. Sisanya ada di laci menu. */}
            <nav
                aria-label="Navigasi cepat"
                className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--cinema-line)] bg-[var(--cinema-raised)] pb-[env(safe-area-inset-bottom)] lg:hidden"
            >
                <ul className="grid h-16 grid-cols-4">
                    <TabItem
                        label="Beranda"
                        icon={Home}
                        href="/"
                        isActive={resolvedActivePath === '/'}
                    />
                    <TabItem
                        label="Cari"
                        icon={Search}
                        href="/search"
                        isActive={isOnSearch}
                    />
                    <TabItem
                        label="Daftar Saya"
                        icon={Bookmark}
                        href="/account?tab=bookmarks"
                        isActive={
                            resolvedActivePath === '/account?tab=bookmarks'
                        }
                    />
                    <TabItem
                        label={user ? 'Akun' : 'Masuk'}
                        icon={UserIcon}
                        href={accountHref}
                        isActive={resolvedActivePath === '/account'}
                    />
                </ul>
            </nav>

            {/* Panel Samping Menu Mobile */}
            {isMenuOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Menu navigasi utama"
                    className="fixed inset-0 z-50 lg:hidden"
                >
                    <div
                        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
                        onClick={() => setIsMenuOpen(false)}
                    />

                    <nav
                        ref={mobileMenuRef}
                        aria-label="Daftar navigasi mobile"
                        className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col overflow-y-auto bg-[var(--cinema-raised)] p-6 shadow-2xl"
                    >
                        <div className="flex items-center justify-between">
                            <BrandMark />
                            <button
                                type="button"
                                onClick={() => setIsMenuOpen(false)}
                                aria-label="Tutup menu"
                                className="cinema-focus flex h-11 w-11 items-center justify-center rounded-full text-[var(--cinema-ink)] transition hover:bg-white/10"
                            >
                                <X className="h-5 w-5" aria-hidden="true" />
                            </button>
                        </div>

                        <MenuSection
                            title="Jelajah"
                            links={PRIMARY_LINKS}
                            activePath={resolvedActivePath}
                            onNavigate={() => setIsMenuOpen(false)}
                        />
                        <MenuSection
                            title="Genre"
                            links={GENRE_LINKS}
                            activePath={resolvedActivePath}
                            onNavigate={() => setIsMenuOpen(false)}
                        />

                        {/* Mobile Account Section */}
                        <div className="mt-8 border-t border-white/10 pt-6">
                            {user ? (
                                <div className="flex flex-col gap-2">
                                    <div className="flex items-center gap-3 px-3 pb-3">
                                        <NetflixAvatar
                                            avatarId={user.avatar}
                                            size="md"
                                        />
                                        <div className="flex min-w-0 flex-1 flex-col">
                                            <span className="truncate text-sm font-bold text-white">
                                                {user.name}
                                            </span>
                                            <span className="truncate text-xs text-zinc-400">
                                                {user.email}
                                            </span>
                                        </div>
                                    </div>
                                    <Link
                                        href="/account?tab=bookmarks"
                                        onClick={() => setIsMenuOpen(false)}
                                        className="cinema-focus flex min-h-11 items-center gap-2.5 rounded px-3 text-[15px] font-medium text-zinc-300 transition hover:bg-white/5 hover:text-white"
                                    >
                                        <Bookmark className="h-4 w-4 text-zinc-400" />
                                        <span>Daftar Saya</span>
                                    </Link>
                                    <Link
                                        href="/account?tab=history"
                                        onClick={() => setIsMenuOpen(false)}
                                        className="cinema-focus flex min-h-11 items-center gap-2.5 rounded px-3 text-[15px] font-medium text-zinc-300 transition hover:bg-white/5 hover:text-white"
                                    >
                                        <Clock className="h-4 w-4 text-zinc-400" />
                                        <span>Riwayat Tontonan</span>
                                    </Link>
                                    <Link
                                        href="/account"
                                        onClick={() => setIsMenuOpen(false)}
                                        className="cinema-focus flex min-h-11 items-center gap-2.5 rounded px-3 text-[15px] font-medium text-zinc-300 transition hover:bg-white/5 hover:text-white"
                                    >
                                        <UserIcon className="h-4 w-4 text-zinc-400" />
                                        <span>Pengaturan Akun</span>
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsMenuOpen(false);
                                            handleLogout();
                                        }}
                                        className="cinema-focus flex min-h-11 items-center gap-2.5 rounded px-3 text-left text-[15px] font-medium text-red-400 transition hover:bg-red-500/10 hover:text-red-300"
                                    >
                                        <LogOut className="h-4 w-4" />
                                        <span>Keluar</span>
                                    </button>
                                </div>
                            ) : (
                                <Link
                                    href="/login"
                                    onClick={() => setIsMenuOpen(false)}
                                    className="cinema-focus flex min-h-11 items-center justify-center rounded-md bg-[var(--cinema-accent)] text-sm font-bold text-[var(--cinema-accent-ink)] transition hover:brightness-110"
                                >
                                    Masuk ke Akun
                                </Link>
                            )}
                        </div>
                    </nav>
                </div>
            )}
        </>
    );
}

function MenuSection({
    title,
    links,
    activePath,
    onNavigate,
}: {
    title: string;
    links: readonly { label: string; href: string; isLive?: boolean }[];
    activePath: string;
    onNavigate: () => void;
}) {
    return (
        <section className="mt-8">
            <h2 className="text-[11px] font-bold tracking-widest text-[var(--cinema-ink-faint)] uppercase">
                {title}
            </h2>
            <ul className="mt-3 space-y-1">
                {links.map((link) => (
                    <li key={link.href}>
                        {/* Tautan halaman yang sedang dibuka menjadi tujuan
                            pertama remote saat laci terbuka. */}
                        <Link
                            href={link.href}
                            onClick={onNavigate}
                            aria-current={
                                activePath === link.href ? 'page' : undefined
                            }
                            data-tv-autofocus={
                                activePath === link.href ? true : undefined
                            }
                            className="cinema-focus flex min-h-11 items-center rounded px-3 text-[15px] font-medium text-[var(--cinema-ink-soft)] transition hover:bg-white/5 hover:text-[var(--cinema-ink)] aria-[current=page]:text-[var(--cinema-ink)]"
                        >
                            {link.isLive && <LiveDot />}
                            {link.label}
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** Titik merah "siaran langsung". Diam, tanpa denyut: satu-satunya merah di
 *  antarmuka, dan hanya berarti satu hal. */
function LiveDot() {
    return (
        <span
            aria-hidden="true"
            className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-red-500"
        />
    );
}

function TabItem({
    label,
    icon: Icon,
    href,
    isActive,
}: {
    label: string;
    icon: LucideIcon;
    href: string;
    isActive: boolean;
}) {
    return (
        <li>
            <Link
                href={href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                    'cinema-focus flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition',
                    isActive
                        ? 'text-[var(--cinema-accent)]'
                        : 'text-[var(--cinema-ink-soft)]',
                )}
            >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {label}
            </Link>
        </li>
    );
}

/**
 * Navigasi untuk TV: rel ikon tetap di kiri layar.
 *
 * Bilah atas memaksa remote naik melewati seluruh halaman untuk pindah menu.
 * Rel kiri selalu satu tekan Kiri dari ujung baris mana pun, dan Kanan
 * mengembalikan fokus ke kartu terakhir. Aturannya ada di
 * lib/tv/spatial-navigation.ts (data-tv-rail).
 *
 * Label hanya muncul di samping ikon yang sedang difokus, supaya rel tetap
 * sempit dan isi halaman tidak kehilangan lebar.
 */
function TvRail({
    activePath,
    accountHref,
    accountLabel,
    onSearch,
}: {
    activePath: string;
    accountHref: string;
    accountLabel: string;
    onSearch: () => void;
}) {
    const itemClass =
        'cinema-focus group/rail relative flex h-11 w-11 items-center justify-center rounded-xl text-[var(--cinema-ink-soft)] transition-colors focus-visible:bg-[var(--cinema-ink)] focus-visible:text-[var(--cinema-base)] aria-[current=page]:text-[var(--cinema-accent)] aria-[current=page]:focus-visible:text-[var(--cinema-base)]';

    const label = (text: string) => (
        <span className="pointer-events-none absolute left-full z-10 ml-4 hidden rounded-md bg-[var(--cinema-ink)] px-3 py-1.5 text-base font-semibold whitespace-nowrap text-[var(--cinema-base)] group-focus-visible/rail:block">
            {text}
        </span>
    );

    return (
        <nav
            data-tv-rail
            aria-label="Navigasi Utama"
            className="fixed inset-y-0 left-0 z-50 flex w-20 flex-col items-center border-r border-[var(--cinema-line)] bg-[var(--cinema-raised)] py-5"
        >
            <BrandMark symbolOnly />

            <ul className="mt-5 flex flex-1 flex-col items-center gap-1.5">
                <li>
                    <button
                        type="button"
                        onClick={onSearch}
                        aria-label="Cari judul"
                        aria-current={
                            activePath === '/search' ? 'page' : undefined
                        }
                        className={itemClass}
                    >
                        <Search className="h-5 w-5" aria-hidden="true" />
                        {label('Cari')}
                    </button>
                </li>
                {PRIMARY_LINKS.map((link) => (
                    <li key={link.href}>
                        <Link
                            href={link.href}
                            aria-label={link.label}
                            aria-current={
                                activePath === link.href ? 'page' : undefined
                            }
                            className={itemClass}
                        >
                            <link.icon className="h-5 w-5" aria-hidden="true" />
                            {label(link.label)}
                        </Link>
                    </li>
                ))}
            </ul>

            <Link
                href={accountHref}
                aria-label={accountLabel}
                aria-current={activePath === '/account' ? 'page' : undefined}
                className={itemClass}
            >
                <UserIcon className="h-5 w-5" aria-hidden="true" />
                {label(accountLabel)}
            </Link>
        </nav>
    );
}
