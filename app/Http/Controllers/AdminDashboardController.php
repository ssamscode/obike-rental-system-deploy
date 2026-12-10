<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use App\Models\Pembayaran;
use App\Models\Sepeda;
use App\Models\User;
use App\Services\SupabaseStorageService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class AdminDashboardController extends Controller
{
    public function __construct(
        private readonly SupabaseStorageService $supabaseStorage
    ) {}
    public function index(): Response
    {
        $allBookings = Booking::with([
            'sepeda:id,mitra_id,kode_unit,nama_sepeda,jenis',
            'sepeda.mitra:id,name,nama_rental',
            'penyewa:id,name,email,no_hp',
            'pembayaran:id,booking_id,status_verifikasi,metode_pembayaran,payment_type,transaction_status,midtrans_order_id,bukti_transfer,nominal,catatan_pelanggan,alasan_penolakan,waktu_upload',
        ])
            ->latest()
            ->get();

        $settledBookings = $allBookings->whereIn('status', [
            Booking::STATUS_DIKONFIRMASI,
            Booking::STATUS_SELESAI,
        ]);

        $totalGmv = (int) $settledBookings->sum(fn (Booking $b) => $b->total_biaya ?: $b->total_bayar);
        $platformRevenue = (int) $settledBookings->sum('service_fee');
        $mitraNetPayout = (int) $settledBookings->sum('biaya_sewa');

        $pendingVerifications = Pembayaran::with([
            'booking.sepeda:id,kode_unit,nama_sepeda',
            'booking.penyewa:id,name,email,no_hp',
        ])
            ->where('status_verifikasi', Pembayaran::STATUS_PENDING)
            ->whereNotNull('bukti_transfer')
            ->latest('waktu_upload')
            ->get()
            ->map(fn (Pembayaran $payment) => [
                'id' => $payment->id,
                'metode_pembayaran' => $payment->metode_pembayaran,
                'bukti_url' => $payment->bukti_url,
                'nominal' => (int) $payment->nominal,
                'status_verifikasi' => $payment->status_verifikasi,
                'catatan_pelanggan' => $payment->catatan_pelanggan,
                'waktu_upload_formatted' => $payment->waktu_upload?->format('d M Y, H:i'),
                'booking' => $payment->booking ? [
                    'id' => $payment->booking->id,
                    'kode_booking' => $payment->booking->kode_booking,
                    'status' => $payment->booking->status,
                    'durasi_jam' => $payment->booking->durasi_jam,
                    'biaya_sewa' => (int) $payment->booking->biaya_sewa,
                    'service_fee' => (int) $payment->booking->service_fee,
                    'total_biaya' => (int) ($payment->booking->total_biaya ?: $payment->booking->total_bayar),
                    'sepeda_nama' => $payment->booking->sepeda?->nama_sepeda,
                    'sepeda_kode' => $payment->booking->sepeda?->kode_unit,
                    'penyewa_nama' => $payment->booking->penyewa?->name,
                    'penyewa_email' => $payment->booking->penyewa?->email,
                ] : null,
            ]);

        $sepedaModels = Sepeda::with('mitra:id,name,nama_rental')
            ->latest()
            ->get();

        $sepedaByMitra = $sepedaModels->groupBy('mitra_id');
        $bookingsByPenyewa = $allBookings->groupBy('penyewa_id');
        $bookingsByMitra = $allBookings->groupBy(fn (Booking $b) => $b->sepeda?->mitra_id);

        $users = User::query()
            ->latest()
            ->get([
                'id',
                'name',
                'email',
                'no_hp',
                'role',
                'is_active',
                'is_verified_mitra',
                'nama_rental',
                'alamat_lokasi',
                'alamat_mitra',
                'latitude',
                'longitude',
                'created_at',
            ])
            ->map(function (User $u) use ($sepedaByMitra, $bookingsByPenyewa, $bookingsByMitra): array {
                $userBookings = $bookingsByPenyewa->get($u->id, collect());
                $mitraBikes = $sepedaByMitra->get($u->id, collect());
                $mitraBookings = $bookingsByMitra->get($u->id, collect());
                $mitraSettled = $mitraBookings->whereIn('status', [
                    Booking::STATUS_DIKONFIRMASI,
                    Booking::STATUS_SELESAI,
                ]);

                return [
                    'id' => $u->id,
                    'name' => $u->name,
                    'email' => $u->email,
                    'no_hp' => $u->no_hp,
                    'role' => $u->role,
                    'is_active' => (bool) ($u->is_active ?? true),
                    'is_verified_mitra' => (bool) ($u->is_verified_mitra ?? false),
                    'nama_rental' => $u->nama_rental,
                    'alamat_lokasi' => $u->alamat_lokasi,
                    'alamat_mitra' => $u->alamat_mitra ?: $u->alamat_lokasi,
                    'google_maps_url' => $u->google_maps_url,
                    'created_at_formatted' => $u->created_at?->format('d M Y'),
                    'total_bookings' => $userBookings->count(),
                    'active_bookings' => $userBookings->whereIn('status', [
                        Booking::STATUS_MENUNGGU_PEMBAYARAN,
                        Booking::STATUS_MENUNGGU_VERIFIKASI,
                        Booking::STATUS_DIKONFIRMASI,
                        Booking::STATUS_MENUNGGU_KONFIRMASI_PEMBATALAN,
                    ])->count(),
                    'total_bikes' => $mitraBikes->count(),
                    'active_bikes' => $mitraBikes->where('status', '!=', 'tidak_tersedia')->count(),
                    'completed_rentals' => $mitraBookings->where('status', Booking::STATUS_SELESAI)->count(),
                    'net_earnings' => (int) $mitraSettled->sum('biaya_sewa'),
                ];
            });

        $sepedas = $sepedaModels->map(fn (Sepeda $s) => [
            'id' => $s->id,
            'kode_unit' => $s->kode_unit,
            'nama_sepeda' => $s->nama_sepeda,
            'jenis' => $s->jenis,
            'merk' => $s->merk,
            'tarif_per_jam' => (int) $s->tarif_per_jam,
            'lokasi_rental' => $s->lokasi_rental,
            'lokasi_parkir' => $s->lokasi_parkir ?: $s->lokasi_rental,
            'alamat_lengkap' => $s->alamat_lengkap,
            'google_maps_url' => $s->google_maps_url,
            'foto_url' => $s->display_foto_url,
            'status' => $s->status,
            'status_label' => $s->status_label,
            'mitra_id' => $s->mitra_id,
            'mitra_nama' => $s->mitra?->nama_rental ?: $s->mitra?->name ?: "O'BIKE Official",
        ]);

        $recentBookings = $allBookings
            ->take(100)
            ->map(fn (Booking $b) => [
                'id' => $b->id,
                'kode_booking' => $b->kode_booking,
                'status' => $b->status,
                'waktu_mulai_formatted' => $b->waktu_mulai?->format('d M Y, H:i'),
                'durasi_jam' => $b->durasi_jam,
                'biaya_sewa' => (int) $b->biaya_sewa,
                'service_fee' => (int) $b->service_fee,
                'total_biaya' => (int) ($b->total_biaya ?: $b->total_bayar),
                'sepeda_nama' => $b->sepeda?->nama_sepeda,
                'sepeda_kode' => $b->sepeda?->kode_unit,
                'penyewa_nama' => $b->penyewa?->name,
                'penyewa_email' => $b->penyewa?->email,
                'mitra_nama' => $b->sepeda?->mitra?->nama_rental ?: $b->sepeda?->mitra?->name ?: "O'BIKE Official",
                'alasan_pembatalan' => $b->alasan_pembatalan,
                'status_verifikasi' => $b->pembayaran?->status_verifikasi,
                'metode_pembayaran' => $b->pembayaran?->metode_pembayaran,
                'payment_type' => $b->pembayaran?->payment_type,
                'is_midtrans' => (bool) $b->pembayaran?->midtrans_order_id,
                'is_cod' => $b->pembayaran?->payment_type === 'cod'
                    || strtolower((string) $b->pembayaran?->metode_pembayaran) === 'cod',
                'pembayaran' => $b->pembayaran ? [
                    'id' => $b->pembayaran->id,
                    'metode_pembayaran' => $b->pembayaran->metode_pembayaran,
                    'payment_type' => $b->pembayaran->payment_type,
                    'bukti_url' => $b->pembayaran->bukti_url,
                    'nominal' => (int) $b->pembayaran->nominal,
                    'status_verifikasi' => $b->pembayaran->status_verifikasi,
                    'catatan_pelanggan' => $b->pembayaran->catatan_pelanggan,
                    'alasan_penolakan' => $b->pembayaran->alasan_penolakan,
                    'waktu_upload_formatted' => $b->pembayaran->waktu_upload?->format('d M Y, H:i'),
                ] : null,
            ])
            ->values();

        $pendingCancellationsCount = $allBookings
            ->where('status', Booking::STATUS_MENUNGGU_KONFIRMASI_PEMBATALAN)
            ->count();

        $kpis = [
            'total_gmv' => $totalGmv,
            'platform_revenue' => $platformRevenue,
            'mitra_net_payout' => $mitraNetPayout,
            'total_penyewa' => $users->where('role', 'penyewa')->count(),
            'total_mitra' => $users->where('role', 'mitra')->count(),
            'total_sepeda' => $sepedas->count(),
            'total_sepeda_aktif' => $sepedas->where('status', '!=', 'tidak_tersedia')->count(),
            'sepeda_tersedia' => $sepedas->where('status', 'tersedia')->count(),
            'sepeda_dibooking' => $sepedas->where('status', 'dibooking')->count(),
            'sepeda_tidak_tersedia' => $sepedas->where('status', 'tidak_tersedia')->count(),
            'pending_verifications' => $pendingVerifications->count(),
            'pending_cancellations' => $pendingCancellationsCount,
            'pending_reviews' => $pendingVerifications->count() + $pendingCancellationsCount,
        ];

        return Inertia::render('Dashboard/Admin', [
            'kpis' => $kpis,
            'pendingVerifications' => $pendingVerifications,
            'users' => $users,
            'sepedas' => $sepedas,
            'recentBookings' => $recentBookings,
        ]);
    }

    public function toggleUserActive(Request $request, User $user): RedirectResponse
    {
        if ($user->id === $request->user()->id) {
            return back()->with('error', 'Anda tidak dapat menonaktifkan akun Anda sendiri.');
        }

        $nextActive = DB::transaction(function () use ($user): bool {
            $locked = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $next = ! ($locked->is_active ?? true);
            $locked->update(['is_active' => $next]);

            return $next;
        });

        return back()->with(
            'success',
            $nextActive
                ? "Akun {$user->name} berhasil diaktifkan kembali."
                : "Akun {$user->name} berhasil ditangguhkan (suspend)."
        );
    }

    public function toggleVerifyMitra(User $user): RedirectResponse
    {
        if ($user->role !== 'mitra') {
            return back()->with('error', 'Hanya akun dengan role Mitra yang dapat diverifikasi.');
        }

        $nextVerified = DB::transaction(function () use ($user): bool {
            $locked = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $next = ! ($locked->is_verified_mitra ?? false);
            $locked->update(['is_verified_mitra' => $next]);

            return $next;
        });

        return back()->with(
            'success',
            $nextVerified
                ? "Mitra {$user->name} berhasil diverifikasi."
                : "Status verifikasi mitra {$user->name} dicabut."
        );
    }

    public function destroyUser(Request $request, User $user): RedirectResponse
    {
        if ($user->id === $request->user()->id) {
            return back()->with('error', 'Anda tidak dapat menghapus akun Administrator yang sedang aktif.');
        }

        if ($user->role === 'admin') {
            return back()->with('error', 'Akun sesama Administrator tidak dapat dihapus melalui panel ini.');
        }

        $hasActiveBookings = Booking::where('penyewa_id', $user->id)
            ->activeSchedule()
            ->exists();

        if ($hasActiveBookings) {
            return back()->with('error', "Akun {$user->name} masih memiliki pesanan aktif yang sedang berjalan.");
        }

        if ($user->role === 'mitra') {
            $mitraBikeIds = Sepeda::where('mitra_id', $user->id)->pluck('id');
            if ($mitraBikeIds->isNotEmpty() && Booking::whereIn('sepeda_id', $mitraBikeIds)->activeSchedule()->exists()) {
                return back()->with('error', "Mitra {$user->name} masih memiliki pesanan aktif pada armadanya.");
            }
        }

        $name = $user->name;
        $oldAvatar = $user->avatar_path;
        DB::transaction(function () use ($user): void {
            $locked = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $locked->delete();
        });

        if ($oldAvatar) {
            $this->supabaseStorage->delete($oldAvatar);
        }

        return back()->with('success', "Akun {$name} berhasil dihapus dari sistem.");
    }

    public function updateSepedaStatus(Request $request, Sepeda $sepeda): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:tersedia,tidak_tersedia'],
        ]);

        if ($sepeda->status === 'dibooking' && $validated['status'] === 'tidak_tersedia') {
            $hasActiveBooking = Booking::where('sepeda_id', $sepeda->id)->activeSchedule()->exists();
            if ($hasActiveBooking) {
                return back()->with('error', "Unit {$sepeda->nama_sepeda} sedang dalam penyewaan aktif dan tidak dapat ditangguhkan sebelum selesai atau dibatalkan.");
            }
        }

        DB::transaction(function () use ($sepeda, $validated): void {
            $locked = Sepeda::whereKey($sepeda->id)->lockForUpdate()->firstOrFail();
            $locked->update(['status' => $validated['status']]);
        });

        $label = $validated['status'] === 'tersedia'
            ? "Unit {$sepeda->nama_sepeda} diaktifkan kembali menjadi Tersedia."
            : "Unit {$sepeda->nama_sepeda} berhasil ditangguhkan (Tidak Tersedia / Maintenance).";

        return back()->with('success', $label);
    }
}
