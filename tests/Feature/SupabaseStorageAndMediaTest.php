<?php

namespace Tests\Feature;

use App\Models\Pembayaran;
use App\Models\Sepeda;
use App\Models\User;
use App\Services\SupabaseStorageService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use PDO;
use Tests\TestCase;

class SupabaseStorageAndMediaTest extends TestCase
{
    public function test_sepeda_display_foto_url_prioritizes_foto_url_then_http_gambar_path_then_storage_asset(): void
    {
        $supabaseUrl = 'https://test-project.supabase.co/storage/v1/object/public/obike-images/sepeda/unit-1.jpg';

        // 1. Prioritaskan foto_url meskipun gambar_path juga terisi path relatif
        $sepedaBoth = new Sepeda([
            'foto_url' => $supabaseUrl,
            'gambar_path' => 'sepeda/unit-1.jpg',
        ]);
        $this->assertSame($supabaseUrl, $sepedaBoth->display_foto_url);

        // 2. Jika foto_url kosong dan gambar_path berupa URL penuh, gunakan langsung
        $sepedaHttpPath = new Sepeda([
            'foto_url' => null,
            'gambar_path' => 'https://cdn.example.com/bikes/unit-2.jpg',
        ]);
        $this->assertSame('https://cdn.example.com/bikes/unit-2.jpg', $sepedaHttpPath->display_foto_url);

        // 3. Jika foto_url kosong dan gambar_path path relatif lokal, fallback ke asset('storage/...')
        $sepedaLegacy = new Sepeda([
            'foto_url' => null,
            'gambar_path' => 'sepeda/legacy-bike.jpg',
        ]);
        $this->assertSame(asset('storage/sepeda/legacy-bike.jpg'), $sepedaLegacy->display_foto_url);

        // 4. Jika keduanya kosong, kembalikan null agar frontend menggunakan placeholder default
        $sepedaEmpty = new Sepeda([
            'foto_url' => null,
            'gambar_path' => null,
        ]);
        $this->assertNull($sepedaEmpty->display_foto_url);
    }

    public function test_user_avatar_url_and_pembayaran_bukti_url_support_supabase_urls_and_legacy_paths(): void
    {
        $avatarUrl = 'https://test-project.supabase.co/storage/v1/object/public/obike-images/avatars/u1.png';
        $userRemote = new User(['avatar_path' => $avatarUrl]);
        $this->assertSame($avatarUrl, $userRemote->avatar_url);

        $userLegacy = new User(['avatar_path' => 'avatars/legacy.png']);
        $this->assertSame(asset('storage/avatars/legacy.png'), $userLegacy->avatar_url);

        $proofUrl = 'https://test-project.supabase.co/storage/v1/object/public/obike-images/bukti-pembayaran/p1.jpg';
        $paymentRemote = new Pembayaran(['bukti_transfer' => $proofUrl]);
        $this->assertSame($proofUrl, $paymentRemote->bukti_url);

        $paymentLegacy = new Pembayaran(['bukti_transfer' => 'bukti-pembayaran/legacy.jpg']);
        $this->assertSame(asset('storage/bukti-pembayaran/legacy.jpg'), $paymentLegacy->bukti_url);
    }

    public function test_supabase_storage_service_uploads_extracts_and_deletes_objects_cleanly(): void
    {
        Http::fake([
            'https://test-project.supabase.co/storage/v1/object/*' => Http::response(['Key' => 'ok'], 200),
        ]);

        $service = app(SupabaseStorageService::class);
        $file = UploadedFile::fake()->image('bike.png', 400, 300);

        $uploaded = $service->upload($file, 'sepeda');

        $this->assertStringStartsWith('sepeda/', $uploaded['path']);
        $this->assertStringEndsWith('.png', $uploaded['path']);
        $this->assertSame(
            "https://test-project.supabase.co/storage/v1/object/public/obike-images/{$uploaded['path']}",
            $uploaded['url']
        );

        // Ekstrak path objek dari URL publik maupun path relatif
        $this->assertSame($uploaded['path'], $service->extractObjectPath($uploaded['url']));
        $this->assertSame($uploaded['path'], $service->extractObjectPath($uploaded['path']));

        // Abaikan URL eksternal non-Supabase dan path lokal /storage/
        $this->assertNull($service->extractObjectPath('https://images.unsplash.com/photo-1485965120184-e220f721d03e'));
        $this->assertNull($service->extractObjectPath('/storage/sepeda/old.jpg'));

        // Hapus memakai URL publik Supabase
        $this->assertTrue($service->delete($uploaded['url']));
        Http::assertSent(fn ($request) => $request->method() === 'DELETE'
            && $request->url() === "https://test-project.supabase.co/storage/v1/object/obike-images/{$uploaded['path']}"
        );

        // Tidak mengirim request DELETE untuk URL eksternal
        $this->assertFalse($service->delete('https://images.unsplash.com/photo-1485965120184-e220f721d03e'));
    }

    public function test_pgsql_config_and_vercel_json_are_optimized_for_supabase_and_singapore_region(): void
    {
        $pgsqlOptions = config('database.connections.pgsql.options');
        $this->assertIsArray($pgsqlOptions);
        $this->assertTrue($pgsqlOptions[PDO::ATTR_EMULATE_PREPARES] ?? false);

        $vercelConfig = json_decode((string) file_get_contents(base_path('vercel.json')), true);
        $this->assertIsArray($vercelConfig);
        $this->assertSame(['sin1'], $vercelConfig['regions'] ?? null);
        $this->assertSame('array', $vercelConfig['env']['CACHE_STORE'] ?? null);
    }
}
