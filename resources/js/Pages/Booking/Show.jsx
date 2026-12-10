import React, { useEffect, useRef, useState } from "react";
import { Head, Link, router, useForm, usePage } from "@inertiajs/react";
import { RoundAvatar } from "../../Components/UserAvatarMenu";
import AppNavbar from "../../Components/AppNavbar";
import ProofLightboxModal from "../../Components/ProofLightboxModal";
import CancelBookingModal from "../../Components/CancelBookingModal";
import ConfirmModal from "../../Components/ConfirmModal";
import LocationViewerMap from "../../Components/Maps/LocationViewerMap";

const PAYMENT_METHODS = [
    {
        id: "Transfer Bank",
        title: "Transfer Bank",
        subtitle: "BCA, Mandiri, BRI, BNI",
        icon: "account_balance",
        instruction:
            "Transfer ke Rekening BCA 8210-4455-90 a.n. PT OBIKE Rental Indonesia (atau Mandiri 130-00-8899123-4) sesuai nominal total pembayaran.",
    },
    {
        id: "E-Wallet",
        title: "E-Wallet",
        subtitle: "GoPay, OVO, DANA, ShopeePay",
        icon: "account_balance_wallet",
        instruction:
            "Kirim ke nomor E-Wallet resmi O'BIKE 0812-3456-7890 a.n. O'BIKE Official, lalu unggah tangkapan layar bukti transaksi berhasil.",
    },
    {
        id: "QRIS",
        title: "Scan QR / QRIS",
        subtitle: "QRIS Nasional semua bank & e-wallet",
        icon: "qr_code_2",
        instruction:
            "Pindai kode QRIS O'BIKE (NMID: ID1026000019283) melalui aplikasi mobile banking/e-wallet Anda, lalu unggah bukti bayar JPG/PNG.",
    },
    {
        id: "COD / Bayar di Lokasi",
        title: "COD / Bayar di Lokasi",
        subtitle: "Bayar langsung saat pengambilan unit",
        icon: "storefront",
        instruction:
            "Unggah foto konfirmasi identitas/tanda jadi atau bukti kesepakatan pembayaran di lokasi pengambilan agar admin/mitra dapat memverifikasi.",
    },
];

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png"]);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png)$/i;
const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const formatRupiah = (amount) =>
    new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(Number(amount || 0));

const getStatusBadgeClasses = (status) => {
    switch (status) {
        case "Menunggu Pembayaran":
        case "Menunggu Verifikasi":
            return "bg-status-pending-bg text-status-pending-text";
        case "Menunggu Konfirmasi Pembatalan":
            return "bg-amber-100 text-amber-900 border border-amber-300";
        case "Dikonfirmasi":
        case "Selesai":
            return "bg-status-available-bg text-status-available-text";
        case "Dibatalkan":
            return "bg-status-occupied-bg text-status-occupied-text";
        default:
            return "bg-surface-container text-on-surface-container";
    }
};

const getXsrfToken = () => {
    const match = document.cookie
        .split("; ")
        .find((row) => row.startsWith("XSRF-TOKEN="));
    return match ? decodeURIComponent(match.split("=")[1]) : "";
};

export default function BookingShow({ booking }) {
    const { auth, flash, midtrans } = usePage().props;
    const fileInputRef = useRef(null);
    const isCodPayment =
        booking.pembayaran?.payment_type === "cod" ||
        String(booking.pembayaran?.metode_pembayaran || "").toLowerCase() ===
            "cod";
    const isCodPending =
        isCodPayment && booking.pembayaran?.status_verifikasi === "Pending";
    const isMidtransAutoVerified =
        booking.pembayaran?.status_verifikasi === "Valid" &&
        !isCodPayment &&
        !booking.pembayaran?.bukti_url;

    const [paymentTab, setPaymentTab] = useState(
        isCodPending ? "cod" : "midtrans",
    );
    const [codSubmitting, setCodSubmitting] = useState(false);
    const [confirmCodOpen, setConfirmCodOpen] = useState(false);
    const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
    const [actionProcessing, setActionProcessing] = useState(false);
    const [previewUrl, setPreviewUrl] = useState(null);
    const [clientFileError, setClientFileError] = useState("");
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const [cancelModalOpen, setCancelModalOpen] = useState(false);

    // Midtrans state
    const [snapReady, setSnapReady] = useState(
        typeof window !== "undefined" && Boolean(window.snap),
    );
    const [midtransLoading, setMidtransLoading] = useState(false);
    const [syncingStatus, setSyncingStatus] = useState(false);
    const [midtransNotice, setMidtransNotice] = useState({
        type: "",
        message: "",
    });
    const [hasMidtransOrder, setHasMidtransOrder] = useState(
        Boolean(booking.pembayaran?.midtrans_order_id),
    );

    const { data, setData, post, processing, errors, clearErrors, reset } =
        useForm({
            metode_pembayaran:
                booking.pembayaran?.metode_pembayaran &&
                !String(booking.pembayaran.metode_pembayaran).startsWith(
                    "Midtrans",
                )
                    ? booking.pembayaran.metode_pembayaran
                    : "Transfer Bank",
            bukti_transfer: null,
            catatan_pelanggan: booking.pembayaran?.catatan_pelanggan || "",
        });

    useEffect(() => {
        if (!midtrans?.client_key || !midtrans?.snap_url) {
            return undefined;
        }

        if (window.snap) {
            setSnapReady(true);
            return undefined;
        }

        const existingScript = document.querySelector(
            'script[data-midtrans-snap="true"]',
        );
        if (existingScript) {
            const onLoad = () => setSnapReady(true);
            existingScript.addEventListener("load", onLoad);
            return () => existingScript.removeEventListener("load", onLoad);
        }

        const script = document.createElement("script");
        script.src = midtrans.snap_url;
        script.setAttribute("data-client-key", midtrans.client_key);
        script.setAttribute("data-midtrans-snap", "true");
        script.async = true;
        script.onload = () => setSnapReady(true);
        document.body.appendChild(script);

        return undefined;
    }, [midtrans?.client_key, midtrans?.snap_url]);

    useEffect(() => {
        setHasMidtransOrder(Boolean(booking.pembayaran?.midtrans_order_id));
    }, [booking.pembayaran?.midtrans_order_id]);

    useEffect(() => {
        return () => {
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const activeMethod =
        PAYMENT_METHODS.find((m) => m.id === data.metode_pembayaran) ||
        PAYMENT_METHODS[0];

    const isOwner = auth?.user?.email === booking.penyewa?.email;
    const isRejected = booking.pembayaran?.status_verifikasi === "Ditolak";
    const canPay =
        isOwner && (booking.status === "Menunggu Pembayaran" || isRejected);
    const canVerify =
        auth?.user?.role === "admin" || auth?.user?.role === "mitra";

    const syncMidtransStatus = async () => {
        setSyncingStatus(true);
        setMidtransNotice({ type: "", message: "" });

        try {
            const res = await fetch(`/booking/${booking.id}/midtrans/sync`, {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                    "X-XSRF-TOKEN": getXsrfToken(),
                },
                credentials: "same-origin",
            });

            const json = await res.json();
            if (!res.ok) {
                setMidtransNotice({
                    type: "error",
                    message:
                        json.message ||
                        "Gagal memeriksa status pembayaran Midtrans.",
                });
                return;
            }

            if (json.booking_status === "Dikonfirmasi") {
                setMidtransNotice({
                    type: "success",
                    message:
                        "Pembayaran via Midtrans berhasil diverifikasi lunas! Pesanan Anda kini aktif.",
                });
            } else {
                setMidtransNotice({
                    type: "info",
                    message: `Status transaksi Midtrans saat ini: ${json.transaction_status || "pending"}.`,
                });
            }

            router.reload({ only: ["booking"] });
        } catch {
            setMidtransNotice({
                type: "error",
                message:
                    "Tidak dapat terhubung ke server untuk menyinkronkan status Midtrans.",
            });
        } finally {
            setSyncingStatus(false);
        }
    };

    const handlePayWithMidtrans = async () => {
        setMidtransLoading(true);
        setMidtransNotice({ type: "", message: "" });

        try {
            const res = await fetch(`/booking/${booking.id}/midtrans/token`, {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                    "X-XSRF-TOKEN": getXsrfToken(),
                },
                credentials: "same-origin",
            });

            const json = await res.json();
            if (!res.ok || !json.snap_token) {
                setMidtransNotice({
                    type: "error",
                    message:
                        json.message ||
                        "Gagal membuat sesi pembayaran Midtrans. Pastikan kunci Sandbox sudah terisi di .env.",
                });
                return;
            }

            setHasMidtransOrder(true);

            if (!window.snap) {
                setMidtransNotice({
                    type: "error",
                    message:
                        "Script Midtrans Snap belum termuat. Silakan muat ulang halaman dan coba lagi.",
                });
                return;
            }

            window.snap.pay(json.snap_token, {
                onSuccess: () => {
                    syncMidtransStatus();
                },
                onPending: () => {
                    syncMidtransStatus();
                },
                onError: () => {
                    setMidtransNotice({
                        type: "error",
                        message:
                            "Pembayaran Midtrans gagal diproses. Silakan coba kembali atau gunakan upload bukti transfer manual.",
                    });
                },
                onClose: () => {
                    setMidtransNotice({
                        type: "info",
                        message:
                            "Jendela pembayaran ditutup. Jika Anda sudah membayar di Simulator Midtrans, klik tombol 'Cek Status Pembayaran'.",
                    });
                },
            });
        } catch {
            setMidtransNotice({
                type: "error",
                message: "Terjadi kendala jaringan saat menghubungi Midtrans.",
            });
        } finally {
            setMidtransLoading(false);
        }
    };

    const handleFileChange = (e) => {
        const file = e.target.files?.[0] || null;
        clearErrors("bukti_transfer");
        setClientFileError("");

        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
        }

        if (!file) {
            setData("bukti_transfer", null);
            return;
        }

        const isValidType =
            ALLOWED_MIME_TYPES.has(file.type) &&
            ALLOWED_EXTENSIONS.test(file.name);

        if (!isValidType) {
            setData("bukti_transfer", null);
            setClientFileError(
                "Format file tidak didukung. Hanya file gambar JPG, JPEG, atau PNG yang diperbolehkan (PDF, EXE, WEBP ditolak).",
            );
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
            return;
        }

        if (file.size > MAX_FILE_SIZE_BYTES) {
            setData("bukti_transfer", null);
            setClientFileError(
                "Ukuran file terlalu besar. Maksimal ukuran bukti pembayaran adalah 2 MB.",
            );
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
            return;
        }

        setData("bukti_transfer", file);
        setPreviewUrl(URL.createObjectURL(file));
    };

    const handleUploadSubmit = (e) => {
        e.preventDefault();

        if (!data.bukti_transfer) {
            setClientFileError(
                "Silakan pilih file bukti pembayaran (JPG/PNG) terlebih dahulu.",
            );
            return;
        }

        post(`/booking/${booking.id}/pembayaran/proof`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                if (previewUrl) {
                    URL.revokeObjectURL(previewUrl);
                    setPreviewUrl(null);
                }
                reset("bukti_transfer");
                if (fileInputRef.current) {
                    fileInputRef.current.value = "";
                }
            },
        });
    };

    const handleSelectCod = () => {
        setCodSubmitting(true);
        router.post(
            `/booking/${booking.id}/cod`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setCodSubmitting(false),
            },
        );
    };

    const handleConfirmCodReceipt = () => {
        setActionProcessing(true);
        router.post(
            `/booking/${booking.id}/cod/confirm`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setConfirmCodOpen(false),
                onFinish: () => setActionProcessing(false),
            },
        );
    };

    const handleConfirmComplete = () => {
        setActionProcessing(true);
        router.post(
            `/booking/${booking.id}/complete`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setConfirmCompleteOpen(false),
                onFinish: () => setActionProcessing(false),
            },
        );
    };

    const displayedFileError = clientFileError || errors.bukti_transfer;

    return (
        <>
            <Head title={`Invoice ${booking.kode_booking} | O'BIKE`} />

            <ProofLightboxModal
                open={lightboxOpen}
                onClose={() => setLightboxOpen(false)}
                payment={booking.pembayaran}
                bookingCode={booking.kode_booking}
                canVerify={canVerify}
            />

            <CancelBookingModal
                open={cancelModalOpen}
                onClose={() => setCancelModalOpen(false)}
                booking={booking}
            />

            <ConfirmModal
                open={confirmCodOpen}
                onClose={() => setConfirmCodOpen(false)}
                onConfirm={handleConfirmCodReceipt}
                processing={actionProcessing}
                variant="primary"
                icon="payments"
                eyebrow="Konfirmasi Pembayaran Tunai"
                title="Konfirmasi Terima Tunai (COD)?"
                confirmLabel="Ya, Uang Tunai Sudah Diterima"
                description={
                    <span>
                        Pastikan Anda telah memeriksa Nomor Pesanan{" "}
                        <strong className="text-on-surface font-mono">
                            {booking.kode_booking}
                        </strong>{" "}
                        dan menerima uang tunai sebesar{" "}
                        <strong className="text-primary tabular-nums">
                            {formatRupiah(booking.total_biaya)}
                        </strong>{" "}
                        dari{" "}
                        <strong className="text-on-surface">
                            {booking.penyewa?.name || "Penyewa"}
                        </strong>
                        . Setelah dikonfirmasi, pesanan berubah menjadi{" "}
                        <strong className="text-on-surface">
                            Dikonfirmasi / Lunas
                        </strong>{" "}
                        dan masuk ke pendapatan bersih Anda.
                    </span>
                }
            />

            <ConfirmModal
                open={confirmCompleteOpen}
                onClose={() => setConfirmCompleteOpen(false)}
                onConfirm={handleConfirmComplete}
                processing={actionProcessing}
                variant="warning"
                icon="task_alt"
                eyebrow="Penyelesaian Sewa"
                title="Konfirmasi Penyelesaian Sewa?"
                confirmLabel="Ya, Sepeda Sudah Kembali & Selesai"
                description={
                    <span>
                        Pastikan penyewa (
                        <strong className="text-on-surface">
                            {booking.penyewa?.name || "Penyewa"}
                        </strong>
                        ) telah selesai menggunakan dan mengembalikan unit{" "}
                        <strong className="text-on-surface">
                            {booking.sepeda?.nama_sepeda || "Sepeda"}
                        </strong>{" "}
                        (
                        <strong className="text-on-surface font-mono">
                            {booking.kode_booking}
                        </strong>
                        ) dalam kondisi baik. Setelah ditandai selesai, status
                        sepeda akan otomatis kembali menjadi{" "}
                        <strong className="text-primary">Tersedia</strong> untuk
                        disewa pelanggan lain.
                    </span>
                }
            />

            <div className="min-h-screen flex flex-col bg-surface text-on-surface font-body">
                <AppNavbar />

                <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 lg:py-12 space-y-6">
                    {flash?.success && (
                        <div
                            role="status"
                            className="px-4 py-3.5 rounded-xl bg-status-available-bg text-status-available-text border border-sage/30 text-body-md font-medium flex items-start gap-2.5"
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
                            className="px-4 py-3.5 rounded-xl bg-status-occupied-bg text-status-occupied-text border border-status-occupied-text/20 text-body-md font-medium flex items-start gap-2.5"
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

                    {/* Ringkasan Invoice & Pesanan */}
                    <section className="bg-surface-card border border-outline rounded-xl p-6 sm:p-8 space-y-6">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-outline">
                            <div className="space-y-1">
                                <p className="text-label-md font-medium text-on-surface-muted">
                                    Kode Booking / Invoice
                                </p>
                                <h1 className="font-display text-headline-md md:text-headline-lg font-semibold tracking-tight text-on-surface">
                                    {booking.kode_booking}
                                </h1>
                                <p className="text-body-sm text-on-surface-muted">
                                    Dibuat pada {booking.created_at_formatted}
                                </p>
                            </div>
                            <span
                                className={`inline-flex items-center px-3.5 py-1.5 rounded-full text-label-md font-semibold self-start ${getStatusBadgeClasses(
                                    booking.status,
                                )}`}
                            >
                                {booking.status === "Dikonfirmasi"
                                    ? "Dikonfirmasi (Lunas / Aktif)"
                                    : isCodPending
                                      ? "Menunggu Pembayaran COD"
                                      : booking.status}
                            </span>
                        </div>

                        {booking.status === "Menunggu Konfirmasi Pembatalan" && (
                            <div
                                role="status"
                                className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 space-y-1.5"
                            >
                                <p className="font-semibold flex items-center gap-2">
                                    <span className="material-symbols-outlined text-[18px] text-amber-700">
                                        hourglass_top
                                    </span>
                                    Pengajuan Pembatalan Sedang Ditinjau Mitra
                                </p>
                                {booking.alasan_pembatalan && (
                                    <p className="text-amber-900">
                                        Alasan Anda: &ldquo;{booking.alasan_pembatalan}&rdquo;
                                    </p>
                                )}
                                <p className="text-xs text-amber-800">
                                    Mitra rental akan meninjau pengajuan pembatalan serta memproses pengembalian dana (refund) apabila disetujui.
                                </p>
                            </div>
                        )}

                        {booking.status === "Dibatalkan" && (
                            <div
                                role="status"
                                className="rounded-xl border border-status-occupied-text/20 bg-status-occupied-bg p-4 text-sm text-status-occupied-text space-y-1.5"
                            >
                                <p className="font-semibold flex items-center gap-2">
                                    <span className="material-symbols-outlined text-[18px]">
                                        cancel
                                    </span>
                                    Pesanan Dibatalkan
                                </p>
                                {booking.alasan_pembatalan && (
                                    <p>
                                        Alasan: {booking.alasan_pembatalan}
                                    </p>
                                )}
                                {booking.catatan_respon_batal && (
                                    <p className="text-xs opacity-90">
                                        Catatan Mitra: {booking.catatan_respon_batal}
                                    </p>
                                )}
                            </div>
                        )}

                        {booking.status !== "Dibatalkan" &&
                            booking.status !== "Menunggu Konfirmasi Pembatalan" &&
                            booking.catatan_respon_batal && (
                                <div
                                    role="status"
                                    className="rounded-xl border border-outline bg-surface-container/70 p-4 text-sm text-on-surface space-y-1"
                                >
                                    <p className="font-semibold text-on-surface">
                                        Pengajuan Pembatalan Ditolak oleh Mitra
                                    </p>
                                    <p className="text-on-surface-muted">
                                        Catatan Mitra: {booking.catatan_respon_batal}
                                    </p>
                                </div>
                            )}

                        {booking.sepeda && (
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center pb-6 border-b border-outline">
                                <div className="sm:col-span-4 aspect-[4/3] rounded-lg overflow-hidden bg-surface-container border border-outline">
                                    <img
                                        src={
                                            booking.sepeda.foto_url ||
                                            "https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=800&q=80"
                                        }
                                        alt={booking.sepeda.nama_sepeda}
                                        width="800"
                                        height="600"
                                        className="w-full h-full object-cover"
                                    />
                                </div>
                                <div className="sm:col-span-8 space-y-2">
                                    <p className="text-xs font-semibold text-primary">
                                        {booking.sepeda.jenis} &middot; #
                                        {booking.sepeda.kode_unit}
                                    </p>
                                    <h2 className="font-display text-headline-md font-semibold text-on-surface">
                                        {booking.sepeda.nama_sepeda}
                                    </h2>
                                    <p className="text-body-sm text-on-surface-muted flex items-start gap-2">
                                        <span
                                            className="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5"
                                            aria-hidden="true"
                                        >
                                            location_on
                                        </span>
                                        <span className="leading-snug">
                                            {booking.sepeda.lokasi_parkir ||
                                                booking.sepeda.lokasi_rental}
                                        </span>
                                    </p>
                                    {booking.sepeda.mitra?.nama_rental && (
                                        <div className="flex items-center gap-2 pt-1">
                                            <RoundAvatar
                                                src={
                                                    booking.sepeda.mitra
                                                        .avatar_url
                                                }
                                                name={
                                                    booking.sepeda.mitra
                                                        .nama_rental
                                                }
                                                sizeClass="w-7 h-7 text-[11px]"
                                            />
                                            <p className="text-body-sm text-on-surface-muted">
                                                Mitra:{" "}
                                                <span className="font-medium text-on-surface">
                                                    {
                                                        booking.sepeda.mitra
                                                            .nama_rental
                                                    }
                                                </span>
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-6 border-b border-outline">
                            <div className="space-y-3">
                                <h3 className="font-title text-title-md text-on-surface">
                                    Jadwal Penyewaan
                                </h3>
                                <dl className="space-y-2 text-body-sm">
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-on-surface-muted">
                                            Waktu Mulai
                                        </dt>
                                        <dd className="font-medium text-on-surface tabular-nums">
                                            {booking.waktu_mulai_formatted}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-on-surface-muted">
                                            Waktu Selesai
                                        </dt>
                                        <dd className="font-medium text-on-surface tabular-nums">
                                            {booking.waktu_selesai_formatted}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-on-surface-muted">
                                            Durasi Sewa
                                        </dt>
                                        <dd className="font-medium text-on-surface tabular-nums">
                                            {booking.durasi_jam} Jam
                                        </dd>
                                    </div>
                                </dl>
                            </div>

                            <div className="space-y-3">
                                <h3 className="font-title text-title-md text-on-surface">
                                    Rincian Tagihan
                                </h3>
                                <dl className="space-y-2 text-body-sm">
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-on-surface-muted">
                                            Tarif Sewa (
                                            {formatRupiah(
                                                booking.tarif_per_jam,
                                            )}{" "}
                                            &times; {booking.durasi_jam} jam)
                                        </dt>
                                        <dd className="font-medium text-on-surface tabular-nums">
                                            {formatRupiah(booking.biaya_sewa)}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-on-surface-muted">
                                            Biaya Layanan Aplikasi (
                                            {Math.round(
                                                Number(
                                                    booking.service_fee_rate ??
                                                        0.15,
                                                ) * 100,
                                            )}
                                            %)
                                        </dt>
                                        <dd className="font-medium text-on-surface tabular-nums">
                                            {formatRupiah(booking.service_fee)}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-3 pt-2 border-t border-outline text-body-md">
                                        <dt className="font-semibold text-on-surface">
                                            Total Pembayaran
                                        </dt>
                                        <dd className="font-bold text-primary tabular-nums">
                                            {formatRupiah(booking.total_biaya)}
                                        </dd>
                                    </div>
                                </dl>
                            </div>
                        </div>

                        {booking.catatan && (
                            <div className="rounded-lg bg-surface border border-outline p-4 space-y-1">
                                <p className="text-label-md font-medium text-on-surface">
                                    Catatan Pengambilan
                                </p>
                                <p className="text-body-sm text-on-surface-muted">
                                    {booking.catatan}
                                </p>
                            </div>
                        )}
                    </section>

                    {/* Lokasi Pengambilan & Pengembalian Sepeda */}
                    {booking.sepeda && booking.status !== "Dibatalkan" && (
                        <section className="bg-surface-card border border-outline rounded-xl p-6 sm:p-8 space-y-4">
                            <div className="space-y-1">
                                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                                    Panduan Lokasi &amp; Navigasi
                                </p>
                                <h2 className="font-display text-headline-md font-semibold text-on-surface">
                                    Lokasi Pengambilan &amp; Pengembalian Sepeda
                                </h2>
                                <p className="text-body-sm text-on-surface-muted">
                                    Gunakan peta di bawah ini atau buka rute
                                    langsung di Google Maps menuju titik serah
                                    terima unit sepeda.
                                </p>
                            </div>

                            <LocationViewerMap
                                latitude={
                                    booking.sepeda.latitude ??
                                    booking.sepeda.mitra?.latitude ??
                                    null
                                }
                                longitude={
                                    booking.sepeda.longitude ??
                                    booking.sepeda.mitra?.longitude ??
                                    null
                                }
                                lokasiParkir={
                                    booking.sepeda.lokasi_parkir ||
                                    booking.sepeda.lokasi_rental
                                }
                                mitraName={
                                    booking.sepeda.mitra?.nama_rental ||
                                    booking.sepeda.mitra?.name ||
                                    "Mitra O'BIKE"
                                }
                                alamatLengkap={
                                    booking.sepeda.alamat_lengkap ||
                                    booking.sepeda.mitra?.alamat_mitra ||
                                    booking.sepeda.mitra?.alamat_lokasi ||
                                    ""
                                }
                                ctaLabel="Navigasi ke Lokasi (Google Maps)"
                            />
                        </section>
                    )}

                    {/* Status Pembayaran Terunggah / Gateway */}
                    {booking.pembayaran && (
                        <section className="bg-surface-card border border-outline rounded-xl p-6 sm:p-8 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h2 className="font-display text-headline-md font-semibold text-on-surface">
                                        Status Transaksi Pembayaran
                                    </h2>
                                    <p className="text-body-sm text-on-surface-muted mt-0.5">
                                        Metode:{" "}
                                        <strong className="text-on-surface">
                                            {
                                                booking.pembayaran
                                                    .metode_pembayaran
                                            }
                                        </strong>
                                        {booking.pembayaran
                                            .midtrans_order_id && (
                                            <span className="ml-2 font-mono text-xs bg-surface px-2 py-0.5 rounded border border-outline">
                                                {
                                                    booking.pembayaran
                                                        .midtrans_order_id
                                                }
                                            </span>
                                        )}
                                    </p>
                                </div>
                                <span
                                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                                        booking.pembayaran.status_verifikasi ===
                                        "Valid"
                                            ? "bg-status-available-bg text-status-available-text"
                                            : booking.pembayaran
                                                    .status_verifikasi ===
                                                "Ditolak"
                                              ? "bg-status-occupied-bg text-status-occupied-text"
                                              : "bg-status-pending-bg text-status-pending-text"
                                    }`}
                                >
                                    {booking.pembayaran.status_verifikasi ===
                                    "Valid"
                                        ? isMidtransAutoVerified
                                            ? "Terverifikasi Otomatis (Midtrans)"
                                            : isCodPayment
                                              ? "Lunas Tunai (COD)"
                                              : "Terverifikasi Lunas"
                                        : booking.pembayaran
                                                .status_verifikasi === "Ditolak"
                                          ? "Pembayaran Ditolak / Gagal"
                                          : isCodPending
                                            ? "COD • Belum Dibayar"
                                            : "Menunggu Konfirmasi"}
                                </span>
                            </div>

                            {isCodPending && (
                                <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="font-title text-title-md text-amber-950 flex items-center gap-2">
                                            <span className="material-symbols-outlined text-[20px] text-amber-700">
                                                storefront
                                            </span>
                                            Instruksi Pembayaran Tunai di Lokasi (COD)
                                        </p>
                                        <span className="px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-950 text-xs font-bold">
                                            COD &bull; Bayar di Lokasi
                                        </span>
                                    </div>
                                    <p className="text-xs text-amber-900 leading-relaxed">
                                        Tunjukkan Nomor Pesanan di bawah ini kepada Mitra saat mengambil sepeda dan lakukan pembayaran tunai sesuai nominal tagihan.
                                    </p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                        <div className="rounded-lg bg-white/85 border border-amber-200 px-3.5 py-2.5">
                                            <p className="text-[11px] font-medium text-amber-800">
                                                Nomor Pesanan
                                            </p>
                                            <p className="font-mono text-base font-bold text-on-surface mt-0.5">
                                                {booking.kode_booking}
                                            </p>
                                        </div>
                                        <div className="rounded-lg bg-white/85 border border-amber-200 px-3.5 py-2.5">
                                            <p className="text-[11px] font-medium text-amber-800">
                                                Total Tunai Disiapkan
                                            </p>
                                            <p className="font-price text-base font-bold text-primary mt-0.5 tabular-nums">
                                                {formatRupiah(booking.total_biaya)}
                                            </p>
                                        </div>
                                    </div>
                                    {canVerify && (
                                        <div className="pt-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setConfirmCodOpen(true)
                                                }
                                                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-sage-hover text-on-primary text-xs font-semibold cursor-pointer"
                                            >
                                                <span className="material-symbols-outlined text-[18px]">
                                                    payments
                                                </span>
                                                <span>
                                                    Konfirmasi Terima Tunai (COD)
                                                </span>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {canVerify && booking.status === "Dikonfirmasi" && (
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline bg-surface p-4">
                                    <p className="text-xs text-on-surface-muted">
                                        Jika penyewa sudah mengembalikan sepeda dalam kondisi baik, tandai pesanan ini selesai agar unit kembali tersedia.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setConfirmCompleteOpen(true)
                                        }
                                        className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-primary text-primary hover:bg-surface-container text-xs font-semibold cursor-pointer shrink-0"
                                    >
                                        <span className="material-symbols-outlined text-[17px]">
                                            task_alt
                                        </span>
                                        <span>Tandai Selesai</span>
                                    </button>
                                </div>
                            )}

                            {isRejected &&
                                booking.pembayaran.alasan_penolakan && (
                                    <div
                                        role="alert"
                                        className="rounded-xl bg-status-occupied-bg border border-status-occupied-text/25 p-4 text-body-sm text-status-occupied-text space-y-1"
                                    >
                                        <p className="font-semibold">
                                            Keterangan Penolakan / Gagal:
                                        </p>
                                        <p>
                                            {
                                                booking.pembayaran
                                                    .alasan_penolakan
                                            }
                                        </p>
                                    </div>
                                )}

                            {booking.pembayaran.bukti_url && (
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl bg-surface border border-outline p-4">
                                    <div className="flex items-center gap-3.5">
                                        <img
                                            src={booking.pembayaran.bukti_url}
                                            alt="Pratinjau bukti transfer"
                                            width="80"
                                            height="80"
                                            className="w-16 h-16 rounded-lg object-cover border border-outline bg-surface-container shrink-0"
                                        />
                                        <div className="text-body-sm">
                                            <p className="font-semibold text-on-surface">
                                                Bukti Transfer Manual Terunggah
                                            </p>
                                            <p className="text-xs text-on-surface-muted tabular-nums">
                                                Nominal:{" "}
                                                {formatRupiah(
                                                    booking.pembayaran.nominal,
                                                )}
                                            </p>
                                            {booking.pembayaran
                                                .verified_at_formatted && (
                                                <p className="text-xs text-status-available-text mt-0.5">
                                                    Diverifikasi pada{" "}
                                                    {
                                                        booking.pembayaran
                                                            .verified_at_formatted
                                                    }
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setLightboxOpen(true)}
                                        className="min-h-[42px] px-4 py-2 rounded-lg border border-outline bg-surface-card hover:bg-surface-container font-headline text-label-md text-on-surface cursor-pointer self-start sm:self-center"
                                    >
                                        {canVerify &&
                                        booking.pembayaran.status_verifikasi ===
                                            "Pending"
                                            ? "Periksa & Verifikasi"
                                            : "Lihat Bukti Penuh"}
                                    </button>
                                </div>
                            )}
                        </section>
                    )}

                    {/* Unified Two-Option Payment Section: Midtrans Online + COD */}
                    {canPay && (
                        <section className="bg-surface-card border border-outline rounded-xl p-6 sm:p-8 space-y-6">
                            <div className="space-y-1">
                                <h2 className="font-display text-headline-md font-semibold tracking-tight text-on-surface">
                                    Pilih Metode Pembayaran
                                </h2>
                                <p className="text-body-sm text-on-surface-muted">
                                    Selesaikan tagihan{" "}
                                    <strong className="text-on-surface tabular-nums">
                                        {formatRupiah(booking.total_biaya)}
                                    </strong>{" "}
                                    secara online via Midtrans atau pilih bayar
                                    tunai langsung di lokasi (COD).
                                </p>
                            </div>

                            {/* Two-Option Tab Switcher */}
                            <div
                                role="tablist"
                                aria-label="Pilihan metode pembayaran"
                                className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-xl bg-surface-container border border-outline"
                            >
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={paymentTab === "midtrans"}
                                    onClick={() => setPaymentTab("midtrans")}
                                    className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-headline text-label-md transition-colors cursor-pointer ${
                                        paymentTab === "midtrans"
                                            ? "bg-primary text-on-primary"
                                            : "text-on-surface-container-muted hover:text-on-surface"
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[18px]">
                                        credit_score
                                    </span>
                                    <span>Bayar Online (Midtrans)</span>
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={paymentTab === "cod"}
                                    onClick={() => setPaymentTab("cod")}
                                    className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-headline text-label-md transition-colors cursor-pointer ${
                                        paymentTab === "cod"
                                            ? "bg-primary text-on-primary"
                                            : "text-on-surface-container-muted hover:text-on-surface"
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[18px]">
                                        storefront
                                    </span>
                                    <span>COD / Bayar Tunai di Lokasi</span>
                                </button>
                            </div>

                            {/* Option A: Bayar Online (Midtrans) + Optional Proof Attachment */}
                            {paymentTab === "midtrans" && (
                                <div className="space-y-5">
                                    <div className="rounded-xl bg-surface border border-outline p-5 space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <p className="font-title text-title-md text-on-surface">
                                                Midtrans Payment Gateway
                                            </p>
                                            <span className="px-2.5 py-0.5 rounded-full bg-status-available-bg text-status-available-text text-xs font-semibold">
                                                Verifikasi Otomatis
                                            </span>
                                        </div>
                                        <p className="text-body-sm text-on-surface-muted">
                                            Mendukung Virtual Account (BCA, BNI,
                                            BRI, Mandiri), QRIS, GoPay, dan
                                            ShopeePay dengan konfirmasi status
                                            otomatis.
                                        </p>
                                        <div className="flex flex-wrap gap-2 pt-1 text-xs font-medium text-on-surface-container">
                                            {[
                                                "Virtual Account",
                                                "QRIS",
                                                "GoPay",
                                                "ShopeePay",
                                            ].map((ch) => (
                                                <span
                                                    key={ch}
                                                    className="px-2.5 py-1 rounded-md bg-surface-container border border-outline"
                                                >
                                                    {ch}
                                                </span>
                                            ))}
                                        </div>
                                    </div>

                                    {midtransNotice.message && (
                                        <div
                                            role="status"
                                            className={`px-4 py-3 rounded-xl text-body-sm font-medium border ${
                                                midtransNotice.type ===
                                                "success"
                                                    ? "bg-status-available-bg text-status-available-text border-sage/30"
                                                    : midtransNotice.type ===
                                                        "error"
                                                      ? "bg-status-occupied-bg text-status-occupied-text border-status-occupied-text/25"
                                                      : "bg-status-pending-bg text-status-pending-text border-status-pending-text/20"
                                            }`}
                                        >
                                            {midtransNotice.message}
                                        </div>
                                    )}

                                    <div className="flex flex-wrap items-center gap-3">
                                        <button
                                            type="button"
                                            disabled={
                                                midtransLoading || syncingStatus
                                            }
                                            onClick={handlePayWithMidtrans}
                                            className="min-h-[48px] px-6 py-3 rounded-lg bg-primary text-on-primary hover:bg-sage-hover disabled:opacity-50 disabled:cursor-not-allowed font-headline text-label-lg transition-colors cursor-pointer"
                                        >
                                            {midtransLoading
                                                ? "Menyiapkan Midtrans..."
                                                : "Bayar Sekarang via Midtrans"}
                                        </button>

                                        {hasMidtransOrder && (
                                            <button
                                                type="button"
                                                disabled={
                                                    syncingStatus ||
                                                    midtransLoading
                                                }
                                                onClick={syncMidtransStatus}
                                                className="min-h-[48px] px-5 py-3 rounded-lg border border-primary text-primary hover:bg-surface-container disabled:opacity-50 font-headline text-label-md transition-colors cursor-pointer"
                                            >
                                                {syncingStatus
                                                    ? "Memeriksa Status..."
                                                    : "Cek Status Pembayaran"}
                                            </button>
                                        )}

                                        <Link
                                            href="/booking"
                                            className="min-h-[48px] inline-flex items-center px-5 py-3 rounded-lg border border-outline bg-surface-card text-on-surface hover:bg-surface-container font-headline text-label-md transition-colors"
                                        >
                                            Daftar Pesanan Saya
                                        </Link>
                                    </div>

                                    {!snapReady && !midtrans?.client_key && (
                                        <p className="text-xs text-status-occupied-text">
                                            Catatan konfigurasi:
                                            MIDTRANS_CLIENT_KEY belum terisi di
                                            .env.
                                        </p>
                                    )}

                                    {/* Optional Payment Proof Attachment */}
                                    <form
                                        onSubmit={handleUploadSubmit}
                                        noValidate
                                        className="rounded-xl border border-outline bg-surface p-5 space-y-4"
                                    >
                                        <div className="space-y-1">
                                            <p className="text-sm font-semibold text-on-surface">
                                                Lampirkan Bukti Pembayaran (Opsional)
                                            </p>
                                            <p className="text-xs text-on-surface-muted leading-relaxed">
                                                Tidak wajib jika pembayaran sudah
                                                otomatis terverifikasi oleh
                                                Midtrans. Anda tetap dapat
                                                melampirkan tangkapan layar
                                                struk (JPG/PNG, maks. 2 MB) bila
                                                diperlukan.
                                            </p>
                                        </div>

                                        <div className="space-y-2.5">
                                            <input
                                                ref={fileInputRef}
                                                type="file"
                                                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                                                onChange={handleFileChange}
                                                className="block w-full text-xs text-on-surface-muted file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-outline file:bg-surface-container file:text-on-surface-container file:font-medium hover:file:bg-surface-divider cursor-pointer"
                                            />
                                            {displayedFileError && (
                                                <p
                                                    role="alert"
                                                    className="text-xs text-status-occupied-text font-medium"
                                                >
                                                    {displayedFileError}
                                                </p>
                                            )}
                                            {previewUrl && (
                                                <img
                                                    src={previewUrl}
                                                    alt="Pratinjau bukti sebelum diunggah"
                                                    className="max-h-48 w-auto rounded-lg object-contain border border-outline"
                                                />
                                            )}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-3">
                                            <button
                                                type="submit"
                                                disabled={
                                                    processing ||
                                                    !data.bukti_transfer
                                                }
                                                className="min-h-[42px] px-4 py-2 rounded-lg border border-primary/40 bg-primary/10 hover:bg-primary/15 text-primary disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold transition-colors cursor-pointer"
                                            >
                                                {processing
                                                    ? "Mengunggah..."
                                                    : "Unggah Lampiran Bukti"}
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            )}

                            {/* Option B: COD / Bayar Tunai di Lokasi */}
                            {paymentTab === "cod" && (
                                <div className="space-y-5">
                                    <div className="rounded-xl bg-surface border border-outline p-5 space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <p className="font-title text-title-md text-on-surface">
                                                Bayar Tunai Langsung di Lokasi (COD)
                                            </p>
                                            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold">
                                                Verifikasi oleh Mitra
                                            </span>
                                        </div>
                                        <p className="text-body-sm text-on-surface-muted leading-relaxed">
                                            Tunjukkan{" "}
                                            <strong className="text-on-surface font-mono">
                                                {booking.kode_booking}
                                            </strong>{" "}
                                            kepada Mitra di{" "}
                                            <strong className="text-on-surface">
                                                {booking.sepeda?.lokasi_parkir ||
                                                    booking.sepeda
                                                        ?.lokasi_rental ||
                                                    "titik pengambilan"}
                                            </strong>{" "}
                                            dan siapkan uang tunai sebesar{" "}
                                            <strong className="text-primary tabular-nums">
                                                {formatRupiah(
                                                    booking.total_biaya,
                                                )}
                                            </strong>
                                            . Status pesanan akan tetap{" "}
                                            <strong className="text-on-surface">
                                                Menunggu Pembayaran COD
                                            </strong>{" "}
                                            sampai Mitra mengonfirmasi penerimaan
                                            uang tunai.
                                        </p>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3">
                                        <button
                                            type="button"
                                            disabled={codSubmitting}
                                            onClick={handleSelectCod}
                                            className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-primary text-on-primary hover:bg-sage-hover disabled:opacity-50 font-headline text-label-lg transition-colors cursor-pointer"
                                        >
                                            <span className="material-symbols-outlined text-[20px]">
                                                storefront
                                            </span>
                                            <span>
                                                {codSubmitting
                                                    ? "Menyimpan Pilihan..."
                                                    : isCodPending
                                                      ? "Metode COD Sudah Aktif"
                                                      : "Konfirmasi Metode COD"}
                                            </span>
                                        </button>
                                        <Link
                                            href="/booking"
                                            className="min-h-[48px] inline-flex items-center px-5 py-3 rounded-lg border border-outline bg-surface-card text-on-surface hover:bg-surface-container font-headline text-label-md transition-colors"
                                        >
                                            Daftar Pesanan Saya
                                        </Link>
                                    </div>
                                </div>
                            )}
                        </section>
                    )}

                    {/* Optional Proof Upload even AFTER Midtrans Settlement */}
                    {!canPay &&
                        auth?.user?.role === "penyewa" &&
                        booking.status === "Dikonfirmasi" &&
                        !isCodPayment &&
                        !booking.pembayaran?.bukti_url && (
                            <section className="bg-surface-card border border-outline rounded-xl p-6 space-y-4">
                                <div className="space-y-1">
                                    <h2 className="font-headline text-title-md font-semibold text-on-surface">
                                        Lampirkan Bukti Pembayaran (Opsional)
                                    </h2>
                                    <p className="text-xs text-on-surface-muted">
                                        Pesanan Anda sudah terverifikasi lunas secara otomatis. Jika ingin menyimpan tangkapan layar struk pembayaran sebagai arsip, Anda dapat mengunggahnya di sini.
                                    </p>
                                </div>
                                <form
                                    onSubmit={handleUploadSubmit}
                                    noValidate
                                    className="flex flex-col sm:flex-row sm:items-center gap-3"
                                >
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                                        onChange={handleFileChange}
                                        className="block flex-1 text-xs text-on-surface-muted file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-outline file:bg-surface-container cursor-pointer"
                                    />
                                    <button
                                        type="submit"
                                        disabled={
                                            processing || !data.bukti_transfer
                                        }
                                        className="min-h-[42px] px-4 py-2 rounded-lg border border-primary/40 bg-primary/10 hover:bg-primary/15 text-primary disabled:opacity-50 text-xs font-semibold cursor-pointer shrink-0"
                                    >
                                        {processing
                                            ? "Mengunggah..."
                                            : "Simpan Lampiran"}
                                    </button>
                                </form>
                                {displayedFileError && (
                                    <p
                                        role="alert"
                                        className="text-xs text-status-occupied-text font-medium"
                                    >
                                        {displayedFileError}
                                    </p>
                                )}
                            </section>
                        )}

                    {auth?.user?.role === "penyewa" &&
                        ["Menunggu Pembayaran", "Menunggu Verifikasi", "Dikonfirmasi"].includes(
                            booking.status,
                        ) && (
                            <section className="bg-surface-card border border-outline rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="space-y-1">
                                    <h2 className="font-headline text-title-md font-semibold text-on-surface">
                                        {booking.status === "Menunggu Pembayaran"
                                            ? "Ingin membatalkan pesanan ini?"
                                            : "Perlu membatalkan pesanan yang sudah dibayar?"}
                                    </h2>
                                    <p className="text-body-sm text-on-surface-muted">
                                        {booking.status === "Menunggu Pembayaran"
                                            ? "Pesanan yang belum dibayar dapat dibatalkan seketika tanpa menunggu persetujuan mitra."
                                            : "Ajukan pembatalan beserta alasan agar Mitra Rental dapat menyetujui pembatalan dan refund."}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setCancelModalOpen(true)}
                                    className="min-h-[44px] px-4 py-2.5 rounded-lg border border-status-occupied-text/30 bg-status-occupied-bg hover:bg-red-100 text-status-occupied-text text-sm font-semibold transition-colors shrink-0 cursor-pointer"
                                >
                                    {booking.status === "Menunggu Pembayaran"
                                        ? "Batalkan Pesanan"
                                        : "Ajukan Pembatalan"}
                                </button>
                            </section>
                        )}

                    {!canPay && (
                        <div className="flex flex-wrap items-center gap-3">
                            <Link
                                href={
                                    auth?.user?.role === "admin"
                                        ? "/admin/dashboard"
                                        : auth?.user?.role === "mitra"
                                          ? "/mitra/dashboard"
                                          : "/penyewa/dashboard"
                                }
                                className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-sage-hover font-headline text-label-lg"
                            >
                                Kembali ke Dashboard
                            </Link>
                            <Link
                                href="/booking"
                                className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-lg border border-outline bg-surface-card text-on-surface hover:bg-surface-container font-headline text-label-lg"
                            >
                                Daftar Pesanan Saya
                            </Link>
                        </div>
                    )}
                </main>
            </div>
        </>
    );
}
