<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

class SupabaseStorageService
{
    public function isConfigured(): bool
    {
        return $this->baseUrl() !== ''
            && $this->serviceKey() !== ''
            && $this->bucket() !== '';
    }

    /**
     * Unggah file ke Supabase Storage dan kembalikan path relatif beserta URL publik.
     *
     * @return array{path: string, url: string}
     */
    public function upload(UploadedFile $file, string $folder): array
    {
        $baseUrl = $this->baseUrl();
        $serviceKey = $this->serviceKey();
        $bucket = $this->bucket();

        if ($baseUrl === '' || $serviceKey === '' || $bucket === '') {
            abort(500, 'Konfigurasi Supabase Storage (SUPABASE_URL / SUPABASE_SERVICE_KEY) belum diatur.');
        }

        $cleanFolder = trim($folder, '/');
        $extension = strtolower($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'jpg');
        $objectPath = ($cleanFolder !== '' ? "{$cleanFolder}/" : '') . Str::uuid() . '.' . $extension;
        $mimeType = $file->getMimeType() ?: 'application/octet-stream';

        $realPath = $file->getRealPath();
        $contents = $realPath !== false ? file_get_contents($realPath) : false;

        if ($contents === false) {
            abort(500, 'Gagal membaca file sementara yang akan diunggah.');
        }

        $response = Http::timeout(30)
            ->withHeaders([
                'apikey' => $serviceKey,
                'Authorization' => 'Bearer ' . $serviceKey,
                'Content-Type' => $mimeType,
                'x-upsert' => 'true',
            ])
            ->withBody($contents, $mimeType)
            ->post("{$baseUrl}/storage/v1/object/{$bucket}/{$objectPath}");

        if ($response->failed()) {
            Log::error('Supabase Storage upload failed', [
                'bucket' => $bucket,
                'path' => $objectPath,
                'status' => $response->status(),
                'body' => $response->body(),
            ]);

            abort(500, 'Gagal mengunggah file ke Supabase Storage: ' . $response->body());
        }

        return [
            'path' => $objectPath,
            'url' => $this->publicUrl($objectPath),
        ];
    }

    /**
     * Hapus file dari Supabase Storage. Menerima path relatif maupun URL publik Supabase.
     */
    public function delete(?string $pathOrUrl): bool
    {
        if (! $this->isConfigured()) {
            return false;
        }

        $objectPath = $this->extractObjectPath($pathOrUrl);
        if ($objectPath === null || $objectPath === '') {
            return false;
        }

        $baseUrl = $this->baseUrl();
        $serviceKey = $this->serviceKey();
        $bucket = $this->bucket();

        try {
            $response = Http::timeout(15)
                ->withHeaders([
                    'apikey' => $serviceKey,
                    'Authorization' => 'Bearer ' . $serviceKey,
                ])
                ->delete("{$baseUrl}/storage/v1/object/{$bucket}/{$objectPath}");

            return $response->successful();
        } catch (Throwable $e) {
            Log::warning('Supabase Storage delete failed', [
                'bucket' => $bucket,
                'path' => $objectPath,
                'error' => $e->getMessage(),
            ]);

            return false;
        }
    }

    /**
     * Bangun URL publik Supabase Storage untuk path objek tertentu.
     */
    public function publicUrl(string $objectPath): string
    {
        $cleanPath = ltrim($objectPath, '/');

        return "{$this->baseUrl()}/storage/v1/object/public/{$this->bucket()}/{$cleanPath}";
    }

    /**
     * Ekstrak path objek relatif di dalam bucket dari path relatif atau URL publik Supabase.
     * Mengembalikan null untuk URL eksternal non-Supabase atau path lokal /storage/.
     */
    public function extractObjectPath(?string $pathOrUrl): ?string
    {
        if (! is_string($pathOrUrl)) {
            return null;
        }

        $trimmed = trim($pathOrUrl);
        if ($trimmed === '') {
            return null;
        }

        $bucket = $this->bucket();
        $publicPrefix = "/storage/v1/object/public/{$bucket}/";

        if (str_starts_with($trimmed, 'http://') || str_starts_with($trimmed, 'https://')) {
            $baseHost = parse_url($this->baseUrl(), PHP_URL_HOST);
            $urlHost = parse_url($trimmed, PHP_URL_HOST);
            $urlPath = parse_url($trimmed, PHP_URL_PATH);

            if (! is_string($urlPath) || ! str_starts_with($urlPath, $publicPrefix)) {
                return null;
            }

            if (is_string($baseHost) && $baseHost !== '' && $urlHost !== $baseHost) {
                return null;
            }

            $relative = ltrim(substr($urlPath, strlen($publicPrefix)), '/');

            return $relative !== '' ? rawurldecode($relative) : null;
        }

        if (str_starts_with($trimmed, '/storage/') || str_starts_with($trimmed, 'storage/')) {
            return null;
        }

        return ltrim($trimmed, '/');
    }

    private function baseUrl(): string
    {
        return rtrim((string) config('services.supabase.url', ''), '/');
    }

    private function serviceKey(): string
    {
        return (string) config('services.supabase.service_key', '');
    }

    private function bucket(): string
    {
        return trim((string) config('services.supabase.bucket', 'obike-images'), '/');
    }
}
