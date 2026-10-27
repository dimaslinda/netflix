import { Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { type PropsWithChildren } from 'react';

import Footer from '@/components/netflix/Footer';
import Navbar from '@/components/netflix/Navbar';
import { useActiveUrl } from '@/hooks/use-active-url';
import { cn, toUrl } from '@/lib/utils';
import { account } from '@/routes';
import { edit } from '@/routes/profile';
import { show } from '@/routes/two-factor';
import { edit as editPassword } from '@/routes/user-password';
import { type NavItem } from '@/types';

const settingsNavItems: NavItem[] = [
    {
        title: 'Profil',
        href: edit(),
        icon: null,
    },
    {
        title: 'Kata sandi',
        href: editPassword(),
        icon: null,
    },
    {
        title: 'Verifikasi dua langkah',
        href: show(),
        icon: null,
    },
];

/**
 * Bingkai halaman pengaturan akun lanjutan.
 *
 * Dulu halaman ini memakai sidebar bawaan starter kit berlatar putih, lengkap
 * dengan tautan Repository dan Documentation milik starter kit. Sekarang ia
 * duduk di bawah Navbar yang sama dengan halaman Akun, karena pemirsa sampai
 * ke sini dari halaman itu.
 */
export default function SettingsLayout({ children }: PropsWithChildren) {
    const { urlIsActive } = useActiveUrl();

    // When server-side rendering, we only render the layout on the client...
    if (typeof window === 'undefined') {
        return null;
    }

    return (
        <div className="min-h-screen bg-[var(--cinema-base)] text-[var(--cinema-ink)]">
            <Navbar activePath="/account" />

            <main className="mx-auto max-w-5xl px-4 pt-24 pb-20 md:px-8">
                <Link
                    href={account()}
                    className="cinema-focus inline-flex min-h-11 items-center gap-2 rounded text-sm font-semibold text-[var(--cinema-ink-soft)] transition hover:text-[var(--cinema-ink)]"
                >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Kembali ke Akun
                </Link>

                <h1 className="mt-3 text-3xl font-bold tracking-tight md:text-4xl">
                    Pengaturan akun
                </h1>

                <div className="mt-8 flex flex-col gap-8 lg:flex-row lg:gap-12">
                    <nav
                        aria-label="Pengaturan akun"
                        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:w-56 lg:shrink-0 lg:flex-col lg:overflow-visible lg:px-0"
                    >
                        {settingsNavItems.map((item) => {
                            const isActive = urlIsActive(item.href);

                            return (
                                <Link
                                    key={toUrl(item.href)}
                                    href={item.href}
                                    aria-current={isActive ? 'page' : undefined}
                                    className={cn(
                                        'cinema-focus flex min-h-11 shrink-0 items-center rounded-md px-4 text-sm font-semibold transition',
                                        isActive
                                            ? 'bg-[var(--cinema-ink)] text-[var(--cinema-base)]'
                                            : 'text-[var(--cinema-ink-soft)] hover:bg-[var(--cinema-overlay)] hover:text-[var(--cinema-ink)]',
                                    )}
                                >
                                    {item.title}
                                </Link>
                            );
                        })}
                    </nav>

                    <section className="min-w-0 max-w-xl flex-1 space-y-12">
                        {children}
                    </section>
                </div>
            </main>

            <Footer />
        </div>
    );
}
