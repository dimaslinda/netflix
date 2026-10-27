import { Link } from '@inertiajs/react';
import { type PropsWithChildren } from 'react';

import BrandMark from '@/components/netflix/BrandMark';
import { home } from '@/routes';

interface AuthLayoutProps {
    name?: string;
    title?: string;
    description?: string;
}

/**
 * Bingkai halaman masuk, daftar, dan pemulihan akun.
 *
 * Memakai lapisan sinema yang sama dengan katalog. Dulu halaman-halaman ini
 * masih bingkai putih bawaan starter kit, sehingga pemirsa yang menekan Masuk
 * dari beranda gelap seperti berpindah ke aplikasi lain.
 */
export default function AuthSimpleLayout({
    children,
    title,
    description,
}: PropsWithChildren<AuthLayoutProps>) {
    return (
        <div className="flex min-h-svh flex-col bg-[var(--cinema-base)] text-[var(--cinema-ink)]">
            <header className="px-4 py-4 sm:px-8">
                <Link
                    href={home()}
                    aria-label="LAYAR, kembali ke beranda"
                    className="cinema-focus inline-flex min-h-11 items-center rounded"
                >
                    <BrandMark />
                </Link>
            </header>

            <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-12 sm:items-center sm:px-6 sm:pt-0">
                <div className="w-full max-w-sm rounded-[var(--cinema-radius-panel)] border border-[var(--cinema-line)] bg-[var(--cinema-raised)] p-6 sm:p-8">
                    <div className="mb-6 space-y-2">
                        <h1 className="text-2xl font-bold tracking-tight">
                            {title}
                        </h1>
                        {description && (
                            <p className="text-sm leading-relaxed text-[var(--cinema-ink-soft)]">
                                {description}
                            </p>
                        )}
                    </div>
                    {children}
                </div>
            </main>
        </div>
    );
}
