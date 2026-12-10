<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreBookingRequest;
use App\Models\Booking;
use App\Models\Pembayaran;
use App\Models\Sepeda;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class BookingController extends Controller
{
    public function index(Request $request): Response
    {
        $bookings = Booking::with([
            'sepeda:id,kode_unit,nama_sepeda,jenis,tarif_per_jam,min_durasi_jam,max_durasi_jam,lokasi_rental,foto_url,gambar_path,status',
        ])
            ->where('penyewa_id', $request->user()->id)
            ->latest()
            ->get()
            ->map(fn (Booking $booking) => $this->formatBooking($booking));

        return Inertia::render('Booking/Index', [
            'bookings' => $bookings,
        ]);
    }

    public function create(Request $request, ?Sepeda $sepeda = null): Response|RedirectResponse
    {
        if ($redirect = $this->guardBookingCreationRole($request)) {
            return $redirect;
        }

        if (! $sepeda && $request->filled('sepeda_id')) {
            $sepeda = Sepeda::find($request->integer('sepeda_id'));
        }

        $sepedas = Sepeda::with('mitra:id,name,nama_rental,alamat_lokasi,alamat_mitra,latitude,longitude,no_hp,avatar_path')
            ->orderByRaw("CASE WHEN status = 'tersedia' THEN 0 WHEN status = 'dibooking' THEN 1 ELSE 2 END")
            ->orderBy('nama_sepeda')
            ->get();

        if (! $sepeda) {
            $sepeda = $sepedas->firstWhere('status', 'tersedia') ?? $sepedas->first();
        } else {
            $sepeda->loadMissing('mitra:id,name,nama_rental,alamat_lokasi,alamat_mitra,latitude,longitude,no_hp,avatar_path');
        }

        $activeSchedules = Booking::query()
            ->activeSchedule()
            ->where('waktu_selesai', '>', now())
            ->orderBy('waktu_mulai')
            ->get(['id', 'sepeda_id', 'waktu_mulai', 'waktu_selesai', 'status'])
            ->groupBy('sepeda_id')
            ->map(fn ($items) => $items->map(fn (Booking $item) => [
                'id' => $item->id,
                'waktu_mulai' => $item->waktu_mulai?->toIso8601String(),
                'waktu_selesai' => $item->waktu_selesai?->toIso8601String(),
                'label' => $item->waktu_mulai && $item->waktu_selesai
                    ? $item->waktu_mulai->format('d M Y, H:i') . ' - ' . $item->waktu_selesai->format('H:i')
                    : '-',
                'status' => $item->status,
            ])->values());

        return Inertia::render('Booking/Create', [
            'selectedSepeda' => $sepeda,
            'sepedas' => $sepedas,
            'activeSchedules' => $activeSchedules,
            'serviceFeeRate' => Booking::SERVICE_FEE_RATE,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        if ($redirect = $this->guardBookingCreationRole($request)) {
            return $redirect;
        }

        $validated = app(StoreBookingRequest::class)->validated();
        $waktuMulai = Carbon::parse($validated['waktu_mulai']);
        $waktuSelesai = Carbon::parse($validated['waktu_selesai']);

        // Hitung ulang durasi dan biaya secara eksklusif di backend (Source of Truth)
        $durasiJam = max(1, (int) ceil($waktuMulai->diffInMinutes($waktuSelesai) / 60));

        $booking = DB::transaction(function () use ($request, $validated, $waktuMulai, $waktuSelesai, $durasiJam): Booking {
            /** @var Sepeda $sepeda */
            $sepeda = Sepeda::whereKey($validated['sepeda_id'])
                ->lockForUpdate()
                ->firstOrFail();

            // Self-rental prevention guard: pemilik unit tidak boleh menyewa unitnya sendiri
            if ($sepeda->mitra_id !== null && (int) $sepeda->mitra_id === (int) $request->user()->id) {
                throw ValidationException::withMessages([
                    'sepeda_id' => 'Anda tidak dapat menyewa unit sepeda milik Anda sendiri.',
                ]);
            }

            if ($sepeda->status !== 'tersedia') {
                $statusMessage = $sepeda->status === 'dibooking'
                    ? 'Unit sepeda ini sedang disewa oleh pengguna lain dan tidak dapat dipesan saat ini.'
                    : 'Unit sepeda ini sedang tidak tersedia untuk disewa.';

                throw ValidationException::withMessages([
                    'sepeda_id' => $statusMessage,
                ]);
            }

            $minDurasi = max(1, (int) ($sepeda->min_durasi_jam ?? 1));
            $maxDurasi = max($minDurasi, (int) ($sepeda->max_durasi_jam ?? 72));

            if ($durasiJam < $minDurasi) {
                throw ValidationException::withMessages([
                    'durasi_jam' => "Durasi sewa minimal untuk unit ini adalah {$minDurasi} jam.",
                ]);
            }

            if ($durasiJam > $maxDurasi) {
                throw ValidationException::withMessages([
                    'durasi_jam' => "Durasi sewa maksimal untuk unit ini adalah {$maxDurasi} jam.",
                ]);
            }

            // Anti-Doublebooking: existing.waktu_mulai < new.waktu_selesai AND existing.waktu_selesai > new.waktu_mulai
            $conflictingBooking = Booking::query()
                ->where('sepeda_id', $sepeda->id)
                ->activeSchedule()
                ->where('waktu_mulai', '<', $waktuSelesai)
                ->where('waktu_selesai', '>', $waktuMulai)
                ->orderBy('waktu_mulai')
                ->first();

            if ($conflictingBooking) {
                $rangeText = $conflictingBooking->waktu_mulai && $conflictingBooking->waktu_selesai
                    ? $conflictingBooking->waktu_mulai->format('d M Y H:i') . ' - ' . $conflictingBooking->waktu_selesai->format('d M Y H:i')
                    : 'jadwal aktif lainnya';

                throw ValidationException::withMessages([
                    'waktu_mulai' => "Jadwal yang Anda pilih bentrok dengan pesanan aktif pada unit ini ({$rangeText}). Silakan pilih waktu atau unit lain.",
                ]);
            }

            $pricing = Booking::calculatePricing((int) $sepeda->tarif_per_jam, $durasiJam);

            $booking = Booking::create([
                'kode_booking' => $this->generateKodeBooking(),
                'penyewa_id' => $request->user()->id,
                'sepeda_id' => $sepeda->id,
                'tanggal_sewa' => $waktuMulai->toDateString(),
                'jam_mulai' => $waktuMulai->format('H:i:s'),
                'jam_selesai' => $waktuSelesai->format('H:i:s'),
                'waktu_mulai' => $waktuMulai,
                'waktu_selesai' => $waktuSelesai,
                'durasi_jam' => $durasiJam,
                'biaya_sewa' => $pricing['biaya_sewa'],
                'service_fee' => $pricing['service_fee'],
                'total_biaya' => $pricing['total_biaya'],
                'total_bayar' => $pricing['total_biaya'],
                'status' => Booking::STATUS_MENUNGGU_PEMBAYARAN,
                'catatan' => $validated['catatan'] ?? null,
            ]);

            if ($sepeda->status === 'tersedia') {
                $sepeda->update(['status' => 'dibooking']);
            }

            return $booking;
        });

        return redirect()
            ->route('booking.show', $booking)
            ->with('success', 'Pesanan berhasil dibuat! Silakan lanjutkan ke tahap pembayaran.');
    }

    public function show(Request $request, Booking $booking): Response
    {
        $booking->load([
            'sepeda.mitra:id,name,nama_rental,alamat_lokasi,no_hp,avatar_path',
            'penyewa:id,name,email,no_hp,avatar_path',
            'pembayaran.verifier:id,name',
        ]);

        $user = $request->user();
        $isOwner = $booking->penyewa_id === $user->id;
        $isAdmin = $user->role === 'admin';
        $isBikeMitra = $user->role === 'mitra' && $booking->sepeda?->mitra_id === $user->id;

        if (! $isOwner && ! $isAdmin && ! $isBikeMitra) {
            abort(403, 'Anda tidak memiliki izin untuk melihat detail pesanan ini.');
        }

        return Inertia::render('Booking/Show', [
            'booking' => $this->formatBooking($booking),
        ]);
    }

    public function complete(Request $request, Booking $booking): RedirectResponse
    {
        $booking->load('sepeda');
        $user = $request->user();

        $isAdmin = $user->role === 'admin';
        $isBikeMitra = $user->role === 'mitra' && $booking->sepeda?->mitra_id === $user->id;

        if (! $isAdmin && ! $isBikeMitra) {
            abort(403, 'Anda tidak memiliki izin untuk menyelesaikan pesanan ini.');
        }

        DB::transaction(function () use ($booking): void {
            /** @var Booking $lockedBooking */
            $lockedBooking = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();

            $lockedBooking->update([
                'status' => Booking::STATUS_SELESAI,
            ]);

            if ($lockedBooking->sepeda_id) {
                $sepeda = Sepeda::whereKey($lockedBooking->sepeda_id)->lockForUpdate()->first();
                if ($sepeda && $sepeda->status === 'dibooking') {
                    $hasOtherActive = Booking::where('sepeda_id', $sepeda->id)
                        ->where('id', '!=', $lockedBooking->id)
                        ->activeSchedule()
                        ->exists();

                    if (! $hasOtherActive) {
                        $sepeda->update(['status' => 'tersedia']);
                    }
                }
            }
        });

        return back()->with('success', 'Penyewaan telah ditandai Selesai dan status unit sepeda diperbarui.');
    }

    /**
     * Pembatalan pesanan oleh penyewa (Dual-Path):
     * - Jalur 1 (Menunggu Pembayaran): pembatalan instan -> Dibatalkan + bebaskan unit.
     * - Jalur 2 (Menunggu Verifikasi / Dikonfirmasi): pengajuan pembatalan -> Menunggu Konfirmasi Pembatalan.
     */
    public function cancel(Request $request, Booking $booking): RedirectResponse
    {
        $user = $request->user();

        if ($booking->penyewa_id !== $user->id) {
            abort(403, 'Anda tidak memiliki izin untuk membatalkan pesanan ini.');
        }

        if ($booking->status === Booking::STATUS_MENUNGGU_PEMBAYARAN) {
            $validated = $request->validate([
                'alasan_pembatalan' => ['nullable', 'string', 'max:500'],
            ]);

            DB::transaction(function () use ($booking, $validated): void {
                /** @var Booking $locked */
                $locked = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();

                $locked->update([
                    'status' => Booking::STATUS_DIBATALKAN,
                    'alasan_pembatalan' => $validated['alasan_pembatalan'] ?? 'Dibatalkan oleh penyewa sebelum pembayaran.',
                    'dibatalkan_oleh' => 'pelanggan',
                    'waktu_pengajuan_batal' => now(),
                ]);

                $this->releaseBikeIfNoOtherActiveBooking($locked);
            });

            return back()->with('success', 'Pesanan berhasil dibatalkan dan unit sepeda telah tersedia kembali.');
        }

        if (in_array($booking->status, [Booking::STATUS_MENUNGGU_VERIFIKASI, Booking::STATUS_DIKONFIRMASI], true)) {
            $validated = $request->validate([
                'alasan_pembatalan' => ['required', 'string', 'max:500'],
            ], [
                'alasan_pembatalan.required' => 'Alasan pembatalan wajib diisi karena pembayaran telah dikirim/diproses.',
                'alasan_pembatalan.max' => 'Alasan pembatalan maksimal 500 karakter.',
            ]);

            DB::transaction(function () use ($booking, $validated): void {
                /** @var Booking $locked */
                $locked = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();

                $locked->update([
                    'status_sebelum_batal' => $locked->status,
                    'status' => Booking::STATUS_MENUNGGU_KONFIRMASI_PEMBATALAN,
                    'alasan_pembatalan' => $validated['alasan_pembatalan'],
                    'dibatalkan_oleh' => 'pelanggan',
                    'waktu_pengajuan_batal' => now(),
                    'catatan_respon_batal' => null,
                ]);
            });

            return back()->with('success', 'Pengajuan pembatalan berhasil dikirim. Menunggu konfirmasi dari Mitra pemilik sepeda.');
        }

        return back()->with('error', 'Pesanan dengan status saat ini tidak dapat dibatalkan.');
    }

    /**
     * Persetujuan atau penolakan pengajuan pembatalan oleh Mitra pemilik unit (atau Admin).
     */
    public function respondCancellation(Request $request, Booking $booking): RedirectResponse
    {
        $booking->load(['sepeda', 'pembayaran']);
        $user = $request->user();

        $isAdmin = $user->role === 'admin';
        $isBikeMitra = $user->role === 'mitra' && $booking->sepeda?->mitra_id === $user->id;

        if (! $isAdmin && ! $isBikeMitra) {
            abort(403, 'Anda tidak memiliki izin untuk merespons pengajuan pembatalan ini.');
        }

        if ($booking->status !== Booking::STATUS_MENUNGGU_KONFIRMASI_PEMBATALAN) {
            return back()->with('error', 'Pesanan ini tidak sedang menunggu konfirmasi pembatalan.');
        }

        $validated = $request->validate([
            'action' => ['required', 'in:approve,reject'],
            'catatan_respon_batal' => ['required_if:action,reject', 'nullable', 'string', 'max:500'],
        ], [
            'action.required' => 'Tindakan wajib dipilih.',
            'action.in' => 'Tindakan tidak valid.',
            'catatan_respon_batal.required_if' => 'Alasan penolakan pembatalan wajib diisi.',
        ]);

        DB::transaction(function () use ($booking, $user, $validated): void {
            /** @var Booking $locked */
            $locked = Booking::with('pembayaran')->whereKey($booking->id)->lockForUpdate()->firstOrFail();

            if ($validated['action'] === 'approve') {
                $locked->update([
                    'status' => Booking::STATUS_DIBATALKAN,
                    'catatan_respon_batal' => ($validated['catatan_respon_batal'] ?? null) ?: 'Pembatalan disetujui & dana diproses refund.',
                    'status_sebelum_batal' => null,
                ]);

                if ($locked->pembayaran) {
                    $locked->pembayaran->update([
                        'status_verifikasi' => Pembayaran::STATUS_DITOLAK,
                        'transaction_status' => 'refunded',
                        'alasan_penolakan' => 'Pesanan dibatalkan & direfund oleh ' . ($user->role === 'admin' ? 'Admin' : 'Mitra') . '.',
                    ]);
                }

                $this->releaseBikeIfNoOtherActiveBooking($locked);
            } else {
                $previousStatus = in_array($locked->status_sebelum_batal, [
                    Booking::STATUS_MENUNGGU_VERIFIKASI,
                    Booking::STATUS_DIKONFIRMASI,
                ], true) ? $locked->status_sebelum_batal : Booking::STATUS_DIKONFIRMASI;

                $locked->update([
                    'status' => $previousStatus,
                    'catatan_respon_batal' => $validated['catatan_respon_batal'],
                    'status_sebelum_batal' => null,
                ]);
            }
        });

        $msg = $validated['action'] === 'approve'
            ? 'Pembatalan disetujui, status refund dicatat, dan unit sepeda kembali tersedia.'
            : 'Pengajuan pembatalan ditolak. Pesanan dikembalikan ke status aktif sebelumnya.';

        return back()->with('success', $msg);
    }

    private function guardBookingCreationRole(Request $request): ?RedirectResponse
    {
        $role = $request->user()?->role;

        if ($role === 'mitra') {
            return redirect()
                ->route('mitra.dashboard')
                ->with('error', 'Akun Mitra tidak dapat melakukan penyewaan sepeda. Gunakan akun Pelanggan untuk menyewa.');
        }

        if ($role === 'admin') {
            return redirect()
                ->route('admin.dashboard')
                ->with('error', 'Akun Admin hanya memiliki akses monitoring dan tidak dapat melakukan pemesanan.');
        }

        return null;
    }

    private function releaseBikeIfNoOtherActiveBooking(Booking $booking): void
    {
        if (! $booking->sepeda_id) {
            return;
        }

        $sepeda = Sepeda::whereKey($booking->sepeda_id)->lockForUpdate()->first();
        if (! $sepeda || $sepeda->status !== 'dibooking') {
            return;
        }

        $hasOtherActive = Booking::where('sepeda_id', $sepeda->id)
            ->where('id', '!=', $booking->id)
            ->activeSchedule()
            ->exists();

        if (! $hasOtherActive) {
            $sepeda->update(['status' => 'tersedia']);
        }
    }

    private function generateKodeBooking(): string
    {
        do {
            $kode = 'OBK-' . now()->format('Ymd') . '-' . strtoupper(Str::random(5));
        } while (Booking::where('kode_booking', $kode)->exists());

        return $kode;
    }

    /**
     * @return array<string, mixed>
     */
    private function formatBooking(Booking $booking): array
    {
        return [
            'id' => $booking->id,
            'kode_booking' => $booking->kode_booking,
            'status' => $booking->status,
            'tanggal_sewa' => $booking->tanggal_sewa?->format('Y-m-d'),
            'jam_mulai' => $booking->jam_mulai,
            'jam_selesai' => $booking->jam_selesai,
            'waktu_mulai' => $booking->waktu_mulai?->toIso8601String(),
            'waktu_selesai' => $booking->waktu_selesai?->toIso8601String(),
            'waktu_mulai_formatted' => $booking->waktu_mulai?->format('d M Y, H:i'),
            'waktu_selesai_formatted' => $booking->waktu_selesai?->format('d M Y, H:i'),
            'durasi_jam' => $booking->durasi_jam,
            'tarif_per_jam' => (int) ($booking->sepeda?->tarif_per_jam ?? 0),
            'biaya_sewa' => (int) $booking->biaya_sewa,
            'service_fee' => (int) $booking->service_fee,
            'service_fee_rate' => Booking::SERVICE_FEE_RATE,
            'total_biaya' => (int) ($booking->total_biaya ?: $booking->total_bayar),
            'total_bayar' => (int) $booking->total_bayar,
            'catatan' => $booking->catatan,
            'alasan_pembatalan' => $booking->alasan_pembatalan,
            'dibatalkan_oleh' => $booking->dibatalkan_oleh,
            'waktu_pengajuan_batal_formatted' => $booking->waktu_pengajuan_batal?->format('d M Y, H:i'),
            'catatan_respon_batal' => $booking->catatan_respon_batal,
            'created_at_formatted' => $booking->created_at?->format('d M Y, H:i'),
            'sepeda' => $booking->sepeda ? [
                'id' => $booking->sepeda->id,
                'kode_unit' => $booking->sepeda->kode_unit,
                'nama_sepeda' => $booking->sepeda->nama_sepeda,
                'jenis' => $booking->sepeda->jenis,
                'tarif_per_jam' => (int) $booking->sepeda->tarif_per_jam,
                'min_durasi_jam' => (int) ($booking->sepeda->min_durasi_jam ?? 1),
                'max_durasi_jam' => (int) ($booking->sepeda->max_durasi_jam ?? 72),
                'lokasi_rental' => $booking->sepeda->lokasi_rental,
                'lokasi_parkir' => $booking->sepeda->lokasi_parkir,
                'alamat_lengkap' => $booking->sepeda->alamat_lengkap,
                'latitude' => $booking->sepeda->latitude,
                'longitude' => $booking->sepeda->longitude,
                'google_maps_url' => $booking->sepeda->google_maps_url,
                'foto_url' => $booking->sepeda->display_foto_url,
                'status' => $booking->sepeda->status,
                'mitra' => $booking->sepeda->relationLoaded('mitra') && $booking->sepeda->mitra ? [
                    'name' => $booking->sepeda->mitra->name,
                    'nama_rental' => $booking->sepeda->mitra->nama_rental,
                    'alamat_lokasi' => $booking->sepeda->mitra->alamat_lokasi,
                    'alamat_mitra' => $booking->sepeda->mitra->alamat_mitra,
                    'latitude' => $booking->sepeda->mitra->latitude,
                    'longitude' => $booking->sepeda->mitra->longitude,
                    'no_hp' => $booking->sepeda->mitra->no_hp,
                    'avatar_url' => $booking->sepeda->mitra->avatar_url,
                ] : null,
            ] : null,
            'penyewa' => $booking->relationLoaded('penyewa') && $booking->penyewa ? [
                'name' => $booking->penyewa->name,
                'email' => $booking->penyewa->email,
                'no_hp' => $booking->penyewa->no_hp,
                'avatar_url' => $booking->penyewa->avatar_url,
            ] : null,
            'pembayaran' => $booking->relationLoaded('pembayaran') && $booking->pembayaran ? [
                'id' => $booking->pembayaran->id,
                'midtrans_order_id' => $booking->pembayaran->midtrans_order_id,
                'metode_pembayaran' => $booking->pembayaran->metode_pembayaran,
                'payment_type' => $booking->pembayaran->payment_type,
                'bukti_url' => $booking->pembayaran->bukti_url,
                'nominal' => (int) $booking->pembayaran->nominal,
                'status_verifikasi' => $booking->pembayaran->status_verifikasi,
                'transaction_status' => $booking->pembayaran->transaction_status,
                'catatan_pelanggan' => $booking->pembayaran->catatan_pelanggan,
                'alasan_penolakan' => $booking->pembayaran->alasan_penolakan,
                'waktu_upload_formatted' => $booking->pembayaran->waktu_upload?->format('d M Y, H:i'),
                'verified_at_formatted' => $booking->pembayaran->verified_at?->format('d M Y, H:i'),
                'verifier_name' => $booking->pembayaran->relationLoaded('verifier')
                    ? $booking->pembayaran->verifier?->name
                    : null,
            ] : null,
        ];
    }
}
