<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreSepedaRequest;
use App\Models\Booking;
use App\Models\Sepeda;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class MitraSepedaController extends Controller
{
    public function store(StoreSepedaRequest $request): RedirectResponse
    {
        $validated = $request->validated();
        $user = $request->user();

        $specDetail = $this->extractSpecDetail($validated);
        $specSummary = $this->buildSpecSummary($specDetail);

        $gambarPath = null;
        $fotoUrl = null;
        if ($request->hasFile('gambar')) {
            $uploaded = $this->uploadToSupabase($request->file('gambar'));
            $gambarPath = $uploaded['path'];
            $fotoUrl = $uploaded['url'];
        }

        $kodeUnit = ! empty($validated['kode_unit'])
            ? strtoupper(trim($validated['kode_unit']))
            : $this->generateKodeUnit();

        Sepeda::create([
            'mitra_id' => $user->id,
            'kode_unit' => $kodeUnit,
            'nama_sepeda' => $validated['nama_sepeda'],
            'jenis' => $validated['jenis'],
            'merk' => $validated['merk'],
            'spesifikasi' => $specSummary,
            'spesifikasi_detail' => $specDetail,
            'deskripsi' => $validated['deskripsi'] ?? null,
            'tarif_per_jam' => (int) $validated['tarif_per_jam'],
            'min_durasi_jam' => (int) $validated['min_durasi_jam'],
            'max_durasi_jam' => (int) $validated['max_durasi_jam'],
            'lokasi_rental' => $validated['lokasi_rental'],
            'lokasi_parkir' => $validated['lokasi_parkir'] ?? $validated['lokasi_rental'],
            'alamat_lengkap' => $validated['alamat_lengkap'] ?? $user->alamat_mitra ?? $user->alamat_lokasi,
            'latitude' => isset($validated['latitude']) && $validated['latitude'] !== '' ? (float) $validated['latitude'] : $user->latitude,
            'longitude' => isset($validated['longitude']) && $validated['longitude'] !== '' ? (float) $validated['longitude'] : $user->longitude,
            'gambar_path' => $gambarPath,
            'foto_url' => $fotoUrl,
            'status' => $validated['status'],
        ]);

        return back()->with('success', 'Unit sepeda baru berhasil ditambahkan ke armada Anda.');
    }

    public function update(StoreSepedaRequest $request, Sepeda $sepeda): RedirectResponse
    {
        $this->ensureOwnerOrAdmin($request->user(), $sepeda);

        $validated = $request->validated();
        $specDetail = $this->extractSpecDetail($validated);
        $specSummary = $this->buildSpecSummary($specDetail);

        $updateData = [
            'kode_unit' => ! empty($validated['kode_unit'])
                ? strtoupper(trim($validated['kode_unit']))
                : $sepeda->kode_unit,
            'nama_sepeda' => $validated['nama_sepeda'],
            'jenis' => $validated['jenis'],
            'merk' => $validated['merk'],
            'spesifikasi' => $specSummary,
            'spesifikasi_detail' => $specDetail,
            'deskripsi' => $validated['deskripsi'] ?? null,
            'tarif_per_jam' => (int) $validated['tarif_per_jam'],
            'min_durasi_jam' => (int) $validated['min_durasi_jam'],
            'max_durasi_jam' => (int) $validated['max_durasi_jam'],
            'lokasi_rental' => $validated['lokasi_rental'],
            'lokasi_parkir' => $validated['lokasi_parkir'] ?? $validated['lokasi_rental'],
            'alamat_lengkap' => $validated['alamat_lengkap'] ?? $sepeda->alamat_lengkap,
            'latitude' => array_key_exists('latitude', $validated) && $validated['latitude'] !== null && $validated['latitude'] !== ''
                ? (float) $validated['latitude']
                : null,
            'longitude' => array_key_exists('longitude', $validated) && $validated['longitude'] !== null && $validated['longitude'] !== ''
                ? (float) $validated['longitude']
                : null,
            'status' => $sepeda->status === 'dibooking' ? 'dibooking' : $validated['status'],
        ];

        if ($request->hasFile('gambar')) {
            if ($sepeda->gambar_path) {
                $this->deleteFromSupabase($sepeda->gambar_path);
            }
            $uploaded = $this->uploadToSupabase($request->file('gambar'));
            $updateData['gambar_path'] = $uploaded['path'];
            $updateData['foto_url'] = $uploaded['url'];
        }

        $sepeda->update($updateData);

        return back()->with('success', 'Data unit sepeda berhasil diperbarui.');
    }

    public function destroy(Request $request, Sepeda $sepeda): RedirectResponse
    {
        $this->ensureOwnerOrAdmin($request->user(), $sepeda);

        $hasActiveBookings = Booking::where('sepeda_id', $sepeda->id)
            ->activeSchedule()
            ->exists();

        if ($hasActiveBookings) {
            return back()->with('error', 'Unit sepeda tidak dapat dihapus karena masih memiliki pesanan aktif.');
        }

        if ($sepeda->gambar_path) {
            $this->deleteFromSupabase($sepeda->gambar_path);
        }

        $sepeda->delete();

        return back()->with('success', 'Unit sepeda berhasil dihapus dari armada.');
    }

    /**
     * Upload file gambar ke Supabase Storage (bucket: obike-images).
     *
     * @return array{path: string, url: string}
     */
    private function uploadToSupabase(UploadedFile $file): array
    {
        $supabaseUrl = rtrim((string) env('SUPABASE_URL'), '/');
        $serviceKey = (string) env('SUPABASE_SERVICE_KEY');
        $bucket = 'obike-images';

        $extension = $file->getClientOriginalExtension() ?: 'jpg';
        $fileName = 'sepeda/' . Str::uuid() . '.' . $extension;

        $response = Http::withHeaders([
            'apikey' => $serviceKey,
            'Authorization' => 'Bearer ' . $serviceKey,
            'Content-Type' => $file->getMimeType() ?: 'application/octet-stream',
            'x-upsert' => 'true',
        ])->withBody(
            file_get_contents($file->getRealPath()),
            $file->getMimeType() ?: 'application/octet-stream'
        )->post("{$supabaseUrl}/storage/v1/object/{$bucket}/{$fileName}");

        if ($response->failed()) {
            abort(500, 'Gagal mengunggah gambar ke Supabase Storage: ' . $response->body());
        }

        return [
            'path' => $fileName,
            'url' => "{$supabaseUrl}/storage/v1/object/public/{$bucket}/{$fileName}",
        ];
    }

    /**
     * Hapus file gambar dari Supabase Storage.
     */
    private function deleteFromSupabase(string $filePath): void
    {
        $supabaseUrl = rtrim((string) env('SUPABASE_URL'), '/');
        $serviceKey = (string) env('SUPABASE_SERVICE_KEY');
        $bucket = 'obike-images';

        if (! $supabaseUrl || ! $serviceKey) {
            return;
        }

        Http::withHeaders([
            'apikey' => $serviceKey,
            'Authorization' => 'Bearer ' . $serviceKey,
        ])->delete("{$supabaseUrl}/storage/v1/object/{$bucket}/{$filePath}");
    }

    private function ensureOwnerOrAdmin($user, Sepeda $sepeda): void
    {
        if ($user->role === 'admin') {
            return;
        }

        if ($sepeda->mitra_id !== $user->id) {
            abort(403, 'Anda tidak memiliki izin untuk mengelola unit sepeda milik mitra lain.');
        }
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array<string, string|null>
     */
    private function extractSpecDetail(array $validated): array
    {
        return [
            'frame' => $validated['frame'] ?? null,
            'transmisi' => $validated['transmisi'] ?? null,
            'ukuran_ban' => $validated['ukuran_ban'] ?? null,
            'rem' => $validated['rem'] ?? null,
            'kapasitas_baterai' => $validated['kapasitas_baterai'] ?? null,
            'kelengkapan' => $validated['kelengkapan'] ?? null,
        ];
    }

    /**
     * @param  array<string, string|null>  $detail
     */
    private function buildSpecSummary(array $detail): string
    {
        $parts = [];
        if (! empty($detail['frame'])) {
            $parts[] = 'Rangka ' . $detail['frame'];
        }
        if (! empty($detail['transmisi'])) {
            $parts[] = $detail['transmisi'];
        }
        if (! empty($detail['ukuran_ban'])) {
            $parts[] = 'Ban ' . $detail['ukuran_ban'];
        }
        if (! empty($detail['rem'])) {
            $parts[] = 'Rem ' . $detail['rem'];
        }
        if (! empty($detail['kapasitas_baterai'])) {
            $parts[] = 'Baterai ' . $detail['kapasitas_baterai'];
        }
        if (! empty($detail['kelengkapan'])) {
            $parts[] = 'Kelengkapan: ' . $detail['kelengkapan'];
        }

        return implode(', ', $parts);
    }

    private function generateKodeUnit(): string
    {
        do {
            $code = 'OBK-' . strtoupper(Str::random(4));
        } while (Sepeda::where('kode_unit', $code)->exists());

        return $code;
    }
}
