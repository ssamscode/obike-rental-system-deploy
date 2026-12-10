<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Sepeda;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class BookingFlowTest extends TestCase
{
    use RefreshDatabase;

    private function createSepeda(array $overrides = []): Sepeda
    {
        return Sepeda::create(array_merge([
            'kode_unit' => 'OBK-' . fake()->unique()->numerify('###'),
            'nama_sepeda' => 'Polygon Sierra Lite',
            'jenis' => 'City Bike',
            'spesifikasi' => '7-Speed Shimano',
            'tarif_per_jam' => 15000,
            'lokasi_rental' => 'Titik Gerbang Utama',
            'status' => 'tersedia',
        ], $overrides));
    }

    public function test_guest_cannot_access_booking_routes(): void
    {
        $sepeda = $this->createSepeda();

        $this->get('/booking')->assertRedirect(route('login'));
        $this->get('/booking/create?sepeda_id=' . $sepeda->id)->assertRedirect(route('login'));
        $this->post('/booking', [
            'sepeda_id' => $sepeda->id,
            'waktu_mulai' => now()->addHours(2)->format('Y-m-d H:i:s'),
            'waktu_selesai' => now()->addHours(4)->format('Y-m-d H:i:s'),
        ])->assertRedirect(route('login'));
    }

    public function test_authenticated_user_can_open_booking_create_via_query_and_route_param(): void
    {
        $user = User::factory()->create(['role' => 'penyewa']);
        $sepeda = $this->createSepeda();

        $this->actingAs($user)
            ->get('/booking/create?sepeda_id=' . $sepeda->id)
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Booking/Create')
                ->where('selectedSepeda.id', $sepeda->id)
            );

        $this->actingAs($user)
            ->get(route('booking.create', $sepeda))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Booking/Create')
                ->where('selectedSepeda.id', $sepeda->id)
            );
    }

    public function test_booking_calculates_cost_on_backend_and_sets_menunggu_pembayaran_status(): void
    {
        $user = User::factory()->create(['role' => 'penyewa']);
        $sepeda = $this->createSepeda(['tarif_per_jam' => 15000, 'status' => 'tersedia']);

        $start = Carbon::tomorrow()->setTime(10, 0);
        $end = $start->copy()->addHours(3);

        $response = $this->actingAs($user)->post('/booking', [
            'sepeda_id' => $sepeda->id,
            'waktu_mulai' => $start->format('Y-m-d H:i:s'),
            'waktu_selesai' => $end->format('Y-m-d H:i:s'),
            'durasi_jam' => 3,
            'total_biaya' => 1,
            'biaya_sewa' => 1,
            'total_bayar' => 1,
            'catatan' => 'Siapkan helm ukuran M',
        ]);

        $booking = Booking::first();
        $this->assertNotNull($booking);

        $response->assertRedirect(route('booking.show', $booking));

        $this->assertSame($user->id, $booking->penyewa_id);
        $this->assertSame($sepeda->id, $booking->sepeda_id);
        $this->assertSame(3, $booking->durasi_jam);
        $this->assertSame(45000, $booking->biaya_sewa);
        $this->assertSame(6750, $booking->service_fee);
        $this->assertSame(51750, $booking->total_biaya);
        $this->assertSame(51750, $booking->total_bayar);
        $this->assertSame(Booking::STATUS_MENUNGGU_PEMBAYARAN, $booking->status);
        $this->assertSame('dibooking', $sepeda->fresh()->status);

        $this->actingAs($user)
            ->get(route('booking.show', $booking))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Booking/Show')
                ->where('booking.kode_booking', $booking->kode_booking)
                ->where('booking.status', 'Menunggu Pembayaran')
                ->where('booking.biaya_sewa', 45000)
                ->where('booking.service_fee', 6750)
                ->where('booking.total_biaya', 51750)
                ->where('booking.durasi_jam', 3)
            );
    }

    public function test_booking_rejects_past_start_time_and_invalid_duration(): void
    {
        $user = User::factory()->create(['role' => 'penyewa']);
        $sepeda = $this->createSepeda();

        $this->actingAs($user)
            ->from('/booking/create?sepeda_id=' . $sepeda->id)
            ->post('/booking', [
                'sepeda_id' => $sepeda->id,
                'waktu_mulai' => now()->subHours(2)->format('Y-m-d H:i:s'),
                'waktu_selesai' => now()->addHour()->format('Y-m-d H:i:s'),
            ])
            ->assertSessionHasErrors('waktu_mulai');

        $start = Carbon::tomorrow()->setTime(10, 0);
        $this->actingAs($user)
            ->from('/booking/create?sepeda_id=' . $sepeda->id)
            ->post('/booking', [
                'sepeda_id' => $sepeda->id,
                'waktu_mulai' => $start->format('Y-m-d H:i:s'),
                'waktu_selesai' => $start->copy()->subHour()->format('Y-m-d H:i:s'),
            ])
            ->assertSessionHasErrors('waktu_selesai');

        $this->actingAs($user)
            ->from('/booking/create?sepeda_id=' . $sepeda->id)
            ->post('/booking', [
                'sepeda_id' => $sepeda->id,
                'waktu_mulai' => $start->format('Y-m-d H:i:s'),
                'waktu_selesai' => $start->copy()->addMinutes(30)->format('Y-m-d H:i:s'),
            ])
            ->assertSessionHasErrors('waktu_selesai');

        $this->assertDatabaseCount('booking', 0);
    }

    public function test_booking_rejects_unavailable_bike(): void
    {
        $user = User::factory()->create(['role' => 'penyewa']);
        $sepeda = $this->createSepeda(['status' => 'tidak_tersedia']);
        $start = Carbon::tomorrow()->setTime(10, 0);

        $this->actingAs($user)
            ->from('/booking/create?sepeda_id=' . $sepeda->id)
            ->post('/booking', [
                'sepeda_id' => $sepeda->id,
                'waktu_mulai' => $start->format('Y-m-d H:i:s'),
                'waktu_selesai' => $start->copy()->addHours(2)->format('Y-m-d H:i:s'),
            ])
            ->assertSessionHasErrors('sepeda_id');

        $this->assertDatabaseCount('booking', 0);
    }

    public function test_anti_doublebooking_blocks_overlaps_and_allows_adjacent_or_cancelled_slots(): void
    {
        $user1 = User::factory()->create(['role' => 'penyewa']);
        $user2 = User::factory()->create(['role' => 'penyewa']);
        $sepeda = $this->createSepeda(['tarif_per_jam' => 10000, 'status' => 'tersedia']);

        $baseStart = Carbon::tomorrow()->setTime(10, 0);
        $baseEnd = Carbon::tomorrow()->setTime(13, 0);

        // Pesanan pertama (10:00 - 13:00) berhasil
        $this->actingAs($user1)->post('/booking', [
            'sepeda_id' => $sepeda->id,
            'waktu_mulai' => $baseStart->format('Y-m-d H:i:s'),
            'waktu_selesai' => $baseEnd->format('Y-m-d H:i:s'),
        ])->assertSessionHasNoErrors();

        $this->assertDatabaseCount('booking', 1);

        // Simulasikan unit kembali tersedia untuk menguji lapisan anti-doublebooking jadwal
        Sepeda::whereKey($sepeda->id)->update(['status' => 'tersedia']);

        // 4 skenario bentrok (overlap) harus ditolak
        $overlappingRanges = [
            [$baseStart->copy(), $baseStart->copy()->addHours(2)], // 10:00 - 12:00
            [$baseStart->copy()->subHour(), $baseStart->copy()->addHour()], // 09:00 - 11:00
            [$baseEnd->copy()->subHour(), $baseEnd->copy()->addHour()], // 12:00 - 14:00
            [$baseStart->copy()->subHour(), $baseEnd->copy()->addHours(2)], // 09:00 - 15:00
        ];

        foreach ($overlappingRanges as [$overlapStart, $overlapEnd]) {
            $this->actingAs($user2)
                ->from('/booking/create?sepeda_id=' . $sepeda->id)
                ->post('/booking', [
                    'sepeda_id' => $sepeda->id,
                    'waktu_mulai' => $overlapStart->format('Y-m-d H:i:s'),
                    'waktu_selesai' => $overlapEnd->format('Y-m-d H:i:s'),
                ])
                ->assertSessionHasErrors('waktu_mulai');
        }

        $this->assertDatabaseCount('booking', 1);

        // Jadwal berurutan tanpa overlap (13:00 - 15:00) harus diperbolehkan saat unit berstatus tersedia
        Sepeda::whereKey($sepeda->id)->update(['status' => 'tersedia']);
        $this->actingAs($user2)->post('/booking', [
            'sepeda_id' => $sepeda->id,
            'waktu_mulai' => $baseEnd->format('Y-m-d H:i:s'),
            'waktu_selesai' => $baseEnd->copy()->addHours(2)->format('Y-m-d H:i:s'),
        ])->assertSessionHasNoErrors();

        $this->assertDatabaseCount('booking', 2);

        // Jika pesanan pertama dibatalkan dan unit kembali tersedia, slot 10:00 - 13:00 dapat dipesan kembali
        Booking::first()->update(['status' => Booking::STATUS_DIBATALKAN]);
        Sepeda::whereKey($sepeda->id)->update(['status' => 'tersedia']);

        $this->actingAs($user2)->post('/booking', [
            'sepeda_id' => $sepeda->id,
            'waktu_mulai' => $baseStart->format('Y-m-d H:i:s'),
            'waktu_selesai' => $baseEnd->format('Y-m-d H:i:s'),
        ])->assertSessionHasNoErrors();

        $this->assertDatabaseCount('booking', 3);
    }

    public function test_booking_show_denies_other_penyewa_and_index_lists_own_bookings(): void
    {
        $owner = User::factory()->create(['role' => 'penyewa']);
        $otherUser = User::factory()->create(['role' => 'penyewa']);
        $sepeda = $this->createSepeda();

        $start = Carbon::tomorrow()->setTime(9, 0);
        $this->actingAs($owner)->post('/booking', [
            'sepeda_id' => $sepeda->id,
            'waktu_mulai' => $start->format('Y-m-d H:i:s'),
            'waktu_selesai' => $start->copy()->addHours(2)->format('Y-m-d H:i:s'),
        ])->assertSessionHasNoErrors();

        $booking = Booking::firstOrFail();

        $this->actingAs($otherUser)
            ->get(route('booking.show', $booking))
            ->assertForbidden();

        $this->actingAs($owner)
            ->get(route('booking.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Booking/Index')
                ->has('bookings', 1)
                ->where('bookings.0.kode_booking', $booking->kode_booking)
            );
    }

    public function test_booking_enforces_per_unit_min_and_max_duration_limits(): void
    {
        $user = User::factory()->create(['role' => 'penyewa']);
        $sepeda = $this->createSepeda([
            'tarif_per_jam' => 20000,
            'min_durasi_jam' => 2,
            'max_durasi_jam' => 6,
        ]);

        $start = Carbon::tomorrow()->setTime(9, 0);

        // Di bawah min_durasi_jam (1 jam < 2 jam) ditolak
        $this->actingAs($user)
            ->from('/booking/create?sepeda_id=' . $sepeda->id)
            ->post('/booking', [
                'sepeda_id' => $sepeda->id,
                'waktu_mulai' => $start->format('Y-m-d H:i:s'),
                'waktu_selesai' => $start->copy()->addHour()->format('Y-m-d H:i:s'),
            ])
            ->assertSessionHasErrors('durasi_jam');

        // Di atas max_durasi_jam (8 jam > 6 jam) ditolak
        $this->actingAs($user)
            ->from('/booking/create?sepeda_id=' . $sepeda->id)
            ->post('/booking', [
                'sepeda_id' => $sepeda->id,
                'waktu_mulai' => $start->format('Y-m-d H:i:s'),
                'waktu_selesai' => $start->copy()->addHours(8)->format('Y-m-d H:i:s'),
            ])
            ->assertSessionHasErrors('durasi_jam');

        // Dalam rentang (3 jam) berhasil: 60.000 + 15% (9.000) = 69.000
        $this->actingAs($user)->post('/booking', [
            'sepeda_id' => $sepeda->id,
            'waktu_mulai' => $start->format('Y-m-d H:i:s'),
            'waktu_selesai' => $start->copy()->addHours(3)->format('Y-m-d H:i:s'),
        ])->assertSessionHasNoErrors();

        $booking = Booking::firstOrFail();
        $this->assertSame(60000, $booking->biaya_sewa);
        $this->assertSame(9000, $booking->service_fee);
        $this->assertSame(69000, $booking->total_biaya);
    }

    public function test_authenticated_user_and_mitra_can_upload_and_delete_profile_avatar(): void
    {
        Http::fake([
            'https://test-project.supabase.co/storage/v1/object/*' => Http::response(['Key' => 'obike-images/avatars/test.jpg'], 200),
        ]);

        $mitra = User::factory()->create(['role' => 'mitra', 'nama_rental' => 'Dago Bike']);

        // Reject file non-gambar
        $this->actingAs($mitra)
            ->from('/booking/create')
            ->post('/profile/avatar', [
                'avatar' => UploadedFile::fake()->create('dokumen.pdf', 100, 'application/pdf'),
            ])
            ->assertSessionHasErrors('avatar');

        // Upload avatar valid ke Supabase Storage
        $avatarFile = UploadedFile::fake()->image('profil.jpg', 300, 300);
        $this->actingAs($mitra)
            ->from('/booking/create')
            ->post('/profile/avatar', [
                'avatar' => $avatarFile,
            ])
            ->assertSessionHasNoErrors()
            ->assertSessionHas('success');

        $mitra->refresh();
        $this->assertNotNull($mitra->avatar_path);
        $this->assertStringStartsWith(
            'https://test-project.supabase.co/storage/v1/object/public/obike-images/avatars/',
            $mitra->avatar_path
        );
        $this->assertSame($mitra->avatar_path, $mitra->avatar_url);

        Http::assertSent(fn ($request) => $request->method() === 'POST'
            && str_starts_with($request->url(), 'https://test-project.supabase.co/storage/v1/object/obike-images/avatars/')
            && $request->hasHeader('apikey', 'test-service-key')
            && $request->hasHeader('Authorization', 'Bearer test-service-key')
        );

        $this->actingAs($mitra)
            ->get('/booking')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('auth.user.avatar_url', $mitra->avatar_url)
            );

        // Hapus avatar dari Supabase Storage
        $oldObjectPath = str_replace(
            'https://test-project.supabase.co/storage/v1/object/public/obike-images/',
            '',
            $mitra->avatar_path
        );
        $this->actingAs($mitra)
            ->delete('/profile/avatar')
            ->assertSessionHasNoErrors();

        $this->assertNull($mitra->fresh()->avatar_path);
        Http::assertSent(fn ($request) => $request->method() === 'DELETE'
            && $request->url() === "https://test-project.supabase.co/storage/v1/object/obike-images/{$oldObjectPath}"
        );
    }
}
