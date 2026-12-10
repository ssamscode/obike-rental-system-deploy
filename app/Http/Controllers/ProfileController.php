<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password as PasswordBroker;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    public function edit(Request $request): Response
    {
        $user = $request->user();

        $recentBookings = Booking::with([
            'sepeda:id,kode_unit,nama_sepeda,jenis,tarif_per_jam,lokasi_rental,foto_url,gambar_path',
        ])
            ->where('penyewa_id', $user->id)
            ->latest()
            ->limit(5)
            ->get()
            ->map(fn (Booking $booking) => [
                'id' => $booking->id,
                'kode_booking' => $booking->kode_booking,
                'status' => $booking->status,
                'waktu_mulai_formatted' => $booking->waktu_mulai?->format('d M Y, H:i'),
                'waktu_selesai_formatted' => $booking->waktu_selesai?->format('d M Y, H:i'),
                'durasi_jam' => $booking->durasi_jam,
                'total_biaya' => (int) ($booking->total_biaya ?: $booking->total_bayar),
                'sepeda' => $booking->sepeda ? [
                    'nama_sepeda' => $booking->sepeda->nama_sepeda,
                    'kode_unit' => $booking->sepeda->kode_unit,
                    'jenis' => $booking->sepeda->jenis,
                    'foto_url' => $booking->sepeda->display_foto_url,
                ] : null,
            ]);

        $bookingStats = [
            'total' => Booking::where('penyewa_id', $user->id)->count(),
            'menunggu_pembayaran' => Booking::where('penyewa_id', $user->id)
                ->where('status', Booking::STATUS_MENUNGGU_PEMBAYARAN)
                ->count(),
            'selesai' => Booking::where('penyewa_id', $user->id)
                ->where('status', Booking::STATUS_SELESAI)
                ->count(),
        ];

        return Inertia::render('Profile/Settings', [
            'recentBookings' => $recentBookings,
            'bookingStats' => $bookingStats,
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $user = $request->user();
        $isMitra = $user->role === 'mitra';

        $input = $request->all();
        if ($request->filled('no_hp')) {
            $input['no_hp'] = $this->normalizeIndonesianPhone($request->input('no_hp'));
        }

        $rules = [
            'name' => ['required', 'string', 'max:255'],
            'no_hp' => ['required', 'string', 'max:20', 'regex:/^\+628[1-9][0-9]{7,10}$/'],
        ];

        if ($isMitra) {
            $rules['nama_rental'] = ['required', 'string', 'max:255'];
            $rules['alamat_lokasi'] = ['required', 'string', 'max:500'];
            $rules['alamat_mitra'] = ['nullable', 'string', 'max:1000'];
            $rules['latitude'] = ['nullable', 'numeric', 'between:-90,90'];
            $rules['longitude'] = ['nullable', 'numeric', 'between:-180,180'];
        }

        $validated = validator($input, $rules, [
            'name.required' => 'Nama lengkap wajib diisi.',
            'no_hp.required' => 'Nomor HP wajib diisi.',
            'no_hp.regex' => 'Nomor HP harus diawali angka 8 dan terdiri dari 9–12 digit setelah +62 (contoh: +62 81234567890).',
            'nama_rental.required' => 'Nama usaha rental wajib diisi.',
            'alamat_lokasi.required' => 'Alamat lokasi pengambilan wajib diisi.',
            'latitude.between' => 'Koordinat latitude tidak valid.',
            'longitude.between' => 'Koordinat longitude tidak valid.',
        ])->validate();

        $updateData = [
            'name' => $validated['name'],
            'no_hp' => $validated['no_hp'],
        ];

        if ($isMitra) {
            $updateData['nama_rental'] = $validated['nama_rental'];
            $updateData['alamat_lokasi'] = $validated['alamat_lokasi'];
            $updateData['alamat_mitra'] = $validated['alamat_mitra'] ?? $validated['alamat_lokasi'];
            if (array_key_exists('latitude', $validated)) {
                $updateData['latitude'] = $validated['latitude'] !== null && $validated['latitude'] !== ''
                    ? (float) $validated['latitude']
                    : null;
            }
            if (array_key_exists('longitude', $validated)) {
                $updateData['longitude'] = $validated['longitude'] !== null && $validated['longitude'] !== ''
                    ? (float) $validated['longitude']
                    : null;
            }
        }

        $user->update($updateData);

        return redirect()
            ->route('profile.edit')
            ->with('success', 'Biodata dan informasi akun berhasil diperbarui.');
    }

    public function updatePassword(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => [
                'required',
                'confirmed',
                Password::min(8)->mixedCase()->numbers()->symbols(),
            ],
            'password_confirmation' => ['required'],
        ], [
            'current_password.required' => 'Kata sandi saat ini wajib diisi.',
            'current_password.current_password' => 'Kata sandi saat ini tidak sesuai.',
            'password.required' => 'Kata sandi baru wajib diisi.',
            'password.confirmed' => 'Konfirmasi kata sandi baru tidak cocok.',
            'password.min' => 'Kata sandi baru harus minimal 8 karakter.',
            'password.mixed' => 'Kata sandi baru wajib mengandung huruf besar (A-Z) dan huruf kecil (a-z).',
            'password.numbers' => 'Kata sandi baru wajib mengandung minimal satu angka (0-9).',
            'password.symbols' => 'Kata sandi baru wajib mengandung minimal satu karakter simbol khusus.',
            'password_confirmation.required' => 'Konfirmasi kata sandi baru wajib diisi.',
        ]);

        $request->user()->update([
            'password' => Hash::make($validated['password']),
        ]);

        return redirect()
            ->route('profile.edit')
            ->with('success', 'Kata sandi akun berhasil diperbarui.');
    }

    public function sendPasswordResetLink(Request $request): RedirectResponse
    {
        $status = PasswordBroker::sendResetLink([
            'email' => $request->user()->email,
        ]);

        if ($status === PasswordBroker::RESET_LINK_SENT) {
            return redirect()
                ->route('profile.edit')
                ->with('success', 'Tautan reset kata sandi telah dikirim ke email akun Anda (' . $request->user()->email . ').');
        }

        if ($status === PasswordBroker::RESET_THROTTLED) {
            return redirect()
                ->route('profile.edit')
                ->with('error', 'Permintaan reset kata sandi terlalu sering. Silakan tunggu beberapa saat sebelum mencoba lagi.');
        }

        return redirect()
            ->route('profile.edit')
            ->with('error', 'Gagal mengirim tautan reset kata sandi. Pastikan konfigurasi email sudah aktif.');
    }

    private function normalizeIndonesianPhone(?string $rawPhone): string
    {
        $trimmed = trim((string) $rawPhone);
        if ($trimmed === '') {
            return '';
        }

        $digits = preg_replace('/\D+/', '', $trimmed) ?? '';
        $digits = ltrim($digits, '0');

        while (str_starts_with($digits, '62')) {
            $digits = substr($digits, 2);
            $digits = ltrim($digits, '0');
        }

        if ($digits === '') {
            return $trimmed;
        }

        return '+62' . $digits;
    }
}
