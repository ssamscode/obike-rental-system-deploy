<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Pembayaran extends Model
{
    use HasFactory;

    public const STATUS_PENDING = 'Pending';

    public const STATUS_VALID = 'Valid';

    public const STATUS_DITOLAK = 'Ditolak';

    protected $table = 'pembayaran';

    protected $fillable = [
        'booking_id',
        'midtrans_order_id',
        'snap_token',
        'user_id',
        'metode_pembayaran',
        'payment_type',
        'bukti_transfer',
        'catatan_pelanggan',
        'nominal',
        'status_verifikasi',
        'transaction_status',
        'alasan_penolakan',
        'verified_by',
        'verified_at',
        'raw_response',
        'waktu_upload',
    ];

    protected $appends = [
        'bukti_url',
    ];

    protected function casts(): array
    {
        return [
            'nominal' => 'integer',
            'waktu_upload' => 'datetime',
            'verified_at' => 'datetime',
            'raw_response' => 'array',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class, 'booking_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function getBuktiUrlAttribute(): ?string
    {
        $bukti = is_string($this->bukti_transfer) ? trim($this->bukti_transfer) : '';
        if ($bukti === '') {
            return null;
        }

        if (
            str_starts_with($bukti, 'http://')
            || str_starts_with($bukti, 'https://')
            || str_starts_with($bukti, '/')
        ) {
            return $bukti;
        }

        return asset('storage/' . ltrim($bukti, '/'));
    }
}
