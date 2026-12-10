import React, { useMemo } from "react";
import { Head, Link, useForm, usePage } from "@inertiajs/react";
import { RoundAvatar } from "../../Components/UserAvatarMenu";
import AppNavbar from "../../Components/AppNavbar";
import LocationViewerMap from "../../Components/Maps/LocationViewerMap";

const BASE_DURATION_PRESETS = [1, 2, 3, 4, 6, 8, 12, 24];

const formatRupiah = (amount) =>
    new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(Number(amount || 0));

const pad2 = (value) => String(value).padStart(2, "0");

const getDefaultStartDateTime = () => {
    const nextHour = new Date();
    nextHour.setMinutes(0, 0, 0);
    nextHour.setHours(nextHour.getHours() + 1);

    const date = `${nextHour.getFullYear()}-${pad2(nextHour.getMonth() + 1)}-${pad2(nextHour.getDate())}`;
    const time = `${pad2(nextHour.getHours())}:${pad2(nextHour.getMinutes())}`;
    return { date, time };
};

const formatDisplayDateTime = (dateObj) => {
    if (!dateObj || Number.isNaN(dateObj.getTime())) {
        return "-";
    }

    return new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    }).format(dateObj);
};

const formatLocalSqlDateTime = (dateObj) => {
    if (!dateObj || Number.isNaN(dateObj.getTime())) {
        return "";
    }

    return `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())} ${pad2(dateObj.getHours())}:${pad2(dateObj.getMinutes())}:00`;
};

const getStatusBadgeConfig = (status) => {
    if (status === "tersedia") {
        return {
            label: "TERSEDIA",
            className:
                "bg-status-available-bg text-status-available-text border border-status-available-text/15",
            dotClass: "bg-status-available-text",
        };
    }
    if (status === "dibooking") {
        return {
            label: "DIBOOKING",
            className:
                "bg-status-pending-bg text-status-pending-text border border-status-pending-text/15",
            dotClass: "bg-status-pending-text",
        };
    }
    return {
        label: "TIDAK TERSEDIA",
        className:
            "bg-status-occupied-bg text-status-occupied-text border border-status-occupied-text/15",
        dotClass: "bg-status-occupied-text",
    };
};

export default function BookingCreate({
    selectedSepeda = null,
    sepedas = [],
    activeSchedules = {},
    serviceFeeRate = 0.15,
}) {
    const { auth, flash } = usePage().props;
    const defaultStart = useMemo(() => getDefaultStartDateTime(), []);

    const initialBike = selectedSepeda || sepedas[0] || null;
    const initialMinDuration = Math.max(
        1,
        Number(initialBike?.min_durasi_jam ?? 1),
    );
    const initialMaxDuration = Math.max(
        initialMinDuration,
        Number(initialBike?.max_durasi_jam ?? 72),
    );
    const initialDuration = Math.min(
        initialMaxDuration,
        Math.max(initialMinDuration, 2),
    );

    const {
        data,
        setData,
        post,
        processing,
        errors,
        clearErrors,
        transform,
    } = useForm({
        sepeda_id: initialBike?.id ?? "",
        tanggal_sewa: defaultStart.date,
        jam_mulai: defaultStart.time,
        durasi_jam: initialDuration,
        catatan: "",
    });

    const activeSepeda = useMemo(() => {
        const numericId = Number(data.sepeda_id);
        return (
            sepedas.find((item) => item.id === numericId) ||
            (selectedSepeda?.id === numericId ? selectedSepeda : null)
        );
    }, [data.sepeda_id, sepedas, selectedSepeda]);

    const minDurasi = Math.max(1, Number(activeSepeda?.min_durasi_jam ?? 1));
    const maxDurasi = Math.max(
        minDurasi,
        Number(activeSepeda?.max_durasi_jam ?? 72),
    );

    const durationPresets = useMemo(() => {
        const filtered = BASE_DURATION_PRESETS.filter(
            (hours) => hours >= minDurasi && hours <= maxDurasi,
        ).slice(0, 6);

        if (!filtered.includes(minDurasi)) {
            return [minDurasi, ...filtered].slice(0, 6);
        }
        return filtered;
    }, [minDurasi, maxDurasi]);

    const durasiJamNumeric = Number(data.durasi_jam) || 0;
    const effectiveDuration = Math.min(
        maxDurasi,
        Math.max(minDurasi, durasiJamNumeric || minDurasi),
    );

    const schedulePreview = useMemo(() => {
        if (!data.tanggal_sewa || !data.jam_mulai) {
            return { start: null, end: null };
        }

        const start = new Date(`${data.tanggal_sewa}T${data.jam_mulai}:00`);
        if (Number.isNaN(start.getTime())) {
            return { start: null, end: null };
        }

        const end = new Date(
            start.getTime() + effectiveDuration * 60 * 60 * 1000,
        );
        return { start, end };
    }, [data.tanggal_sewa, data.jam_mulai, effectiveDuration]);

    // Kalkulasi real-time (sinkron dengan Booking::calculatePricing di backend: round ke Rupiah terdekat)
    const tarifPerJam = Number(activeSepeda?.tarif_per_jam ?? 0);
    const subtotalSewa =
        durasiJamNumeric >= 1 && tarifPerJam > 0
            ? durasiJamNumeric * tarifPerJam
            : 0;
    const biayaLayanan = Math.round(subtotalSewa * Number(serviceFeeRate));
    const totalPembayaran = subtotalSewa + biayaLayanan;
    const serviceFeePercent = Math.round(Number(serviceFeeRate) * 100);

    const specItems = useMemo(() => {
        if (!activeSepeda?.spesifikasi) {
            return [];
        }
        return activeSepeda.spesifikasi
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);
    }, [activeSepeda?.spesifikasi]);

    const unitSchedules = useMemo(() => {
        if (!activeSepeda) {
            return [];
        }
        return activeSchedules[activeSepeda.id] || [];
    }, [activeSchedules, activeSepeda]);

    const currentUser = auth?.user || null;
    const isMitra = currentUser?.role === "mitra";
    const isAdmin = currentUser?.role === "admin";
    const isPreviewMode = isMitra || isAdmin;
    const isOwnUnit =
        isMitra && Number(activeSepeda?.mitra_id) === Number(currentUser?.id);
    const isDibooking = activeSepeda?.status === "dibooking";
    const isUnavailable = Boolean(
        activeSepeda && activeSepeda.status !== "tersedia",
    );
    const isBookingLocked = isUnavailable || isPreviewMode;
    const statusBadge = getStatusBadgeConfig(activeSepeda?.status);

    const todayMinDate = useMemo(() => {
        const now = new Date();
        return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    }, []);

    const handleBikeChange = (nextId) => {
        const nextBike = sepedas.find((item) => item.id === Number(nextId));
        const nextMin = Math.max(1, Number(nextBike?.min_durasi_jam ?? 1));
        const nextMax = Math.max(
            nextMin,
            Number(nextBike?.max_durasi_jam ?? 72),
        );
        const clampedDuration = Math.min(
            nextMax,
            Math.max(nextMin, Number(data.durasi_jam) || nextMin),
        );

        setData((prev) => ({
            ...prev,
            sepeda_id: nextId,
            durasi_jam: clampedDuration,
        }));
        clearErrors("sepeda_id", "waktu_mulai", "durasi_jam", "waktu_selesai");
    };

    const handleDurationChange = (nextHours) => {
        setData("durasi_jam", nextHours);
        clearErrors("durasi_jam", "waktu_selesai", "waktu_mulai");
    };

    const handleStepper = (delta) => {
        const current = Number(data.durasi_jam) || minDurasi;
        const next = Math.min(maxDurasi, Math.max(minDurasi, current + delta));
        handleDurationChange(next);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!activeSepeda || isBookingLocked) {
            return;
        }

        const waktuMulaiStr = formatLocalSqlDateTime(schedulePreview.start);
        const waktuSelesaiStr = formatLocalSqlDateTime(schedulePreview.end);

        transform((formData) => ({
            sepeda_id: Number(formData.sepeda_id),
            tanggal_sewa: formData.tanggal_sewa,
            jam_mulai: formData.jam_mulai,
            durasi_jam: Number(formData.durasi_jam),
            waktu_mulai: waktuMulaiStr,
            waktu_selesai: waktuSelesaiStr,
            catatan: formData.catatan,
        }));

        post("/booking", {
            preserveScroll: true,
        });
    };

    const mitraInfo = activeSepeda?.mitra || null;

    return (
        <>
            <Head
                title={
                    activeSepeda
                        ? `Pesan ${activeSepeda.nama_sepeda} | O'BIKE`
                        : "Pemesanan Sepeda | O'BIKE"
                }
            />

            <div className="min-h-screen flex flex-col bg-surface text-on-surface font-body">
                <AppNavbar />

                <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-6 pb-28 lg:py-10">
                    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                        <Link
                            href="/katalog"
                            className="inline-flex items-center gap-1.5 text-body-sm font-medium text-primary hover:underline"
                        >
                            <span
                                className="material-symbols-outlined text-[18px]"
                                aria-hidden="true"
                            >
                                arrow_back
                            </span>
                            Kembali ke Katalog Sepeda
                        </Link>

                        {sepedas.length > 1 && (
                            <label className="flex items-center gap-2 text-body-sm">
                                <span className="text-on-surface-muted font-medium">
                                    Ganti Unit:
                                </span>
                                <select
                                    value={data.sepeda_id}
                                    onChange={(e) =>
                                        handleBikeChange(e.target.value)
                                    }
                                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-outline bg-surface-card text-body-sm text-on-surface focus:border-sage focus:ring-1 focus:ring-sage focus:outline-none"
                                >
                                    {sepedas.map((bike) => (
                                        <option key={bike.id} value={bike.id}>
                                            {bike.nama_sepeda} (#
                                            {bike.kode_unit}) -{" "}
                                            {formatRupiah(bike.tarif_per_jam)}
                                            /jam
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}
                    </div>

                    {flash?.success && (
                        <div
                            role="status"
                            className="mb-6 px-4 py-3 rounded-xl bg-status-available-bg text-status-available-text border border-sage/30 text-body-md font-medium flex items-start gap-2.5"
                        >
                            <span
                                className="material-symbols-outlined text-[20px] shrink-0 mt-0.5"
                                aria-hidden="true"
                            >
                                check_circle
                            </span>
                            <span>{flash.success}</span>
                        </div>
                    )}

                    {flash?.error && (
                        <div
                            role="alert"
                            className="mb-6 px-4 py-3 rounded-xl bg-status-occupied-bg text-status-occupied-text border border-status-occupied-text/20 text-body-md font-medium flex items-start gap-2.5"
                        >
                            <span
                                className="material-symbols-outlined text-[20px] shrink-0 mt-0.5"
                                aria-hidden="true"
                            >
                                error
                            </span>
                            <span>{flash.error}</span>
                        </div>
                    )}

                    {sepedas.length === 0 && !activeSepeda ? (
                        <div className="bg-surface-card border border-outline rounded-xl p-10 text-center space-y-4">
                            <span
                                className="material-symbols-outlined text-4xl text-on-surface-muted"
                                aria-hidden="true"
                            >
                                directions_bike
                            </span>
                            <h1 className="font-display text-headline-md font-semibold text-on-surface">
                                Belum ada unit sepeda yang dapat dipesan
                            </h1>
                            <p className="text-body-md text-on-surface-muted max-w-md mx-auto">
                                Saat ini seluruh unit sedang tidak tersedia.
                                Silakan cek kembali katalog beberapa saat lagi.
                            </p>
                            <Link
                                href="/katalog"
                                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-sage-hover font-headline text-label-lg"
                            >
                                Kembali ke Katalog
                            </Link>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                            {/* Kolom Kiri (7/12): Showcase Sepeda, Spesifikasi, Lokasi & Mitra */}
                            <div className="lg:col-span-7 space-y-6">
                                {activeSepeda && (
                                    <>
                                        {/* Showcase Foto Sepeda */}
                                        <section className="bg-surface-card border border-outline rounded-xl overflow-hidden">
                                            <div className="relative aspect-[4/3] bg-surface-container overflow-hidden">
                                                <img
                                                    src={
                                                        activeSepeda.display_foto_url ||
                                                        activeSepeda.foto_url ||
                                                        "https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=800&q=80"
                                                    }
                                                    alt={
                                                        activeSepeda.nama_sepeda
                                                    }
                                                    width="800"
                                                    height="600"
                                                    className="w-full h-full object-cover"
                                                />
                                                <div className="absolute top-4 left-4 flex flex-wrap items-center gap-2">
                                                    <span className="px-3 py-1.5 rounded-full bg-surface-card/95 border border-outline text-xs font-semibold text-on-surface">
                                                        {activeSepeda.jenis}
                                                    </span>
                                                    <span className="px-3 py-1.5 rounded-full bg-surface-card/95 border border-outline font-mono text-xs font-semibold text-on-surface-muted">
                                                        #{activeSepeda.kode_unit}
                                                    </span>
                                                </div>
                                                <div className="absolute top-4 right-4">
                                                    <span
                                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${statusBadge.className}`}
                                                    >
                                                        <span
                                                            className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotClass}`}
                                                            aria-hidden="true"
                                                        />
                                                        {statusBadge.label}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                                                <div className="space-y-1.5">
                                                    <h1 className="font-display text-display-lg-mobile md:text-headline-lg font-semibold tracking-tight text-on-surface">
                                                        {
                                                            activeSepeda.nama_sepeda
                                                        }
                                                    </h1>
                                                    <p className="text-body-md text-on-surface-muted flex items-start gap-2">
                                                        <span
                                                            className="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5"
                                                            aria-hidden="true"
                                                        >
                                                            location_on
                                                        </span>
                                                        <span className="leading-snug">
                                                            {activeSepeda.lokasi_parkir ||
                                                                activeSepeda.lokasi_rental}
                                                        </span>
                                                    </p>
                                                </div>

                                                <div className="sm:text-right shrink-0">
                                                    <p className="text-xs font-medium text-on-surface-muted">
                                                        Tarif Sewa Unit
                                                    </p>
                                                    <p className="font-price text-headline-md font-bold text-primary tabular-nums">
                                                        {formatRupiah(
                                                            tarifPerJam,
                                                        )}
                                                        <span className="text-body-sm font-normal text-on-surface-muted">
                                                            {" "}
                                                            / jam
                                                        </span>
                                                    </p>
                                                </div>
                                            </div>
                                        </section>

                                        {/* Kartu Spesifikasi Sepeda */}
                                        <section className="bg-surface-card border border-outline rounded-xl p-6 space-y-4">
                                            <div className="flex items-center justify-between gap-3">
                                                <h2 className="font-display text-headline-md font-semibold tracking-tight text-on-surface">
                                                    Spesifikasi Sepeda
                                                </h2>
                                                <span className="text-xs font-medium text-on-surface-container-muted bg-surface-container px-3 py-1 rounded-full">
                                                    Durasi {minDurasi}&ndash;
                                                    {maxDurasi} Jam
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                                <div className="rounded-lg bg-surface border border-outline p-3.5">
                                                    <p className="text-xs text-on-surface-muted">
                                                        Kategori
                                                    </p>
                                                    <p className="text-body-sm font-semibold text-on-surface mt-0.5">
                                                        {activeSepeda.jenis}
                                                    </p>
                                                </div>
                                                <div className="rounded-lg bg-surface border border-outline p-3.5">
                                                    <p className="text-xs text-on-surface-muted">
                                                        Kode Unit
                                                    </p>
                                                    <p className="font-mono text-body-sm font-semibold text-on-surface mt-0.5">
                                                        #{activeSepeda.kode_unit}
                                                    </p>
                                                </div>
                                                <div className="rounded-lg bg-surface border border-outline p-3.5 col-span-2 sm:col-span-1">
                                                    <p className="text-xs text-on-surface-muted">
                                                        Rentang Sewa
                                                    </p>
                                                    <p className="text-body-sm font-semibold text-on-surface mt-0.5 tabular-nums">
                                                        Min {minDurasi} jam
                                                        &middot; Maks{" "}
                                                        {maxDurasi} jam
                                                    </p>
                                                </div>
                                            </div>

                                            {specItems.length > 0 && (
                                                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                                    {specItems.map((spec) => (
                                                        <li
                                                            key={spec}
                                                            className="flex items-start gap-2 text-body-sm text-on-surface"
                                                        >
                                                            <span
                                                                className="material-symbols-outlined text-[18px] text-sage-deep shrink-0 mt-0.5"
                                                                aria-hidden="true"
                                                            >
                                                                check_circle
                                                            </span>
                                                            <span>{spec}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </section>

                                        {/* Kartu Lokasi Pengambilan & Informasi Mitra */}
                                        <section className="bg-surface-card border border-outline rounded-xl p-6 space-y-5">
                                            <h2 className="font-display text-headline-md font-semibold tracking-tight text-on-surface">
                                                Titik Pengambilan Sepeda &amp;
                                                Informasi Mitra
                                            </h2>

                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl bg-surface-container/70 border border-outline p-4">
                                                <div className="flex items-center gap-3.5">
                                                    <RoundAvatar
                                                        src={
                                                            mitraInfo?.avatar_url
                                                        }
                                                        name={
                                                            mitraInfo?.nama_rental ||
                                                            mitraInfo?.name ||
                                                            "O'BIKE Official"
                                                        }
                                                        sizeClass="w-12 h-12 text-sm"
                                                    />
                                                    <div>
                                                        <p className="font-title text-title-md text-on-surface-container">
                                                            {mitraInfo?.nama_rental ||
                                                                mitraInfo?.name ||
                                                                "Armada Resmi O'BIKE"}
                                                        </p>
                                                        <p className="text-body-sm text-on-surface-container-muted">
                                                            {activeSepeda.lokasi_parkir ||
                                                                mitraInfo?.alamat_lokasi ||
                                                                activeSepeda.lokasi_rental}
                                                        </p>
                                                        {mitraInfo?.no_hp && (
                                                            <p className="text-xs font-medium text-on-surface-container mt-0.5 tabular-nums">
                                                                Kontak:{" "}
                                                                {
                                                                    mitraInfo.no_hp
                                                                }
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>

                                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-available-text bg-status-available-bg px-3 py-1.5 rounded-full self-start sm:self-center shrink-0">
                                                    <span
                                                        className="material-symbols-outlined text-[15px]"
                                                        aria-hidden="true"
                                                    >
                                                        verified
                                                    </span>
                                                    Mitra Terdata
                                                </span>
                                            </div>

                                            <LocationViewerMap
                                                latitude={
                                                    activeSepeda.latitude ??
                                                    mitraInfo?.latitude ??
                                                    null
                                                }
                                                longitude={
                                                    activeSepeda.longitude ??
                                                    mitraInfo?.longitude ??
                                                    null
                                                }
                                                lokasiParkir={
                                                    activeSepeda.lokasi_parkir ||
                                                    activeSepeda.lokasi_rental
                                                }
                                                mitraName={
                                                    mitraInfo?.nama_rental ||
                                                    mitraInfo?.name ||
                                                    "Armada Resmi O'BIKE"
                                                }
                                                alamatLengkap={
                                                    activeSepeda.alamat_lengkap ||
                                                    mitraInfo?.alamat_mitra ||
                                                    mitraInfo?.alamat_lokasi ||
                                                    ""
                                                }
                                                ctaLabel="Cek Rute di Google Maps"
                                            />

                                            {unitSchedules.length > 0 && (
                                                <div className="rounded-xl bg-surface border border-outline p-4 space-y-2.5">
                                                    <div className="flex items-center gap-2">
                                                        <span
                                                            className="material-symbols-outlined text-[18px] text-sage-deep"
                                                            aria-hidden="true"
                                                        >
                                                            schedule
                                                        </span>
                                                        <h3 className="font-title text-body-md font-semibold text-on-surface">
                                                            Jadwal Terpesan pada
                                                            Unit Ini
                                                        </h3>
                                                    </div>
                                                    <p className="text-xs text-on-surface-muted">
                                                        Pilih jam di luar
                                                        rentang berikut agar
                                                        tidak bentrok:
                                                    </p>
                                                    <ul className="space-y-1.5">
                                                        {unitSchedules.map(
                                                            (slot) => (
                                                                <li
                                                                    key={
                                                                        slot.id
                                                                    }
                                                                    className="px-3 py-2 rounded-lg bg-surface-card border border-outline text-body-sm flex items-center justify-between gap-2"
                                                                >
                                                                    <span className="font-medium text-on-surface tabular-nums">
                                                                        {
                                                                            slot.label
                                                                        }
                                                                    </span>
                                                                    <span className="text-xs font-semibold text-status-pending-text bg-status-pending-bg px-2.5 py-0.5 rounded-full">
                                                                        {
                                                                            slot.status
                                                                        }
                                                                    </span>
                                                                </li>
                                                            ),
                                                        )}
                                                    </ul>
                                                </div>
                                            )}
                                        </section>
                                    </>
                                )}
                            </div>

                            {/* Kolom Kanan (5/12, Sticky): Kartu Hitung Biaya Sewa */}
                            <aside className="lg:col-span-5 lg:sticky lg:top-24">
                                <section className="bg-surface-card border border-outline rounded-xl p-6 sm:p-7 space-y-5">
                                    <div className="pb-4 border-b border-outline">
                                        <h2 className="font-display text-headline-md font-semibold tracking-tight text-on-surface">
                                            {isPreviewMode
                                                ? "Pratinjau Tarif & Sewa"
                                                : isUnavailable
                                                  ? "Status Ketersediaan Unit"
                                                  : "Hitung Biaya Sewa"}
                                        </h2>
                                        <p className="text-body-sm text-on-surface-muted mt-1">
                                            {isPreviewMode
                                                ? "Tampilan pratinjau kalkulasi biaya yang dilihat penyewa."
                                                : isUnavailable
                                                  ? "Pemesanan sementara dinonaktifkan untuk unit ini."
                                                  : "Atur waktu pengambilan dan durasi untuk melihat total biaya secara langsung."}
                                        </p>
                                    </div>

                                    {isPreviewMode && (
                                        <div
                                            role="status"
                                            className="rounded-xl border border-primary/25 bg-surface-container/70 p-4 text-xs text-on-surface leading-relaxed space-y-2"
                                        >
                                            <p className="font-semibold flex items-center gap-1.5 text-primary">
                                                <span className="material-symbols-outlined text-[18px]">
                                                    visibility
                                                </span>
                                                {isMitra
                                                    ? "Mode Pratinjau Mitra"
                                                    : "Mode Pratinjau Admin"}
                                            </p>
                                            <p className="text-on-surface-muted">
                                                {isMitra
                                                    ? "Akun Mitra hanya dapat melihat pratinjau detail unit dan tidak dapat membuat pesanan sewa."
                                                    : "Akun Admin hanya memiliki akses monitoring dan tidak dapat melakukan pemesanan."}
                                            </p>
                                        </div>
                                    )}

                                    {!isPreviewMode && isUnavailable && (
                                        <div
                                            role="status"
                                            className={`rounded-xl border p-4 text-xs leading-relaxed space-y-1.5 ${
                                                isDibooking
                                                    ? "border-amber-300 bg-amber-50 text-amber-950"
                                                    : "border-status-occupied-text/25 bg-status-occupied-bg text-status-occupied-text"
                                            }`}
                                        >
                                            <p className="font-semibold flex items-center gap-1.5">
                                                <span className="material-symbols-outlined text-[18px]">
                                                    {isDibooking
                                                        ? "event_busy"
                                                        : "build_circle"}
                                                </span>
                                                {isDibooking
                                                    ? "Unit Sedang Disewa"
                                                    : "Unit Tidak Tersedia"}
                                            </p>
                                            <p>
                                                {isDibooking
                                                    ? "Unit ini sedang disewa oleh pengguna lain. Anda tetap dapat melihat spesifikasi dan titik lokasinya di bawah, atau pilih unit serupa yang tersedia di katalog."
                                                    : "Unit ini sedang dalam perawatan / tidak tersedia untuk disewa sementara waktu."}
                                            </p>
                                        </div>
                                    )}

                                    <form
                                        id="booking-create-form"
                                        onSubmit={handleSubmit}
                                        noValidate
                                        className="space-y-5"
                                    >
                                        <fieldset
                                            disabled={isBookingLocked}
                                            className={
                                                isBookingLocked
                                                    ? "space-y-5 opacity-60 pointer-events-none select-none"
                                                    : "space-y-5"
                                            }
                                        >
                                        {(errors.waktu_mulai ||
                                            errors.sepeda_id) && (
                                            <div
                                                role="alert"
                                                className="px-4 py-3 rounded-xl bg-status-occupied-bg text-status-occupied-text border border-status-occupied-text/25 text-body-sm font-medium flex items-start gap-2.5"
                                            >
                                                <span
                                                    className="material-symbols-outlined text-[20px] shrink-0 mt-0.5"
                                                    aria-hidden="true"
                                                >
                                                    event_busy
                                                </span>
                                                <span>
                                                    {errors.waktu_mulai ||
                                                        errors.sepeda_id}
                                                </span>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                            <label className="flex flex-col gap-1.5">
                                                <span className="font-body text-label-md font-medium text-on-surface">
                                                    Tanggal Mulai
                                                </span>
                                                <input
                                                    type="date"
                                                    min={todayMinDate}
                                                    aria-invalid={Boolean(
                                                        errors.waktu_mulai,
                                                    )}
                                                    value={data.tanggal_sewa}
                                                    onChange={(e) => {
                                                        setData(
                                                            "tanggal_sewa",
                                                            e.target.value,
                                                        );
                                                        clearErrors(
                                                            "waktu_mulai",
                                                            "waktu_selesai",
                                                        );
                                                    }}
                                                    className={`w-full min-h-[44px] px-3 py-2 rounded-lg border ${
                                                        errors.waktu_mulai
                                                            ? "border-status-occupied-text focus:border-status-occupied-text focus:ring-status-occupied-text"
                                                            : "border-outline focus:border-sage focus:ring-sage"
                                                    } bg-surface text-body-md font-normal text-on-surface focus:ring-1 focus:outline-none`}
                                                />
                                            </label>

                                            <label className="flex flex-col gap-1.5">
                                                <span className="font-body text-label-md font-medium text-on-surface">
                                                    Jam Ambil
                                                </span>
                                                <input
                                                    type="time"
                                                    aria-invalid={Boolean(
                                                        errors.waktu_mulai,
                                                    )}
                                                    value={data.jam_mulai}
                                                    onChange={(e) => {
                                                        setData(
                                                            "jam_mulai",
                                                            e.target.value,
                                                        );
                                                        clearErrors(
                                                            "waktu_mulai",
                                                            "waktu_selesai",
                                                        );
                                                    }}
                                                    className={`w-full min-h-[44px] px-3 py-2 rounded-lg border ${
                                                        errors.waktu_mulai
                                                            ? "border-status-occupied-text focus:border-status-occupied-text focus:ring-status-occupied-text"
                                                            : "border-outline focus:border-sage focus:ring-sage"
                                                    } bg-surface text-body-md font-normal text-on-surface focus:ring-1 focus:outline-none`}
                                                />
                                            </label>
                                        </div>

                                        {/* Durasi Stepper + Preset */}
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <label
                                                    htmlFor="durasi-jam-input"
                                                    className="font-body text-label-md font-medium text-on-surface"
                                                >
                                                    Durasi Sewa
                                                </label>
                                                <span className="text-xs text-on-surface-muted tabular-nums">
                                                    Batas unit: {minDurasi}
                                                    &ndash;{maxDurasi} jam
                                                </span>
                                            </div>

                                            <div className="flex items-center justify-between gap-3 rounded-lg border border-outline bg-surface p-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleStepper(-1)
                                                    }
                                                    disabled={
                                                        durasiJamNumeric <=
                                                        minDurasi
                                                    }
                                                    aria-label="Kurangi 1 jam"
                                                    className="w-10 h-10 rounded-md border border-outline bg-surface-card text-on-surface hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer"
                                                >
                                                    <span
                                                        className="material-symbols-outlined text-[20px]"
                                                        aria-hidden="true"
                                                    >
                                                        remove
                                                    </span>
                                                </button>

                                                <div className="flex items-center gap-1.5">
                                                    <input
                                                        id="durasi-jam-input"
                                                        type="number"
                                                        min={minDurasi}
                                                        max={maxDurasi}
                                                        aria-invalid={Boolean(
                                                            errors.durasi_jam ||
                                                                errors.waktu_selesai,
                                                        )}
                                                        value={data.durasi_jam}
                                                        onChange={(e) =>
                                                            handleDurationChange(
                                                                e.target.value,
                                                            )
                                                        }
                                                        className="w-16 text-center font-headline text-title-md font-bold text-on-surface bg-transparent border-0 focus:ring-0 p-0 tabular-nums"
                                                    />
                                                    <span className="text-body-sm font-medium text-on-surface-muted">
                                                        jam
                                                    </span>
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleStepper(1)
                                                    }
                                                    disabled={
                                                        durasiJamNumeric >=
                                                        maxDurasi
                                                    }
                                                    aria-label="Tambah 1 jam"
                                                    className="w-10 h-10 rounded-md border border-outline bg-surface-card text-on-surface hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer"
                                                >
                                                    <span
                                                        className="material-symbols-outlined text-[20px]"
                                                        aria-hidden="true"
                                                    >
                                                        add
                                                    </span>
                                                </button>
                                            </div>

                                            <div className="flex flex-wrap gap-1.5">
                                                {durationPresets.map(
                                                    (hours) => {
                                                        const active =
                                                            Number(
                                                                data.durasi_jam,
                                                            ) === hours;
                                                        return (
                                                            <button
                                                                key={hours}
                                                                type="button"
                                                                onClick={() =>
                                                                    handleDurationChange(
                                                                        hours,
                                                                    )
                                                                }
                                                                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                                                    active
                                                                        ? "bg-primary text-on-primary border-primary"
                                                                        : "bg-surface text-on-surface border-outline hover:border-sage"
                                                                }`}
                                                            >
                                                                {hours} Jam
                                                            </button>
                                                        );
                                                    },
                                                )}
                                            </div>

                                            {(errors.durasi_jam ||
                                                errors.waktu_selesai) && (
                                                <p className="text-xs text-status-occupied-text font-medium">
                                                    {errors.durasi_jam ||
                                                        errors.waktu_selesai}
                                                </p>
                                            )}
                                        </div>

                                        {/* Estimasi Pengembalian */}
                                        <div className="rounded-lg bg-surface-container/70 border border-outline px-4 py-3 flex items-center justify-between gap-2 text-body-sm">
                                            <span className="text-on-surface-container-muted font-medium">
                                                Waktu Selesai
                                            </span>
                                            <span className="font-semibold text-on-surface-container tabular-nums">
                                                {formatDisplayDateTime(
                                                    schedulePreview.end,
                                                )}
                                            </span>
                                        </div>

                                        <label className="flex flex-col gap-1.5">
                                            <span className="font-body text-label-md font-medium text-on-surface">
                                                Catatan (Opsional)
                                            </span>
                                            <textarea
                                                rows={2}
                                                value={data.catatan}
                                                onChange={(e) =>
                                                    setData(
                                                        "catatan",
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Contoh: Mohon siapkan helm ukuran M."
                                                className="w-full px-3.5 py-2.5 rounded-lg border border-outline bg-surface text-body-sm font-normal text-on-surface placeholder:text-on-surface-muted focus:border-sage focus:ring-1 focus:ring-sage focus:outline-none"
                                            />
                                            {errors.catatan && (
                                                <span className="text-xs text-status-occupied-text font-medium">
                                                    {errors.catatan}
                                                </span>
                                            )}
                                        </label>

                                        {/* Rincian Biaya Transparan + Layanan Aplikasi 15% */}
                                        <div className="border-t border-outline pt-4 space-y-2.5 text-body-sm">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-on-surface-muted">
                                                    Tarif Sewa (
                                                    {formatRupiah(tarifPerJam)}{" "}
                                                    &times;{" "}
                                                    {durasiJamNumeric || 0} jam)
                                                </span>
                                                <span className="font-medium text-on-surface tabular-nums">
                                                    {formatRupiah(subtotalSewa)}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-on-surface-muted">
                                                    Biaya Layanan Aplikasi (
                                                    {serviceFeePercent}%)
                                                </span>
                                                <span className="font-medium text-on-surface tabular-nums">
                                                    {formatRupiah(biayaLayanan)}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 pt-3 border-t border-outline">
                                                <span className="font-headline text-title-md text-on-surface">
                                                    Total Pembayaran
                                                </span>
                                                <span className="font-price text-headline-md font-bold text-primary tabular-nums">
                                                    {formatRupiah(
                                                        totalPembayaran,
                                                    )}
                                                </span>
                                            </div>
                                        </div>
                                        </fieldset>

                                        {isOwnUnit ? (
                                            <Link
                                                href="/mitra/dashboard"
                                                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg border border-primary/40 bg-primary/10 hover:bg-primary/15 text-primary transition-colors font-headline text-label-lg"
                                            >
                                                <span className="material-symbols-outlined text-[18px]">
                                                    tune
                                                </span>
                                                <span>
                                                    Unit Anda &bull; Kelola di
                                                    Dashboard
                                                </span>
                                            </Link>
                                        ) : isPreviewMode ? (
                                            <button
                                                type="button"
                                                disabled
                                                aria-disabled="true"
                                                className="w-full min-h-[48px] px-6 py-3 rounded-lg bg-surface-container text-on-surface-container-muted border border-outline font-headline text-label-lg cursor-not-allowed"
                                            >
                                                Khusus Akun Penyewa
                                            </button>
                                        ) : isUnavailable ? (
                                            <div className="space-y-2.5">
                                                <button
                                                    type="button"
                                                    disabled
                                                    aria-disabled="true"
                                                    className="w-full min-h-[48px] px-6 py-3 rounded-lg bg-surface-container text-on-surface-container-muted border border-outline font-headline text-label-lg cursor-not-allowed"
                                                >
                                                    {isDibooking
                                                        ? "Unit Sedang Disewa"
                                                        : "Tidak Tersedia"}
                                                </button>
                                                <Link
                                                    href="/katalog?status=tersedia"
                                                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-primary hover:bg-sage-hover text-on-primary transition-colors font-headline text-label-md"
                                                >
                                                    <span>
                                                        Cari Unit Tersedia
                                                        Lainnya
                                                    </span>
                                                    <span className="material-symbols-outlined text-[18px]">
                                                        arrow_forward
                                                    </span>
                                                </Link>
                                            </div>
                                        ) : (
                                            <>
                                                <button
                                                    type="submit"
                                                    disabled={
                                                        processing ||
                                                        !activeSepeda ||
                                                        isBookingLocked
                                                    }
                                                    className="w-full min-h-[48px] px-6 py-3 rounded-lg bg-primary text-on-primary hover:bg-sage-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-headline text-label-lg cursor-pointer"
                                                >
                                                    {processing
                                                        ? "Memproses Pesanan..."
                                                        : "Konfirmasi & Buat Pesanan"}
                                                </button>

                                                <p className="text-xs text-on-surface-muted text-center">
                                                    Status awal pesanan adalah{" "}
                                                    <strong className="text-on-surface">
                                                        Menunggu Pembayaran
                                                    </strong>
                                                    . Total diverifikasi otomatis
                                                    oleh server.
                                                </p>
                                            </>
                                        )}
                                    </form>
                                </section>
                            </aside>
                        </div>
                    )}
                </main>

                {/* Sticky Bottom Bar khusus Mobile */}
                {activeSepeda && (
                    <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-card/95 backdrop-blur-sm border-t border-outline px-4 py-3 shadow-lg">
                        <div className="max-w-lg mx-auto flex items-center justify-between gap-4">
                            <div>
                                <p className="text-xs text-on-surface-muted">
                                    Total ({durasiJamNumeric || 0} jam + layanan{" "}
                                    {serviceFeePercent}%)
                                </p>
                                <p className="font-price text-title-md font-bold text-primary tabular-nums">
                                    {formatRupiah(totalPembayaran)}
                                </p>
                            </div>
                            {isOwnUnit ? (
                                <Link
                                    href="/mitra/dashboard"
                                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-lg border border-primary/40 bg-primary/10 text-primary font-headline text-xs font-semibold shrink-0"
                                >
                                    Kelola Unit
                                </Link>
                            ) : isPreviewMode ? (
                                <button
                                    type="button"
                                    disabled
                                    className="min-h-[44px] px-4 py-2 rounded-lg bg-surface-container text-on-surface-container-muted font-headline text-xs font-semibold cursor-not-allowed shrink-0"
                                >
                                    Khusus Penyewa
                                </button>
                            ) : isUnavailable ? (
                                <Link
                                    href="/katalog?status=tersedia"
                                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-lg bg-primary text-on-primary font-headline text-xs font-semibold shrink-0"
                                >
                                    Cari Unit Lain
                                </Link>
                            ) : (
                                <button
                                    type="submit"
                                    form="booking-create-form"
                                    disabled={
                                        processing ||
                                        !activeSepeda ||
                                        isBookingLocked
                                    }
                                    className="min-h-[44px] px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-sage-hover disabled:opacity-50 disabled:cursor-not-allowed font-headline text-label-lg cursor-pointer shrink-0"
                                >
                                    {processing
                                        ? "Memproses..."
                                        : "Buat Pesanan"}
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
