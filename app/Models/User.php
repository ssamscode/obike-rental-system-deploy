<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use HasFactory, Notifiable;

    protected $table = 'users';

    protected $fillable = [
        'name',
        'email',
        'password',
        'no_hp',
        'role',
        'is_active',
        'is_verified_mitra',
        'nama_rental',
        'alamat_lokasi',
        'alamat_mitra',
        'latitude',
        'longitude',
        'rekening_mitra',
        'avatar_path',
    ];

    protected $appends = [
        'avatar_url',
        'google_maps_url',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'is_verified_mitra' => 'boolean',
            'latitude' => 'float',
            'longitude' => 'float',
        ];
    }

    // Relasi: Satu Mitra memiliki banyak Sepeda
    public function sepeda()
    {
        return $this->hasMany(Sepeda::class, 'mitra_id');
    }

    // Relasi: Satu Penyewa memiliki banyak Booking
    public function booking()
    {
        return $this->hasMany(Booking::class, 'penyewa_id');
    }

    public function bookings()
    {
        return $this->hasMany(Booking::class, 'penyewa_id');
    }

    public function getAvatarUrlAttribute(): ?string
    {
        $avatarPath = is_string($this->avatar_path) ? trim($this->avatar_path) : '';
        if ($avatarPath === '') {
            return null;
        }

        if (
            str_starts_with($avatarPath, 'http://')
            || str_starts_with($avatarPath, 'https://')
            || str_starts_with($avatarPath, '/')
        ) {
            return $avatarPath;
        }

        return asset('storage/' . ltrim($avatarPath, '/'));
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
