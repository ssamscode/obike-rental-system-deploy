<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Pembayaran;
use App\Models\Sepeda;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CodAndOptionalProofTest extends TestCase
{
    use RefreshDatabase;

    private function createBookingFixture(): array
    {
        $mitra = User::create([
            'name' => 'Mitra COD',
            'email' => 'mitra-cod@obike.test',
            'password' => 'password123',
            'role' => 'mitra',
            'nama_rental' => 'Bengkalis Bike Hub',
            'is_active' => true,
        ]);

        $penyewa = User::create([
            'name' => 'Penyewa COD',
            'email' => 'penyewa-cod@obike.test',
            'password' => 'password123',
            'role' => 'penyewa',
            'is_active' => true,
        ]);

        $sepeda = Sepeda::create([
            'mitra_id' => $mitra->id,
            'kode_unit' => 'OBK-COD-01',
            'nama_sepeda' => 'Polygon COD Cruiser',
            'jenis' => 'City Bike',
            'merk' => 'Polygon',
            'tarif_per_jam' => 20000,
            'min_durasi_jam' => 1,
            'max_durasi_jam' => 24,
            'lokasi_rental' => 'Gerbang Utama',
            'status' => 'dibooking',
        ]);

        $start = now()->addHours(2);
        $end = now()->addHours(4);

        $booking = Booking::create([
            'kode_booking' => 'OBK-COD-2026',
            'penyewa_id' => $penyewa->id,
            'sepeda_id' => $sepeda->id,
            'tanggal_sewa' => $start->toDateString(),
            'jam_mulai' => $start->format('H:i:s'),
            'jam_selesai' => $end->format('H:i:s'),
            'waktu_mulai' => $start,
            'waktu_selesai' => $end,
            'durasi_jam' => 2,
            'biaya_sewa' => 40000,
            'service_fee' => 6000,
            'total_biaya' => 46000,
            'total_bayar' => 46000,
            'status' => Booking::STATUS_MENUNGGU_PEMBAYARAN,
        ]);

        return [$mitra, $penyewa, $sepeda, $booking];
    }

    public function test_penyewa_can_select_cod_and_mitra_can_confirm_cash_receipt(): void
    {
        [$mitra, $penyewa, , $booking] = $this->createBookingFixture();

        // 1. Customer selects COD -> stays Menunggu Pembayaran (NOT paid yet)
        $this->actingAs($penyewa)
            ->post("/booking/{$booking->id}/cod")
            ->assertRedirect(route('booking.show', $booking));

        $booking->refresh();
        $this->assertSame(Booking::STATUS_MENUNGGU_PEMBAYARAN, $booking->status);
        $this->assertNotNull($booking->pembayaran);
        $this->assertSame('cod', $booking->pembayaran->metode_pembayaran);
        $this->assertSame('cod', $booking->pembayaran->payment_type);
        $this->assertSame(Pembayaran::STATUS_PENDING, $booking->pembayaran->status_verifikasi);

        // 2. Mitra confirms cash receipt -> becomes Dikonfirmasi / Valid
        $this->actingAs($mitra)
            ->post("/booking/{$booking->id}/cod/confirm")
            ->assertRedirect();

        $booking->refresh();
        $booking->pembayaran->refresh();

        $this->assertSame(Booking::STATUS_DIKONFIRMASI, $booking->status);
        $this->assertSame(Pembayaran::STATUS_VALID, $booking->pembayaran->status_verifikasi);
        $this->assertSame('settlement', $booking->pembayaran->transaction_status);
        $this->assertSame($mitra->id, $booking->pembayaran->verified_by);
    }

    public function test_optional_proof_upload_preserves_settled_midtrans_status(): void
    {
        Http::fake([
            'https://test-project.supabase.co/storage/v1/object/*' => Http::response(['Key' => 'obike-images/bukti-pembayaran/test.jpg'], 200),
        ]);

        [, $penyewa, , $booking] = $this->createBookingFixture();

        $booking->update(['status' => Booking::STATUS_DIKONFIRMASI]);
        Pembayaran::create([
            'booking_id' => $booking->id,
            'user_id' => $penyewa->id,
            'metode_pembayaran' => 'Midtrans (qris)',
            'payment_type' => 'qris',
            'nominal' => 46000,
            'status_verifikasi' => Pembayaran::STATUS_VALID,
            'transaction_status' => 'settlement',
        ]);

        $file = UploadedFile::fake()->image('struk-qris.jpg', 600, 800);

        $this->actingAs($penyewa)
            ->post("/booking/{$booking->id}/pembayaran/proof", [
                'bukti_transfer' => $file,
            ])
            ->assertRedirect(route('booking.show', $booking));

        $booking->refresh();
        $booking->pembayaran->refresh();

        // Status must remain Dikonfirmasi & Valid while storing the optional proof on Supabase Storage
        $this->assertSame(Booking::STATUS_DIKONFIRMASI, $booking->status);
        $this->assertSame(Pembayaran::STATUS_VALID, $booking->pembayaran->status_verifikasi);
        $this->assertNotNull($booking->pembayaran->bukti_transfer);
        $this->assertStringStartsWith(
            'https://test-project.supabase.co/storage/v1/object/public/obike-images/bukti-pembayaran/',
            $booking->pembayaran->bukti_transfer
        );
        $this->assertSame($booking->pembayaran->bukti_transfer, $booking->pembayaran->bukti_url);
        Http::assertSent(fn ($request) => $request->method() === 'POST'
            && str_starts_with($request->url(), 'https://test-project.supabase.co/storage/v1/object/obike-images/bukti-pembayaran/')
        );
    }
}
