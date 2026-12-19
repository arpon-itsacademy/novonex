<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

class Enrollment extends Model
{
    public const STATUS_ACTIVE = 'active';
    public const STATUS_SUSPENDED = 'suspended';
    public const STATUS_EXPIRED = 'expired';

    protected $fillable = [
        'user_id',
        'course_id',
        'order_id',
        'has_nexpilot',
        'nexpilot_id',
        'status',
        'access_key',
        'enrolled_at',
        'expires_at',
    ];

    protected $casts = [
        'has_nexpilot' => 'boolean',
        'enrolled_at' => 'datetime',
        'expires_at' => 'datetime',
    ];

    protected static function boot()
    {
        parent::boot();

        static::creating(function ($enrollment) {
            if (empty($enrollment->access_key)) {
                $enrollment->access_key = self::generateUniqueAccessKey();
            }

            if ($enrollment->enrolled_at === null) {
                $enrollment->enrolled_at = now();
            }

            if ($enrollment->expires_at === null && $enrollment->course_id) {
                $course = $enrollment->relationLoaded('course')
                    ? $enrollment->course
                    : Course::find($enrollment->course_id);

                if ($course && $course->access_duration_days && (int) $course->access_duration_days > 0) {
                    $enrollment->expires_at = Carbon::parse($enrollment->enrolled_at)
                        ->addDays((int) $course->access_duration_days);
                }
            }
        });

        static::updating(function ($enrollment) {
            if (
                $enrollment->isDirty('enrolled_at')
                && ! $enrollment->isDirty('expires_at')
                && $enrollment->enrolled_at !== null
                && $enrollment->course_id
            ) {
                $course = $enrollment->relationLoaded('course')
                    ? $enrollment->course
                    : Course::find($enrollment->course_id);

                if ($course && $course->access_duration_days && (int) $course->access_duration_days > 0) {
                    $enrollment->expires_at = Carbon::parse($enrollment->enrolled_at)
                        ->addDays((int) $course->access_duration_days);
                }
            }
        });
    }

    public static function generateUniqueAccessKey(): string
    {
        do {
            $key = 'MN-' . strtoupper(Str::random(4)) . '-' . strtoupper(Str::random(4));
        } while (self::where('access_key', $key)->exists());

        return $key;
    }

    public function getOrGenerateAccessKey(): string
    {
        if (!empty($this->access_key)) {
            return $this->access_key;
        }

        $key = self::generateUniqueAccessKey();
        $this->update(['access_key' => $key]);

        return $key;
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function nexpilot(): BelongsTo
    {
        return $this->belongsTo(NexPilot::class, 'nexpilot_id');
    }

    public function getEffectiveExpiresAt(): ?Carbon
    {
        if ($this->expires_at !== null) {
            return $this->expires_at;
        }

        $course = $this->relationLoaded('course') ? $this->course : $this->course()->first();
        if ($course && $course->access_duration_days && (int) $course->access_duration_days > 0) {
            $base = $this->enrolled_at ?? $this->created_at;
            return $base ? Carbon::parse($base)->addDays((int) $course->access_duration_days) : null;
        }

        return null;
    }

    public function isActive(): bool
    {
        $effectiveExpiry = $this->getEffectiveExpiresAt();

        return $this->status === self::STATUS_ACTIVE &&
            ($effectiveExpiry === null || $effectiveExpiry->isFuture());
    }
}
