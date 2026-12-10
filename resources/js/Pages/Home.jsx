import React, { useEffect, useState } from "react";
import { Link, usePage } from "@inertiajs/react";
import UserAvatarMenu from "../Components/UserAvatarMenu";

const formatRupiah = (amount) =>
    new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(Number(amount || 0));

const CATEGORIES = [
    {
        label: "Sepeda Gunung",
        jenis: "Mountain Bike (MTB)",
        subtitle: "Jalur tanjakan & tanah",
        image: "https://images.unsplash.com/photo-1532298229144-0ec0c57515c7?auto=format&fit=crop&w=800&q=80",
    },
    {
        label: "Sepeda Lipat",
        jenis: "Sepeda Lipat",
        subtitle: "Ringkas untuk komuter",
        image: "https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=800&q=80",
    },
    {
        label: "Sepeda Kota",
        jenis: "City Bike",
        subtitle: "Santai di jalur aspal",
        image: "https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?auto=format&fit=crop&w=800&q=80",
    },
    {
        label: "Sepeda Listrik",
        jenis: "Sepeda Listrik",
        subtitle: "Bantuan kayuh elektrik",
        image: "https://images.unsplash.com/photo-1571068316344-75bc76f77890?auto=format&fit=crop&w=800&q=80",
    },
];

const SAMPLE_BIKES = [
    {
        nama_sepeda: "Polygon Monarch 5",
        jenis: "Mountain Bike (MTB)",
        partner: "Contoh Mitra: VeloHub Sudirman",
        tarif_per_jam: 15000,
        status_label: "Tersedia",
        available: true,
        image: "https://images.unsplash.com/photo-1532298229144-0ec0c57515c7?auto=format&fit=crop&w=800&q=80",
    },
    {
        nama_sepeda: "FoldLite Urban 16",
        jenis: "Sepeda Lipat",
        partner: "Contoh Mitra: Dago Bike Rental",
        tarif_per_jam: 12000,
        status_label: "Tersedia",
        available: true,
        image: "https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=800&q=80",
    },
    {
        nama_sepeda: "Classic Cruiser Olive",
        jenis: "City Bike",
        partner: "Contoh Mitra: Bengkel Ride",
        tarif_per_jam: 10000,
        status_label: "Tersedia",
        available: true,
        image: "https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?auto=format&fit=crop&w=800&q=80",
    },
    {
        nama_sepeda: "E-Glide Commuter X",
        jenis: "Sepeda Listrik",
        partner: "Contoh Mitra: VeloHub Sudirman",
        tarif_per_jam: 22000,
        status_label: "Sedang Disewa",
        available: false,
        image: "https://images.unsplash.com/photo-1571068316344-75bc76f77890?auto=format&fit=crop&w=800&q=80",
    },
];

const SERVICE_STEPS = [
    {
        icon: "event_available",
        title: "Jadwal sewa terhindar bentrok",
        desc: "Pilih tanggal, jam ambil, dan durasi sewa sesuai ketersediaan unit.",
    },
    {
        icon: "payments",
        title: "Tarif per jam transparan",
        desc: "Estimasi biaya dihitung jelas sebelum Anda mengirim bukti transfer.",
    },
    {
        icon: "build",
        title: "Pemeriksaan fisik berkala",
        desc: "Rem, tekanan ban, dan rantai dicek oleh mitra sebelum penyerahan unit.",
    },
    {
        icon: "verified_user",
        title: "Mitra rental terdata",
        desc: "Lokasi pengambilan dan identitas usaha rental tercatat di platform.",
    },
];

export default function Home({ featuredBikes = [] }) {
    const { auth } = usePage().props;
    const user = auth?.user || null;
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const hasLiveFleet = Array.isArray(featuredBikes) && featuredBikes.length > 0;
    const displayedBikes = hasLiveFleet ? featuredBikes : SAMPLE_BIKES;

    const dashboardHref = user ? `/${user.role}/dashboard` : "/login";
    const dashboardLabel =
        user?.role === "mitra"
            ? "Dashboard Mitra"
            : user?.role === "admin"
              ? "Dashboard Admin"
              : "Dashboard";

    useEffect(() => {
        if (!mobileMenuOpen) {
            return undefined;
        }

        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                setMobileMenuOpen(false);
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [mobileMenuOpen]);

    return (
        <div className="min-h-screen flex flex-col bg-surface text-on-surface font-body">
            <header className="sticky top-0 z-40 bg-surface border-b border-outline">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 h-20 flex items-center justify-between gap-4">
                    <Link
                        href="/"
                        aria-label="Beranda O'BIKE"
                        className="h-14 sm:h-16 w-40 sm:w-48 inline-flex items-center overflow-hidden shrink-0"
                    >
                        <img
                            src="/images/logo-obike.png"
                            alt="O'BIKE Logo"
                            width="2048"
                            height="2048"
                            className="w-full h-full object-contain object-left scale-[1.85] sm:scale-[2.0] origin-left mix-blend-multiply"
                        />
                    </Link>

                    <nav
                        aria-label="Navigasi utama"
                        className="hidden md:flex items-center gap-8"
                    >
                        <a
                            href="#beranda"
                            className="font-headline text-label-lg text-on-surface border-b-2 border-sage pb-1"
                        >
                            Beranda
                        </a>
                        <a
                            href="#katalog"
                            className="font-headline text-label-lg text-on-surface-muted hover:text-on-surface transition-colors duration-state-change"
                        >
                            Kategori Sepeda
                        </a>
                        <a
                            href="#cara-sewa"
                            className="font-headline text-label-lg text-on-surface-muted hover:text-on-surface transition-colors duration-state-change"
                        >
                            Cara Sewa
                        </a>
                        <Link
                            href="/register"
                            prefetch
                            className="font-headline text-label-lg text-on-surface-muted hover:text-on-surface transition-colors duration-state-change"
                        >
                            Jadi Mitra
                        </Link>
                    </nav>

                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        {user ? (
                            <>
                                <Link
                                    href={dashboardHref}
                                    prefetch
                                    className="hidden sm:inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-full border border-outline bg-surface-card font-headline text-label-md text-on-surface hover:bg-surface-container transition-colors duration-state-change"
                                >
                                    {dashboardLabel}
                                </Link>
                                <UserAvatarMenu user={user} />
                            </>
                        ) : (
                            <>
                                <Link
                                    href="/login"
                                    prefetch
                                    className="hidden sm:inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg border border-outline bg-surface-card font-headline text-label-lg text-on-surface hover:bg-surface-container transition-colors duration-state-change"
                                >
                                    Masuk
                                </Link>

                                <Link
                                    href="/register"
                                    prefetch
                                    className="hidden sm:inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-sage-hover transition-colors duration-state-change font-headline text-label-lg"
                                >
                                    Daftar Akun
                                </Link>

                                <Link
                                    href="/login"
                                    aria-label="Masuk ke akun"
                                    className="sm:hidden inline-flex items-center justify-center w-11 h-11 rounded-full text-on-surface hover:bg-surface-container transition-colors duration-state-change"
                                >
                                    <span
                                        className="material-symbols-outlined text-[22px]"
                                        aria-hidden="true"
                                    >
                                        person
                                    </span>
                                </Link>
                            </>
                        )}

                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen((prev) => !prev)}
                            aria-label={
                                mobileMenuOpen
                                    ? "Tutup menu navigasi"
                                    : "Buka menu navigasi"
                            }
                            aria-expanded={mobileMenuOpen}
                            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-full text-on-surface hover:bg-surface-container transition-colors duration-state-change cursor-pointer"
                        >
                            <span
                                className="material-symbols-outlined text-[24px]"
                                aria-hidden="true"
                            >
                                {mobileMenuOpen ? "close" : "menu"}
                            </span>
                        </button>
                    </div>
                </div>

                {mobileMenuOpen && (
                    <div className="md:hidden bg-surface border-t border-outline px-4 sm:px-6 py-5">
                        <nav
                            aria-label="Navigasi mobile"
                            className="flex flex-col gap-1"
                        >
                            <a
                                href="#beranda"
                                onClick={() => setMobileMenuOpen(false)}
                                className="min-h-[44px] flex items-center font-headline text-label-lg text-on-surface"
                            >
                                Beranda
                            </a>
                            <a
                                href="#katalog"
                                onClick={() => setMobileMenuOpen(false)}
                                className="min-h-[44px] flex items-center font-headline text-label-lg text-on-surface-muted"
                            >
                                Kategori Sepeda
                            </a>
                            <a
                                href="#cara-sewa"
                                onClick={() => setMobileMenuOpen(false)}
                                className="min-h-[44px] flex items-center font-headline text-label-lg text-on-surface-muted"
                            >
                                Cara Sewa
                            </a>
                            <Link
                                href="/register"
                                onClick={() => setMobileMenuOpen(false)}
                                className="min-h-[44px] flex items-center font-headline text-label-lg text-on-surface-muted"
                            >
                                Jadi Mitra
                            </Link>
                            <div className="pt-3 mt-2 border-t border-outline flex flex-col gap-2">
                                {user ? (
                                    <>
                                        <Link
                                            href={dashboardHref}
                                            onClick={() => setMobileMenuOpen(false)}
                                            className="w-full inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-sage-hover transition-colors duration-state-change font-headline text-label-lg"
                                        >
                                            {dashboardLabel}
                                        </Link>
                                        <Link
                                            href="/profile"
                                            onClick={() => setMobileMenuOpen(false)}
                                            className="w-full inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg border border-outline bg-surface-card text-on-surface hover:bg-surface-container transition-colors duration-state-change font-headline text-label-lg"
                                        >
                                            Pengaturan Profil
                                        </Link>
                                    </>
                                ) : (
                                    <>
                                        <Link
                                            href="/register"
                                            className="w-full inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-sage-hover transition-colors duration-state-change font-headline text-label-lg"
                                        >
                                            Daftar Akun
                                        </Link>
                                        <Link
                                            href="/login"
                                            className="w-full inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg border border-outline bg-surface-card text-on-surface hover:bg-surface-container transition-colors duration-state-change font-headline text-label-lg"
                                        >
                                            Masuk
                                        </Link>
                                    </>
                                )}
                            </div>
                        </nav>
                    </div>
                )}
            </header>

            <main className="flex-1">
                <section
                    id="beranda"
                    className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 pt-6 pb-10 lg:pb-14"
                >
                    <div className="rounded-xl overflow-hidden bg-surface-container border border-outline">
                        <div className="relative flex flex-col md:block">
                            <div className="relative w-full">
                                <img
                                    src="/images/sepeda_home.jpg"
                                    alt="Sepeda kota O'BIKE terparkir di jalan dengan pencahayaan pagi"
                                    width="735"
                                    height="481"
                                    fetchpriority="high"
                                    className="w-full h-auto md:h-[480px] lg:h-[520px] object-contain md:object-cover object-center block"
                                />
                                <div className="hidden md:block absolute inset-0 bg-gradient-to-r from-surface/95 via-surface/85 to-surface/15 pointer-events-none" />
                            </div>

                            <div className="p-6 sm:p-8 bg-surface-container md:bg-transparent md:absolute md:inset-y-0 md:left-0 md:flex md:flex-col md:justify-center md:max-w-xl md:p-12 lg:p-16">
                                <h1 className="font-display text-display-lg-mobile md:text-display-lg font-semibold tracking-tight text-on-surface text-balance">
                                    Sewa sepeda yang tepat untuk setiap rute perjalananmu.
                                </h1>
                                <p className="font-body text-body-md md:text-body-lg font-normal text-on-surface-container-muted md:text-on-surface mt-4 max-w-md text-pretty">
                                    Pesan unit terawat dari mitra rental lokal
                                    dengan tarif per jam yang jelas sejak awal.
                                </p>
                                <div className="mt-6 flex flex-wrap items-center gap-3">
                                    <Link
                                        href="/katalog"
                                        prefetch
                                        className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-sage-hover transition-colors duration-state-change font-headline text-label-lg"
                                    >
                                        Lihat Katalog Sepeda
                                    </Link>
                                    <Link
                                        href={user ? dashboardHref : "/register"}
                                        prefetch
                                        className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg border border-outline bg-surface-card text-on-surface hover:bg-surface-divider transition-colors duration-state-change font-headline text-label-lg"
                                    >
                                        {user ? dashboardLabel : "Daftar Sekarang"}
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <section
                    id="katalog"
                    className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 py-8 lg:py-12"
                >
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
                        <div>
                            <h2 className="font-display text-headline-md md:text-headline-lg font-semibold tracking-tight text-on-surface">
                                Pilihan jenis sepeda
                            </h2>
                        </div>
                        <p className="font-body text-body-md font-normal text-on-surface-muted max-w-md">
                            Sesuaikan jenis rangka dan ukuran ban dengan medan
                            perjalanan Anda.
                        </p>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 items-stretch">
                        {CATEGORIES.map((cat) => (
                            <Link
                                key={cat.label}
                                href={`/katalog?jenis=${encodeURIComponent(cat.jenis)}`}
                                className="group flex flex-col h-full bg-surface-container rounded-lg p-3.5 sm:p-4 border border-outline transition-colors duration-state-change hover:border-sage"
                            >
                                <div className="aspect-[4/3] rounded-md overflow-hidden mb-3.5 bg-surface-card flex items-center justify-center">
                                    <img
                                        src={cat.image}
                                        alt={cat.label}
                                        width="800"
                                        height="600"
                                        loading="lazy"
                                        className="w-full h-full object-cover"
                                    />
                                </div>
                                <span className="font-title text-title-md text-on-surface-container">
                                    {cat.label}
                                </span>
                                <span className="font-body text-body-sm font-normal text-on-surface-container-muted mt-0.5">
                                    {cat.subtitle}
                                </span>
                            </Link>
                        ))}
                    </div>
                </section>

                <section
                    id="armada"
                    className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 py-10 lg:py-14"
                >
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 pb-5 border-b border-outline">
                        <div className="space-y-1.5">
                            <h2 className="font-display text-headline-md md:text-headline-lg font-semibold tracking-tight text-on-surface">
                                {hasLiveFleet
                                    ? "Armada aktif dan tarif per jam"
                                    : "Pratinjau armada dan tarif per jam"}
                            </h2>
                            <p className="font-body text-body-md font-normal text-on-surface-muted max-w-2xl">
                                {hasLiveFleet
                                    ? "Unit sepeda asli dari mitra rental O'BIKE dengan ketersediaan waktu nyata. Pilih unit dan langsung lanjutkan pemesanan."
                                    : "Contoh tampilan unit dan tarif dari mitra lokal. Buka katalog untuk melihat daftar unit aktif."}
                            </p>
                        </div>
                        <Link
                            href="/katalog"
                            prefetch
                            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg border border-outline bg-surface-card text-on-surface hover:bg-surface-container transition-colors duration-state-change font-headline text-label-lg self-start md:self-auto shrink-0"
                        >
                            Jelajahi Katalog Lengkap
                        </Link>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
                        {displayedBikes.map((bike) => {
                            const rentHref = bike.id
                                ? `/booking/create?sepeda_id=${bike.id}`
                                : `/katalog?jenis=${encodeURIComponent(bike.jenis || "")}`;

                            return (
                                <article
                                    key={bike.id || bike.nama_sepeda}
                                    className="flex flex-col bg-surface-card border border-outline rounded-xl overflow-hidden"
                                >
                                    <div className="relative aspect-[4/3] bg-surface-container flex items-center justify-center">
                                        <img
                                            src={bike.image}
                                            alt={bike.nama_sepeda}
                                            width="800"
                                            height="600"
                                            loading="lazy"
                                            className="w-full h-full object-cover"
                                        />
                                        <span
                                            className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                                bike.available
                                                    ? "bg-status-available-bg text-status-available-text"
                                                    : "bg-status-occupied-bg text-status-occupied-text"
                                            }`}
                                        >
                                            {bike.status_label}
                                        </span>
                                    </div>

                                    <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                                        <div>
                                            <h3 className="font-title text-title-md text-on-surface-card">
                                                {bike.nama_sepeda}
                                            </h3>
                                            <p className="font-body text-body-sm font-normal text-on-surface-muted mt-0.5 truncate">
                                                {bike.partner}
                                            </p>
                                            {bike.lokasi_rental && (
                                                <p className="font-body text-xs text-on-surface-muted mt-1.5 flex items-start gap-2">
                                                    <span
                                                        className="material-symbols-outlined text-[15px] text-primary shrink-0 mt-0.5"
                                                        aria-hidden="true"
                                                    >
                                                        location_on
                                                    </span>
                                                    <span className="line-clamp-2 leading-snug">
                                                        {bike.lokasi_rental}
                                                    </span>
                                                </p>
                                            )}
                                            <p className="font-price text-price-md text-on-surface mt-2 tabular-nums">
                                                {formatRupiah(bike.tarif_per_jam)}{" "}
                                                <span className="font-normal text-body-sm text-on-surface-muted">
                                                    / jam
                                                </span>
                                            </p>
                                        </div>

                                        {bike.available ? (
                                            <Link
                                                href={rentHref}
                                                className="w-full min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-sage-hover transition-colors font-headline text-label-lg"
                                            >
                                                Sewa Sekarang
                                            </Link>
                                        ) : (
                                            <button
                                                type="button"
                                                disabled
                                                className="w-full min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-surface-container text-on-surface-container-muted font-headline text-label-lg"
                                            >
                                                {bike.status_label || "Tidak Tersedia"}
                                            </button>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </section>

                <section
                    id="cara-sewa"
                    className="bg-surface-divider border-y border-outline py-12 lg:py-16"
                >
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
                        <div className="lg:col-span-5 space-y-3">
                            <h2 className="font-display text-headline-md md:text-headline-lg font-semibold tracking-tight text-on-surface-divider">
                                Proses sewa yang ringkas dan terukur
                            </h2>
                            <p className="font-body text-body-md font-normal text-on-surface-container-muted max-w-md text-pretty">
                                Setiap pemesanan dirancang agar penyewa dan mitra
                                rental memiliki informasi jadwal, biaya, dan
                                kondisi unit yang sama jelasnya.
                            </p>
                        </div>

                        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 border-t border-l border-outline bg-surface-card rounded-xl overflow-hidden">
                            {SERVICE_STEPS.map((item) => (
                                <div
                                    key={item.title}
                                    className="p-5 sm:p-6 border-r border-b border-outline flex flex-col items-start gap-2.5"
                                >
                                    <span
                                        className="material-symbols-outlined text-[24px] text-sage-deep"
                                        aria-hidden="true"
                                    >
                                        {item.icon}
                                    </span>
                                    <h3 className="font-title text-title-md text-on-surface">
                                        {item.title}
                                    </h3>
                                    <p className="font-body text-body-sm font-normal text-on-surface-muted">
                                        {item.desc}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </main>

            <footer className="bg-surface-container border-t border-outline py-10">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                    <div>
                        <p className="font-display text-headline-md font-semibold tracking-tight text-on-surface-container">
                            O&apos;BIKE
                        </p>
                        <p className="font-body text-body-sm font-normal text-on-surface-container-muted mt-1">
                            Platform rental sepeda terintegrasi untuk penyewa
                            dan mitra lokal.
                        </p>
                    </div>
                    <nav
                        aria-label="Navigasi footer"
                        className="flex flex-wrap items-center gap-6 font-body text-body-sm font-medium text-on-surface-container-muted"
                    >
                        <a href="#beranda" className="hover:text-on-surface">
                            Beranda
                        </a>
                        <a href="#katalog" className="hover:text-on-surface">
                            Kategori
                        </a>
                        <Link
                            href="/register"
                            className="hover:text-on-surface"
                        >
                            Daftar Akun
                        </Link>
                        <Link href="/login" className="hover:text-on-surface">
                            Masuk
                        </Link>
                    </nav>
                </div>
            </footer>
        </div>
    );
}
