<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Sepeda extends Model
{
    use HasFactory;

    public const JENIS_OPTIONS = [
        'City Bike',
        'Mountain Bike (MTB)',
        'Road Bike',
        'Sepeda Listrik',
        'Sepeda Lipat',
    ];

    protected $table = 'sepedas';

    protected $fillable = [
        'mitra_id',
        'kode_unit',
        'nama_sepeda',
        'jenis',
        'merk',
        'spesifikasi',
        'spesifikasi_detail',
        'deskripsi',
        'tarif_per_jam',
        'min_durasi_jam',
        'max_durasi_jam',
        'lokasi_rental',
        'lokasi_parkir',
        'alamat_lengkap',
        'latitude',
        'longitude',
        'foto_url',
        'gambar_path',
        'status',
    ];

    protected $appends = [
        'is_available',
        'status_label',
        'display_foto_url',
        'google_maps_url',
    ];

    protected function casts(): array
    {
        return [
            'tarif_per_jam' => 'integer',
            'min_durasi_jam' => 'integer',
            'max_durasi_jam' => 'integer',
            'spesifikasi_detail' => 'array',
            'latitude' => 'float',
            'longitude' => 'float',
        ];
    }

    public function mitra(): BelongsTo
    {
        return $this->belongsTo(User::class, 'mitra_id');
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'sepeda_id');
    }

    public function getIsAvailableAttribute(): bool
    {
        return $this->status === 'tersedia';
    }

    public function getStatusLabelAttribute(): string
    {
        return match ($this->status) {
            'tersedia' => 'Tersedia',
            'dibooking' => 'Sudah Dibooking',
            'tidak_tersedia' => 'Maintenance / Tidak Tersedia',
            default => 'Tidak Tersedia',
        };
    }

    public function getDisplayFotoUrlAttribute(): ?string
    {
        $fotoUrl = is_string($this->foto_url) ? trim($this->foto_url) : '';
        if ($fotoUrl !== '') {
            if (
                str_starts_with($fotoUrl, 'http://')
                || str_starts_with($fotoUrl, 'https://')
                || str_starts_with($fotoUrl, '/')
            ) {
                return $fotoUrl;
            }

            return asset('storage/' . ltrim($fotoUrl, '/'));
        }

        $gambarPath = is_string($this->gambar_path) ? trim($this->gambar_path) : '';
        if ($gambarPath !== '') {
            if (
                str_starts_with($gambarPath, 'http://')
                || str_starts_with($gambarPath, 'https://')
                || str_starts_with($gambarPath, '/')
            ) {
                return $gambarPath;
            }

            return asset('storage/' . ltrim($gambarPath, '/'));
        }

        return null;
    }

    public function getGoogleMapsUrlAttribute(): ?string
    {
        if ($this->latitude === null || $this->longitude === null) {
            return null;
        }

        return sprintf(
            'https://www.google.com/maps/dir/?api=1&destination=%s,%s',
            $this->latitude,
            $this->longitude
        );
    }
}
