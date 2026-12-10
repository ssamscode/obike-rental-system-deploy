import React, { useEffect, useMemo, useState } from "react";
import { Head, Link, router } from "@inertiajs/react";
import AppNavbar from "../../Components/AppNavbar";
import CatalogFleetMap from "../../Components/Maps/CatalogFleetMap";

export default function KatalogIndex({
    auth,
    sepedas = [],
    jenisList = [],
    filters = {},
}) {
    const [search, setSearch] = useState(filters.search || "");
    const [selectedJenis, setSelectedJenis] = useState(
        filters.jenis || "Semua",
    );
    const [hanyaTersedia, setHanyaTersedia] = useState(
        Boolean(filters.hanya_tersedia),
    );
    const [guideModalOpen, setGuideModalOpen] = useState(false);
    const [showFleetMap, setShowFleetMap] = useState(false);

    const currentUser = auth?.user || null;
    const isMitra = currentUser?.role === "mitra";
    const isAdmin = currentUser?.role === "admin";
    const isPreviewMode = isMitra || isAdmin;

    useEffect(() => {
        if (!guideModalOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.key === "Escape") {
                setGuideModalOpen(false);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [guideModalOpen]);

    const parkingLocations = useMemo(() => {
        const unique = Array.from(
            new Set(
                (sepedas || [])
                    .map((item) => item?.lokasi_parkir)
                    .filter(Boolean),
            ),
        );
        if (unique.length > 0) return unique.slice(0, 6);
        return [
            "Gerbang Utama Kampus",
            "Perpustakaan Pusat",
            "Alun-Alun Kota",
        ];
    }, [sepedas]);

    const applyFilters = (nextSearch, nextJenis, nextTersedia) => {
        router.get(
            "/katalog",
            {
                search: nextSearch || undefined,
                jenis: nextJenis !== "Semua" ? nextJenis : undefined,
                hanya_tersedia: nextTersedia ? 1 : undefined,
            },
            {
                preserveState: true,
                replace: true,
            },
        );
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        applyFilters(search, selectedJenis, hanyaTersedia);
    };

    const handleJenisChange = (jenis) => {
        setSelectedJenis(jenis);
        applyFilters(search, jenis, hanyaTersedia);
    };

    const handleTersediaToggle = () => {
        const nextVal = !hanyaTersedia;
        setHanyaTersedia(nextVal);
        applyFilters(search, selectedJenis, nextVal);
    };

    const handleResetFilters = () => {
        setSearch("");
        setSelectedJenis("Semua");
        setHanyaTersedia(false);
        router.get("/katalog", {}, { preserveState: true, replace: true });
    };

    const formatRupiah = (angka) => {
        return new Intl.NumberFormat("id-ID", {
            minimumFractionDigits: 0,
        }).format(angka);
    };

    const handleSewaClick = (sepeda) => {
        if (!sepeda.is_available || isPreviewMode) return;

        // Laravel auth middleware preserves url.intended automatically for guests
        router.visit(`/booking/create?sepeda_id=${sepeda.id}`);
    };

    return (
        <>
            <Head title="Katalog Armada Sepeda — O'BIKE" />

            <div className="min-h-screen flex flex-col bg-surface text-on-surface font-body antialiased selection:bg-primary selection:text-on-primary">
                <AppNavbar
                    extraActions={
                        <button
                            type="button"
                            onClick={() => setGuideModalOpen(true)}
                            aria-label="Buka Panduan dan Titik Parkir"
                            title="Panduan & Titik Parkir"
                            className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-outline bg-surface-card text-on-surface-muted hover:text-primary hover:border-primary/40 hover:bg-surface-container transition-colors"
                        >
                            <span className="material-symbols-outlined text-[20px]">
                                help
                            </span>
                        </button>
                    }
                />

                {/* Main Content Area */}
                <main className="flex-grow max-w-7xl mx-auto w-full px-page-margin py-10 md:py-14">
                    {isPreviewMode && (
                        <div
                            role="status"
                            className="mb-8 rounded-2xl border border-primary/25 bg-surface-container/70 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                            <div className="flex items-start gap-3">
                                <span
                                    className="material-symbols-outlined text-[20px] text-primary shrink-0 mt-0.5"
                                    aria-hidden="true"
                                >
                                    visibility
                                </span>
                                <p className="text-body-sm text-on-surface leading-relaxed">
                                    {isMitra ? (
                                        <>
                                            <strong className="font-semibold">
                                                Mode Pratinjau Mitra
                                            </strong>{" "}
                                            &mdash; Anda sedang melihat tampilan
                                            katalog publik seperti yang dilihat
                                            pelanggan. Untuk mengelola unit
                                            Anda, kembali ke Dashboard Mitra.
                                        </>
                                    ) : (
                                        <>
                                            <strong className="font-semibold">
                                                Mode Pratinjau Admin
                                            </strong>{" "}
                                            &mdash; Pemesanan dinonaktifkan
                                            untuk akun administrator.
                                        </>
                                    )}
                                </p>
                            </div>
                            <Link
                                href={
                                    isMitra
                                        ? "/mitra/dashboard"
                                        : "/admin/dashboard"
                                }
                                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-primary hover:bg-sage-hover text-on-primary text-xs font-semibold transition-colors shrink-0 self-start sm:self-center"
                            >
                                <span>
                                    {isMitra
                                        ? "Kembali ke Dashboard Mitra"
                                        : "Kembali ke Dashboard Admin"}
                                </span>
                            </Link>
                        </div>
                    )}
                    {/* 2. Editorial Hero & Search Section */}
                    <section className="max-w-3xl mx-auto text-center mb-12">
                        <p className="text-label-lg uppercase text-primary mb-3">
                            Armada Kampus &amp; Kota
                        </p>
                        <h1 className="font-display text-display-lg-mobile md:text-display-lg text-on-surface mb-5">
                            Pilih Sepeda Anda
                        </h1>
                        <p className="text-body-lg text-on-surface-muted max-w-2xl mx-auto mb-9">
                            Jelajahi armada sepeda pilihan dengan perawatan
                            berkala. Cek ketersediaan secara real-time dari
                            titik parkir terdekat dan mulai perjalanan Anda.
                        </p>

                        {/* Clean Integrated Search Bar */}
                        <form
                            onSubmit={handleSearchSubmit}
                            className="bg-surface-card p-2 rounded-xl border border-outline focus-within:border-sage focus-within:ring-1 focus-within:ring-sage shadow-[0_8px_30px_rgb(0,0,0,0.03)] flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm max-w-2xl mx-auto transition-colors"
                        >
                            <div className="flex items-center flex-1 min-h-[44px] px-3 py-1.5 gap-2.5">
                                <span
                                    className="material-symbols-outlined text-on-surface-muted text-xl shrink-0"
                                    aria-hidden="true"
                                >
                                    search
                                </span>
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Cari nama sepeda, kode unit, atau lokasi parkir..."
                                    aria-label="Cari nama sepeda, kode unit, atau lokasi parkir"
                                    className="w-full text-body-md text-on-surface placeholder-on-surface-muted/70 bg-transparent border-none focus:ring-0 p-0"
                                />
                                {search && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearch("");
                                            applyFilters(
                                                "",
                                                selectedJenis,
                                                hanyaTersedia,
                                            );
                                        }}
                                        aria-label="Hapus kata kunci pencarian"
                                        className="w-8 h-8 rounded-full inline-flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-container transition-colors shrink-0 cursor-pointer"
                                    >
                                        <span
                                            className="material-symbols-outlined text-[18px]"
                                            aria-hidden="true"
                                        >
                                            close
                                        </span>
                                    </button>
                                )}
                            </div>
                            <button
                                type="submit"
                                className="min-h-[44px] bg-primary hover:bg-sage-hover text-on-primary text-body-md font-medium px-6 py-2.5 rounded-lg transition-colors duration-state-change shrink-0 cursor-pointer"
                            >
                                Cari Unit
                            </button>
                        </form>
                    </section>

                    {/* 3. Quick Filter Chips & Status Count */}
                    <section className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-lg mb-gutter-xl border-b border-surface-divider">
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedJenis("Semua");
                                    setHanyaTersedia(false);
                                    applyFilters(search, "Semua", false);
                                }}
                                className={`px-4 py-2 rounded-full text-label-md transition duration-state-change cursor-pointer ${selectedJenis === "Semua" && !hanyaTersedia
                                        ? "bg-primary text-on-primary shadow-xs"
                                        : "bg-surface-card border border-outline text-on-surface-muted hover:border-primary hover:text-on-surface"
                                    }`}
                            >
                                Semua Unit
                            </button>

                            <button
                                type="button"
                                onClick={handleTersediaToggle}
                                className={`px-4 py-2 rounded-full text-label-md transition duration-state-change cursor-pointer inline-flex items-center gap-1.5 ${hanyaTersedia
                                        ? "bg-primary text-on-primary shadow-xs"
                                        : "bg-surface-card border border-outline text-on-surface-muted hover:border-primary hover:text-on-surface"
                                    }`}
                            >
                                <span
                                    className={`w-1.5 h-1.5 rounded-full ${hanyaTersedia
                                            ? "bg-status-available-bg"
                                            : "bg-primary"
                                        }`}
                                />
                                Tersedia Sekarang
                            </button>

                            {jenisList
                                .filter((j) => j !== "Semua")
                                .map((jenis) => {
                                    const isActive = selectedJenis === jenis;
                                    return (
                                        <button
                                            key={jenis}
                                            type="button"
                                            onClick={() =>
                                                handleJenisChange(jenis)
                                            }
                                            className={`px-4 py-2 rounded-full text-label-md transition duration-state-change cursor-pointer ${isActive
                                                    ? "bg-primary text-on-primary shadow-xs"
                                                    : "bg-surface-card border border-outline text-on-surface-muted hover:border-primary hover:text-on-surface"
                                                }`}
                                        >
                                            {jenis}
                                        </button>
                                    );
                                })}
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <p className="text-label-md text-on-surface-muted">
                                Menampilkan{" "}
                                <span className="font-semibold text-on-surface">
                                    {sepedas.length} unit sepeda
                                </span>
                            </p>
                            <button
                                type="button"
                                onClick={() =>
                                    setShowFleetMap((prev) => !prev)
                                }
                                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${showFleetMap
                                        ? "bg-primary text-on-primary border-primary"
                                        : "bg-surface-card border-outline text-on-surface hover:border-primary hover:text-primary"
                                    }`}
                            >
                                <span className="material-symbols-outlined text-[16px]">
                                    {showFleetMap ? "map" : "location_on"}
                                </span>
                                <span>
                                    {showFleetMap
                                        ? "Tutup Peta Persebaran"
                                        : "Lihat Peta Persebaran Unit"}
                                </span>
                            </button>
                            {(search ||
                                selectedJenis !== "Semua" ||
                                hanyaTersedia) && (
                                    <button
                                        type="button"
                                        onClick={handleResetFilters}
                                        className="text-label-md font-semibold text-primary underline hover:text-sage-hover cursor-pointer"
                                    >
                                        Reset
                                    </button>
                                )}
                        </div>
                    </section>

                    {showFleetMap && (
                        <section className="mb-8">
                            <CatalogFleetMap
                                sepedas={sepedas}
                                isPreviewMode={isPreviewMode}
                                currentUser={currentUser}
                            />
                        </section>
                    )}

                    {/* 4. Dynamic 3-Column Bicycle Grid */}
                    {sepedas.length === 0 ? (
                        <div className="bg-surface-card rounded-xl border border-outline py-16 px-6 text-center">
                            <span className="material-symbols-outlined text-4xl text-on-surface-muted mb-3">
                                directions_bike
                            </span>
                            <h3 className="font-headline text-headline-md text-on-surface mb-2">
                                Unit sepeda tidak ditemukan
                            </h3>
                            <p className="text-body-md text-on-surface-muted max-w-md mx-auto mb-6">
                                Tidak ada armada yang cocok dengan filter atau
                                kata kunci pencarian saat ini.
                            </p>
                            <button
                                type="button"
                                onClick={handleResetFilters}
                                className="px-5 py-2.5 rounded-lg bg-primary hover:bg-sage-hover text-on-primary text-body-md font-medium transition-colors duration-state-change cursor-pointer"
                            >
                                Tampilkan Semua Armada
                            </button>
                        </div>
                    ) : (
                        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-xl">
                            {sepedas.map((sepeda) => {
                                const tersedia = Boolean(sepeda.is_available);
                                const isDibooking =
                                    sepeda.status === "dibooking";

                                return (
                                    <article
                                        key={sepeda.id}
                                        className="group bg-surface-card rounded-xl border border-outline overflow-hidden flex flex-col justify-between transition-all duration-surface-enter hover:shadow-[0_12px_36px_rgb(84,99,76,0.12)]"
                                    >
                                        <div>
                                            {/* Image Container — clickable for all statuses */}
                                            <Link
                                                href={`/katalog/${sepeda.id}`}
                                                prefetch
                                                aria-label={`Lihat detail dan spesifikasi ${sepeda.nama_sepeda}`}
                                                className="block relative aspect-[4/3] bg-surface-container overflow-hidden"
                                            >
                                                <img
                                                    src={
                                                        sepeda.display_foto_url ||
                                                        sepeda.foto_url ||
                                                        "https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=800&q=80"
                                                    }
                                                    alt={sepeda.nama_sepeda}
                                                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                                />

                                                {/* Top Left Category Pill */}
                                                <div className="absolute top-4 left-4">
                                                    <span className="bg-surface-card/95 backdrop-blur-sm text-on-surface text-label-md font-semibold px-3 py-1.5 rounded-full border border-outline shadow-xs">
                                                        {sepeda.jenis}
                                                    </span>
                                                </div>

                                                {/* Top Right Availability Status Badge */}
                                                <div className="absolute top-4 right-4">
                                                    {tersedia ? (
                                                        <span className="inline-flex items-center gap-1.5 bg-status-available-bg text-status-available-text text-label-md font-semibold px-3 py-1.5 rounded-full">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-status-available-text animate-pulse" />
                                                            Tersedia
                                                        </span>
                                                    ) : isDibooking ? (
                                                        <span className="inline-flex items-center gap-1.5 bg-status-pending-bg text-status-pending-text text-label-md font-semibold px-3 py-1.5 rounded-full">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-status-pending-text" />
                                                            Dibooking
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1.5 bg-status-occupied-bg text-status-occupied-text text-label-md font-semibold px-3 py-1.5 rounded-full">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-status-occupied-text" />
                                                            Tidak Tersedia
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Subtle Floating Inspect Pill on Hover */}
                                                <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
                                                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-card/95 backdrop-blur-sm border border-outline text-xs font-semibold text-on-surface shadow-sm">
                                                        <span className="material-symbols-outlined text-[15px] text-primary">
                                                            visibility
                                                        </span>
                                                        Lihat Detail &amp; Spek
                                                    </span>
                                                </div>
                                            </Link>

                                            {/* Card Details */}
                                            <div className="p-gutter-lg">
                                                <div className="flex items-start justify-between gap-gutter-sm mb-2">
                                                    <h2 className="font-title text-title-md text-on-surface-card">
                                                        <Link
                                                            href={`/katalog/${sepeda.id}`}
                                                            className="hover:text-primary transition-colors"
                                                        >
                                                            {sepeda.nama_sepeda}
                                                        </Link>
                                                    </h2>
                                                    <span className="text-label-md text-on-surface-muted bg-surface px-2.5 py-1 rounded-sm border border-outline shrink-0">
                                                        #{sepeda.kode_unit}
                                                    </span>
                                                </div>

                                                {/* Specs & Location Summary */}
                                                <div className="text-body-sm text-on-surface-muted mt-3">
                                                    <div className="flex items-start gap-2">
                                                        <span
                                                            className="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5"
                                                            aria-hidden="true"
                                                        >
                                                            location_on
                                                        </span>
                                                        <span className="leading-snug">
                                                            {sepeda.lokasi_parkir ||
                                                                sepeda.lokasi_rental}
                                                        </span>
                                                    </div>
                                                </div>

                                                {sepeda.spesifikasi && (
                                                    <p className="mt-3 text-body-sm text-on-surface-muted line-clamp-2">
                                                        {sepeda.spesifikasi}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {/* Pricing & Action Footer */}
                                        <div className="px-gutter-lg pb-gutter-lg pt-gutter-md border-t border-surface-divider flex items-center justify-between gap-gutter-md">
                                            <div>
                                                <p className="text-label-md uppercase text-on-surface-muted">
                                                    Tarif Sewa
                                                </p>
                                                <p
                                                    className={`font-price text-price-md ${tersedia
                                                            ? "text-on-surface"
                                                            : "text-on-surface-muted"
                                                        }`}
                                                >
                                                    Rp{" "}
                                                    {formatRupiah(
                                                        sepeda.tarif_per_jam,
                                                    )}
                                                    <span className="text-body-sm font-normal text-on-surface-muted">
                                                        {" "}
                                                        / jam
                                                    </span>
                                                </p>
                                            </div>

                                            {/* Tombol Aksi Sadar Peran (RBAC) */}
                                            {isMitra &&
                                                Number(sepeda.mitra_id) ===
                                                Number(currentUser?.id) ? (
                                                <Link
                                                    href="/mitra/dashboard"
                                                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-primary/40 bg-primary/10 hover:bg-primary/15 text-primary text-body-sm font-semibold transition-colors"
                                                >
                                                    <span
                                                        className="material-symbols-outlined text-[16px]"
                                                        aria-hidden="true"
                                                    >
                                                        tune
                                                    </span>
                                                    <span>
                                                        Unit Anda &bull; Kelola
                                                    </span>
                                                </Link>
                                            ) : isPreviewMode ? (
                                                <button
                                                    type="button"
                                                    disabled
                                                    aria-disabled="true"
                                                    title="Akun Mitra dan Admin tidak dapat melakukan pemesanan penyewaan sepeda."
                                                    className="bg-surface-container text-on-surface-container-muted border border-outline text-xs font-semibold px-4 py-2.5 rounded-lg cursor-not-allowed select-none"
                                                >
                                                    Khusus Akun Penyewa
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={!tersedia}
                                                    aria-disabled={!tersedia}
                                                    onClick={() =>
                                                        handleSewaClick(sepeda)
                                                    }
                                                    className={
                                                        tersedia
                                                            ? "bg-primary hover:bg-sage-hover text-on-primary text-body-md font-medium px-5 py-2.5 rounded-lg transition-colors duration-state-change flex items-center gap-1.5 cursor-pointer"
                                                            : "bg-surface-container text-on-surface-container-muted text-body-md font-medium px-5 py-2.5 rounded-lg cursor-not-allowed select-none flex items-center gap-1.5"
                                                    }
                                                >
                                                    <span>
                                                        {tersedia
                                                            ? "Sewa Sekarang"
                                                            : isDibooking
                                                                ? "Sedang Disewa"
                                                                : "Tidak Tersedia"}
                                                    </span>
                                                    {tersedia && (
                                                        <span className="material-symbols-outlined text-base">
                                                            arrow_forward
                                                        </span>
                                                    )}
                                                </button>
                                            )}
                                        </div>
                                    </article>
                                );
                            })}
                        </section>
                    )}
                </main>

                {/* 5. Editorial Footer */}
                <footer className="bg-surface-card border-t border-outline mt-section">
                    <div className="max-w-7xl mx-auto px-page-margin py-12 grid grid-cols-1 md:grid-cols-4 gap-gutter-xl">
                        <div className="md:col-span-2">
                            <div className="h-14 sm:h-16 w-44 sm:w-52 inline-flex items-center overflow-hidden mb-3">
                                <img
                                    src="/images/logo-obike.png"
                                    alt="O'BIKE Logo"
                                    className="w-full h-full object-contain object-left scale-[1.85] sm:scale-[2.0] origin-left mix-blend-multiply"
                                />
                            </div>
                            <p className="text-body-md text-on-surface-muted max-w-sm">
                                Sistem penyewaan sepeda modern untuk mobilitas
                                kampus dan perkotaan yang ramah lingkungan,
                                praktis, dan terintegrasi.
                            </p>
                        </div>

                        <div>
                            <h3 className="text-label-lg uppercase text-on-surface mb-4">
                                Layanan
                            </h3>
                            <ul className="space-y-2.5 text-body-md text-on-surface-muted">
                                <li>
                                    <Link
                                        href="/katalog"
                                        className="hover:text-primary transition-colors duration-state-change"
                                    >
                                        Katalog Sepeda
                                    </Link>
                                </li>
                                <li>
                                    <button
                                        type="button"
                                        onClick={() => setGuideModalOpen(true)}
                                        className="hover:text-primary transition-colors duration-state-change text-left"
                                    >
                                        Titik Lokasi Rental
                                    </button>
                                </li>
                                <li>
                                    <Link
                                        href="/register"
                                        className="hover:text-primary transition-colors duration-state-change"
                                    >
                                        Kemitraan Armada
                                    </Link>
                                </li>
                            </ul>
                        </div>

                        <div>
                            <h3 className="text-label-lg uppercase text-on-surface mb-4">
                                Bantuan &amp; Akun
                            </h3>
                            <ul className="space-y-2.5 text-body-md text-on-surface-muted">
                                <li>
                                    <button
                                        type="button"
                                        onClick={() => setGuideModalOpen(true)}
                                        className="hover:text-primary transition-colors duration-state-change text-left"
                                    >
                                        Panduan Penyewaan
                                    </button>
                                </li>
                                <li>
                                    <Link
                                        href={auth?.user ? "/booking" : "/login"}
                                        className="hover:text-primary transition-colors duration-state-change"
                                    >
                                        {auth?.user ? "Pesanan Saya" : "Masuk Akun"}
                                    </Link>
                                </li>
                                <li>
                                    <Link
                                        href="/"
                                        className="hover:text-primary transition-colors duration-state-change"
                                    >
                                        Beranda O&apos;BIKE
                                    </Link>
                                </li>
                            </ul>
                        </div>
                    </div>

                    <div className="border-t border-surface-divider py-6 px-page-margin text-center text-label-md text-on-surface-muted">
                        &copy; 2026 O&apos;BIKE Rental System. Seluruh hak cipta
                        dilindungi.
                    </div>
                </footer>
            </div>

            {guideModalOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="guide-modal-title"
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-sm"
                    onClick={() => setGuideModalOpen(false)}
                >
                    <div
                        className="w-full max-w-lg rounded-2xl border border-outline bg-surface-card p-6 shadow-xl space-y-5"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                                    Informasi Penyewaan
                                </p>
                                <h2
                                    id="guide-modal-title"
                                    className="font-display text-2xl text-on-surface mt-1"
                                >
                                    Panduan &amp; Titik Parkir
                                </h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setGuideModalOpen(false)}
                                aria-label="Tutup panduan"
                                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-outline bg-surface text-on-surface-muted hover:text-on-surface"
                            >
                                <span className="material-symbols-outlined text-[20px]">
                                    close
                                </span>
                            </button>
                        </div>

                        <div className="space-y-2.5 text-sm text-on-surface-muted">
                            <p className="font-semibold text-on-surface">
                                Cara Menyewa di O&apos;BIKE:
                            </p>
                            <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                                <li>
                                    Pilih unit berstatus{" "}
                                    <strong className="text-on-surface">Tersedia</strong>{" "}
                                    dan tentukan jadwal sewa Anda.
                                </li>
                                <li>
                                    Selesaikan pembayaran otomatis via Midtrans Snap atau unggah bukti transfer manual.
                                </li>
                                <li>
                                    Tunjukkan kode pesanan di titik parkir mitra untuk mengambil unit sepeda.
                                </li>
                            </ol>
                        </div>

                        <div className="rounded-xl border border-outline bg-surface p-4">
                            <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted mb-2.5">
                                Titik Parkir &amp; Pengambilan Aktif
                            </p>
                            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-on-surface">
                                {parkingLocations.map((loc) => (
                                    <li
                                        key={loc}
                                        className="flex items-start gap-2"
                                    >
                                        <span
                                            className="material-symbols-outlined text-[16px] text-primary shrink-0 mt-0.5"
                                            aria-hidden="true"
                                        >
                                            location_on
                                        </span>
                                        <span className="leading-snug">
                                            {loc}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={() => setGuideModalOpen(false)}
                                className="px-5 py-2.5 rounded-xl bg-primary hover:bg-sage-hover text-on-primary text-sm font-semibold transition-colors"
                            >
                                Mengerti
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
