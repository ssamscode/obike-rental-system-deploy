import React, { useEffect, useState } from "react";
import { Link, usePage } from "@inertiajs/react";
import UserAvatarMenu from "./UserAvatarMenu";

export default function AppNavbar({ extraActions = null }) {
    const { url, props } = usePage();
    const user = props?.auth?.user || null;
    const pendingCount = Number(props?.nav?.pending_bookings_count || 0);
    const [mobileOpen, setMobileOpen] = useState(false);

    useEffect(() => {
        if (!mobileOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.key === "Escape") {
                setMobileOpen(false);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [mobileOpen]);

    const currentPath = (url || "/").split("?")[0];

    const isActive = (href) => {
        if (href === "/") return currentPath === "/";
        return currentPath === href || currentPath.startsWith(`${href}/`);
    };

    const navItems = (() => {
        if (!user) {
            return [
                { label: "Beranda", href: "/" },
                { label: "Katalog", href: "/katalog" },
            ];
        }

        if (user.role === "mitra") {
            return [
                { label: "Dashboard Mitra", href: "/mitra/dashboard" },
                { label: "Katalog Publik", href: "/katalog" },
            ];
        }

        if (user.role === "admin") {
            return [
                { label: "Dashboard Admin", href: "/admin/dashboard" },
                { label: "Katalog Publik", href: "/katalog" },
            ];
        }

        return [
            { label: "Katalog", href: "/katalog" },
            {
                label: "Pesanan Saya",
                href: "/booking",
                badge: pendingCount > 0 ? pendingCount : null,
            },
            { label: "Dashboard", href: "/penyewa/dashboard" },
        ];
    })();

    return (
        <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-md border-b border-outline">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
                <Link
                    href="/"
                    prefetch
                    aria-label="Kembali ke Beranda O'BIKE"
                    className="h-14 sm:h-16 w-40 sm:w-48 inline-flex items-center overflow-hidden shrink-0"
                >
                    <img
                        src="/images/logo-obike.png"
                        alt="O'BIKE Logo"
                        className="w-full h-full object-contain object-left scale-[1.85] sm:scale-[2.0] origin-left mix-blend-multiply"
                    />
                </Link>

                <nav
                    aria-label="Navigasi utama"
                    className="hidden md:flex items-center gap-7 text-body-md font-medium"
                >
                    {navItems.map((item) => {
                        const active = isActive(item.href);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                prefetch
                                className={`inline-flex items-center gap-2 pb-1 transition-colors ${
                                    active
                                        ? "text-primary font-semibold border-b-2 border-primary"
                                        : "text-on-surface-muted hover:text-on-surface border-b-2 border-transparent"
                                }`}
                            >
                                <span>{item.label}</span>
                                {item.badge ? (
                                    <span
                                        aria-label={`${item.badge} pesanan menunggu pembayaran`}
                                        className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold tabular-nums"
                                    >
                                        {item.badge}
                                    </span>
                                ) : null}
                            </Link>
                        );
                    })}
                </nav>

                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    {extraActions}

                    {user ? (
                        <UserAvatarMenu user={user} />
                    ) : (
                        <>
                            <Link
                                href="/login"
                                prefetch
                                className="hidden sm:inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-full border border-outline bg-surface-card font-headline text-label-md text-on-surface hover:bg-surface-container transition-colors"
                            >
                                Masuk
                            </Link>
                            <Link
                                href="/register"
                                prefetch
                                className="inline-flex items-center justify-center min-h-[44px] px-4 sm:px-5 py-2 rounded-full bg-primary hover:bg-sage-hover text-on-primary font-headline text-label-md transition-colors shadow-sm"
                            >
                                Daftar
                            </Link>
                        </>
                    )}

                    <button
                        type="button"
                        onClick={() => setMobileOpen((prev) => !prev)}
                        aria-expanded={mobileOpen}
                        aria-controls="app-mobile-nav"
                        aria-label={mobileOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
                        className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-outline bg-surface-card text-on-surface hover:bg-surface-container transition-colors"
                    >
                        <span className="material-symbols-outlined text-[22px]">
                            {mobileOpen ? "close" : "menu"}
                        </span>
                    </button>
                </div>
            </div>

            {mobileOpen && (
                <div
                    id="app-mobile-nav"
                    className="md:hidden border-t border-outline bg-surface-card px-4 py-3 space-y-1.5 shadow-sm"
                >
                    {navItems.map((item) => {
                        const active = isActive(item.href);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={() => setMobileOpen(false)}
                                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                                    active
                                        ? "bg-primary/10 text-primary font-semibold"
                                        : "text-on-surface-muted hover:bg-surface-container hover:text-on-surface"
                                }`}
                            >
                                <span>{item.label}</span>
                                {item.badge ? (
                                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold tabular-nums">
                                        {item.badge}
                                    </span>
                                ) : null}
                            </Link>
                        );
                    })}
                    {!user && (
                        <div className="pt-2 mt-2 border-t border-outline flex gap-2">
                            <Link
                                href="/login"
                                onClick={() => setMobileOpen(false)}
                                className="flex-1 inline-flex items-center justify-center min-h-[44px] rounded-xl border border-outline bg-surface text-sm font-semibold text-on-surface"
                            >
                                Masuk
                            </Link>
                            <Link
                                href="/register"
                                onClick={() => setMobileOpen(false)}
                                className="flex-1 inline-flex items-center justify-center min-h-[44px] rounded-xl bg-primary text-sm font-semibold text-on-primary"
                            >
                                Daftar
                            </Link>
                        </div>
                    )}
                </div>
            )}
        </header>
    );
}
