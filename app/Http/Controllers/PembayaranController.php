<?php

namespace App\Http\Controllers;

use App\Http\Requests\StorePembayaranRequest;
use App\Models\Booking;
use App\Models\Pembayaran;
use App\Services\SupabaseStorageService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PembayaranController extends Controller
{
    public function __construct(
        private readonly SupabaseStorageService $supabaseStorage
    ) {}
    public function store(StorePembayaranRequest $request, Booking $booking): RedirectResponse
    {
        $user = $request->user();

        if ($booking->penyewa_id !== $user->id) {
            abort(403, 'Anda tidak memiliki izin untuk mengunggah bukti pembayaran pesanan ini.');
        }

        $validated = $request->validated();

        $existingProof = DB::transaction(function () use ($request, $booking, $user, $validated): ?string {
            /** @var Booking $lockedBooking */
            $lockedBooking = Booking::with('pembayaran')
                ->whereKey($booking->id)
                ->lockForUpdate()
                ->firstOrFail();

            $canUpload = $lockedBooking->status === Booking::STATUS_MENUNGGU_PEMBAYARAN
                || $lockedBooking->pembayaran?->status_verifikasi === Pembayaran::STATUS_DITOLAK;

            if (! $canUpload) {
                throw ValidationException::withMessages([
                    'bukti_transfer' => 'Pesanan ini tidak berada dalam status yang mengizinkan unggah bukti pembayaran.',
                ]);
            }

            $oldProof = $lockedBooking->pembayaran?->bukti_transfer;
            $uploaded = $this->supabaseStorage->upload($request->file('bukti_transfer'), 'bukti-pembayaran');

            Pembayaran::updateOrCreate(
                ['booking_id' => $lockedBooking->id],
                [
                    'user_id' => $user->id,
                    'metode_pembayaran' => $validated['metode_pembayaran'],
                    'payment_type' => 'manual_transfer',
                    'bukti_transfer' => $uploaded['url'],
                    'catatan_pelanggan' => $validated['catatan_pelanggan'] ?? null,
                    'nominal' => (int) ($lockedBooking->total_biaya ?: $lockedBooking->total_bayar),
                    'status_verifikasi' => Pembayaran::STATUS_PENDING,
                    'alasan_penolakan' => null,
                    'verified_by' => null,
                    'verified_at' => null,
                    'waktu_upload' => now(),
                ]
            );

            $lockedBooking->update([
                'status' => Booking::STATUS_MENUNGGU_VERIFIKASI,
            ]);

            return $oldProof;
        });

        if ($existingProof) {
            $this->supabaseStorage->delete($existingProof);
        }

        return redirect()
            ->route('booking.show', $booking)
            ->with('success', 'Bukti pembayaran berhasil diunggah! Status pesanan otomatis berubah menjadi Menunggu Verifikasi.');
    }

    public function verify(Request $request, Pembayaran $pembayaran): RedirectResponse
    {
        $pembayaran->load(['booking.sepeda']);
        $user = $request->user();

        $isAdmin = $user->role === 'admin';
        $isBikeMitra = $user->role === 'mitra'
            && $pembayaran->booking?->sepeda?->mitra_id === $user->id;

        if (! $isAdmin && ! $isBikeMitra) {
            abort(403, 'Anda tidak memiliki izin untuk memverifikasi pembayaran ini.');
        }

        $validated = $request->validate([
            'action' => ['required', 'in:approve,reject'],
            'alasan_penolakan' => ['required_if:action,reject', 'nullable', 'string', 'max:500'],
        ], [
            'action.required' => 'Tindakan verifikasi wajib dipilih.',
            'action.in' => 'Tindakan verifikasi tidak valid.',
            'alasan_penolakan.required_if' => 'Alasan penolakan wajib diisi saat menolak bukti pembayaran.',
            'alasan_penolakan.max' => 'Alasan penolakan maksimal 500 karakter.',
        ]);

        DB::transaction(function () use ($pembayaran, $user, $validated): void {
            /** @var Pembayaran $lockedPayment */
            $lockedPayment = Pembayaran::with('booking')
                ->whereKey($pembayaran->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($validated['action'] === 'approve') {
                $lockedPayment->update([
                    'status_verifikasi' => Pembayaran::STATUS_VALID,
                    'alasan_penolakan' => null,
                    'verified_by' => $user->id,
                    'verified_at' => now(),
                ]);

                $lockedPayment->booking?->update([
                    'status' => Booking::STATUS_DIKONFIRMASI,
                ]);
            } else {
                $lockedPayment->update([
                    'status_verifikasi' => Pembayaran::STATUS_DITOLAK,
                    'alasan_penolakan' => $validated['alasan_penolakan'],
                    'verified_by' => $user->id,
                    'verified_at' => now(),
                ]);

                $lockedPayment->booking?->update([
                    'status' => Booking::STATUS_MENUNGGU_PEMBAYARAN,
                ]);
            }
        });

        $message = $validated['action'] === 'approve'
            ? 'Pembayaran berhasil diverifikasi lunas. Pesanan kini berstatus Dikonfirmasi / Aktif.'
            : 'Bukti pembayaran ditolak. Penyewa dapat melihat alasan penolakan dan mengunggah ulang bukti yang valid.';

        return back()->with('success', $message);
    }

    /**
     * Penyewa memilih metode COD / Bayar Tunai di Lokasi (status tetap Menunggu Pembayaran).
     */
    public function selectCod(Request $request, Booking $booking): RedirectResponse
    {
        $user = $request->user();

        if ($booking->penyewa_id !== $user->id) {
            abort(403, 'Anda tidak memiliki izin untuk mengubah metode pembayaran pesanan ini.');
        }

        DB::transaction(function () use ($booking, $user): void {
            /** @var Booking $lockedBooking */
            $lockedBooking = Booking::with('pembayaran')
                ->whereKey($booking->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (in_array($lockedBooking->status, [
                Booking::STATUS_DIKONFIRMASI,
                Booking::STATUS_SELESAI,
                Booking::STATUS_DIBATALKAN,
            ], true)) {
                throw ValidationException::withMessages([
                    'metode_pembayaran' => 'Metode COD tidak dapat dipilih untuk status pesanan saat ini.',
                ]);
            }

            Pembayaran::updateOrCreate(
                ['booking_id' => $lockedBooking->id],
                [
                    'user_id' => $user->id,
                    'metode_pembayaran' => 'cod',
                    'payment_type' => 'cod',
                    'nominal' => (int) ($lockedBooking->total_biaya ?: $lockedBooking->total_bayar),
                    'status_verifikasi' => Pembayaran::STATUS_PENDING,
                    'transaction_status' => 'pending_cod',
                    'alasan_penolakan' => null,
                    'verified_by' => null,
                    'verified_at' => null,
                ]
            );

            $lockedBooking->update([
                'status' => Booking::STATUS_MENUNGGU_PEMBAYARAN,
            ]);
        });

        return redirect()
            ->route('booking.show', $booking)
            ->with('success', 'Metode COD / Bayar Tunai di Lokasi dipilih. Tunjukkan kode pesanan Anda dan bayar tunai langsung ke Mitra saat pengambilan unit.');
    }

    /**
     * Mitra (atau Admin) mengonfirmasi penerimaan uang tunai COD di lokasi.
     */
    public function confirmCod(Request $request, Booking $booking): RedirectResponse
    {
        $booking->load(['sepeda', 'pembayaran']);
        $user = $request->user();

        $isAdmin = $user->role === 'admin';
        $isBikeMitra = $user->role === 'mitra' && $booking->sepeda?->mitra_id === $user->id;

        if (! $isAdmin && ! $isBikeMitra) {
            abort(403, 'Anda tidak memiliki izin untuk mengonfirmasi pembayaran COD pesanan ini.');
        }

        $isCod = $booking->pembayaran
            && ($booking->pembayaran->payment_type === 'cod' || strtolower((string) $booking->pembayaran->metode_pembayaran) === 'cod');

        if (! $isCod) {
            return back()->with('error', 'Pesanan ini tidak menggunakan metode pembayaran COD.');
        }

        if ($booking->status === Booking::STATUS_DIBATALKAN || $booking->status === Booking::STATUS_SELESAI) {
            return back()->with('error', 'Status pesanan ini tidak dapat dikonfirmasi lagi.');
        }

        DB::transaction(function () use ($booking, $user): void {
            /** @var Booking $lockedBooking */
            $lockedBooking = Booking::with('pembayaran')
                ->whereKey($booking->id)
                ->lockForUpdate()
                ->firstOrFail();

            $lockedBooking->pembayaran?->update([
                'status_verifikasi' => Pembayaran::STATUS_VALID,
                'transaction_status' => 'settlement',
                'alasan_penolakan' => null,
                'verified_by' => $user->id,
                'verified_at' => now(),
            ]);

            $lockedBooking->update([
                'status' => Booking::STATUS_DIKONFIRMASI,
            ]);
        });

        return back()->with('success', 'Pembayaran tunai COD berhasil dikonfirmasi lunas. Pesanan kini aktif dan masuk ke pendapatan bersih Anda.');
    }

    /**
     * Lampiran bukti pembayaran opsional (JPG/PNG maks 2MB) tanpa mengganggu status lunas Midtrans.
     */
    public function attachProof(Request $request, Booking $booking): RedirectResponse
    {
        $user = $request->user();

        if ($booking->penyewa_id !== $user->id) {
            abort(403, 'Anda tidak memiliki izin untuk melampirkan bukti pembayaran pesanan ini.');
        }

        $validated = $request->validate([
            'bukti_transfer' => ['required', 'file', 'mimes:jpg,jpeg,png', 'max:2048'],
            'catatan_pelanggan' => ['nullable', 'string', 'max:500'],
        ], [
            'bukti_transfer.required' => 'Silakan pilih file bukti pembayaran terlebih dahulu.',
            'bukti_transfer.mimes' => 'Format file tidak didukung. Hanya gambar JPG, JPEG, atau PNG yang diperbolehkan.',
            'bukti_transfer.max' => 'Ukuran file bukti pembayaran maksimal 2 MB.',
        ]);

        $existingProof = DB::transaction(function () use ($request, $booking, $user, $validated): ?string {
            /** @var Booking $lockedBooking */
            $lockedBooking = Booking::with('pembayaran')
                ->whereKey($booking->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedBooking->status === Booking::STATUS_DIBATALKAN) {
                throw ValidationException::withMessages([
                    'bukti_transfer' => 'Pesanan yang sudah dibatalkan tidak dapat dilampiri bukti pembayaran.',
                ]);
            }

            $oldProof = $lockedBooking->pembayaran?->bukti_transfer;
            $uploaded = $this->supabaseStorage->upload($request->file('bukti_transfer'), 'bukti-pembayaran');

            $isAlreadyVerified = $lockedBooking->status === Booking::STATUS_DIKONFIRMASI
                || $lockedBooking->status === Booking::STATUS_SELESAI
                || $lockedBooking->pembayaran?->status_verifikasi === Pembayaran::STATUS_VALID;

            Pembayaran::updateOrCreate(
                ['booking_id' => $lockedBooking->id],
                [
                    'user_id' => $user->id,
                    'metode_pembayaran' => $lockedBooking->pembayaran?->metode_pembayaran ?: 'Midtrans',
                    'payment_type' => $lockedBooking->pembayaran?->payment_type ?: 'midtrans_proof',
                    'bukti_transfer' => $uploaded['url'],
                    'catatan_pelanggan' => $validated['catatan_pelanggan'] ?? $lockedBooking->pembayaran?->catatan_pelanggan,
                    'nominal' => (int) ($lockedBooking->total_biaya ?: $lockedBooking->total_bayar),
                    'status_verifikasi' => $isAlreadyVerified
                        ? Pembayaran::STATUS_VALID
                        : Pembayaran::STATUS_PENDING,
                    'waktu_upload' => now(),
                ]
            );

            if (! $isAlreadyVerified && $lockedBooking->status === Booking::STATUS_MENUNGGU_PEMBAYARAN) {
                $lockedBooking->update([
                    'status' => Booking::STATUS_MENUNGGU_VERIFIKASI,
                ]);
            }

            return $oldProof;
        });

        if ($existingProof) {
            $this->supabaseStorage->delete($existingProof);
        }

        return redirect()
            ->route('booking.show', $booking)
            ->with('success', 'Bukti pembayaran berhasil dilampirkan.');
    }
}
