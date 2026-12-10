<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('sepedas')) {
            Schema::create('sepedas', function (Blueprint $table) {
                $table->id();
                $table->foreignId('mitra_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('kode_unit')->unique();
                $table->string('nama_sepeda');
                $table->enum('jenis', ['City Bike', 'Mountain Bike (MTB)', 'Road Bike', 'Sepeda Listrik', 'Sepeda Lipat']);
                $table->text('spesifikasi')->nullable();
                $table->unsignedInteger('tarif_per_jam');
                $table->string('lokasi_rental')->default('Titik Kampus Utama');
                $table->string('foto_url')->nullable();
                $table->enum('status', ['tersedia', 'dibooking', 'tidak_tersedia'])->default('tersedia');
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('sepedas');
    }
};