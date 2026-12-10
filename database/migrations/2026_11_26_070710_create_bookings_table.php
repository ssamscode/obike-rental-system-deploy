<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('booking', function (Blueprint $table) {
            $table->id();
            $table->string('kode_booking')->unique();
            $table->foreignId('penyewa_id')->constrained('users')->onDelete('cascade');
            $table->foreignId('sepeda_id')->constrained('sepedas')->onDelete('cascade');
            $table->date('tanggal_sewa');
            $table->time('jam_mulai');
            $table->integer('durasi_jam');
            $table->time('jam_selesai');
            $table->decimal('biaya_sewa', 10, 2);
            $table->decimal('service_fee', 10, 2)->default(2000.00);
            $table->decimal('total_bayar', 10, 2);
            $table->enum('status', [
                'Menunggu Pembayaran',
                'Menunggu Verifikasi',
                'Dikonfirmasi',
                'Selesai',
                'Dibatalkan'
            ])->default('Menunggu Pembayaran');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('booking');
    }
};
