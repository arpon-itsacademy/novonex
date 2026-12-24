<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class LegacyWooOrder extends Model
{
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_PROCESSING = 'processing';
    public const STATUS_ON_HOLD = 'on-hold';
    public const STATUS_PENDING = 'pending';
    public const STATUS_CANCELLED = 'cancelled';
    public const STATUS_REFUNDED = 'refunded';
    public const STATUS_FAILED = 'failed';

    public const PAYMENT_PAID = 'paid';
    public const PAYMENT_PENDING = 'pending';
    public const PAYMENT_CANCELLED = 'cancelled';
    public const PAYMENT_REFUNDED = 'refunded';
    public const PAYMENT_FAILED = 'failed';

    protected $table = 'legacy_woo_orders';

    protected $fillable = [
        'source_site',
        'wc_order_id',
        'order_number',
        'status',
        'payment_status',
        'customer_id',
        'customer_name',
        'customer_email',
        'customer_phone',
        'sender_phone',
        'currency',
        'subtotal',
        'discount_total',
        'total',
        'payment_method',
        'payment_method_title',
        'transaction_id',
        'coupon_codes',
        'items_count',
        'items_summary',
        'items',
        'customer_note',
        'meta',
        'ordered_at',
        'paid_at',
        'completed_at',
    ];

    protected $casts = [
        'wc_order_id' => 'integer',
        'customer_id' => 'integer',
        'subtotal' => 'float',
        'discount_total' => 'float',
        'total' => 'float',
        'items_count' => 'integer',
        'items' => 'array',
        'meta' => 'array',
        'ordered_at' => 'datetime',
        'paid_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    public static function ensureTableExists(): void
    {
        if (! Schema::hasTable('legacy_woo_orders')) {
            try {
                Schema::create('legacy_woo_orders', function (Blueprint $table) {
                    $table->id();
                    $table->string('source_site', 120)->default('beta.novonex.tech')->index();
                    $table->unsignedBigInteger('wc_order_id');
                    $table->string('order_number', 64)->index();
                    $table->string('status', 40)->default('completed')->index();
                    $table->string('payment_status', 40)->default('paid')->index();
                    $table->unsignedBigInteger('customer_id')->nullable();
                    $table->string('customer_name', 255)->nullable();
                    $table->string('customer_email', 255)->nullable()->index();
                    $table->string('customer_phone', 60)->nullable()->index();
                    $table->string('sender_phone', 60)->nullable();
                    $table->string('currency', 10)->default('BDT');
                    $table->decimal('subtotal', 12, 2)->default(0);
                    $table->decimal('discount_total', 12, 2)->default(0);
                    $table->decimal('total', 12, 2)->default(0);
                    $table->string('payment_method', 100)->nullable()->index();
                    $table->string('payment_method_title', 255)->nullable();
                    $table->string('transaction_id', 191)->nullable()->index();
                    $table->string('coupon_codes', 255)->nullable();
                    $table->unsignedInteger('items_count')->default(0);
                    $table->text('items_summary')->nullable();
                    $table->json('items')->nullable();
                    $table->text('customer_note')->nullable();
                    $table->json('meta')->nullable();
                    $table->timestamp('ordered_at')->nullable()->index();
                    $table->timestamp('paid_at')->nullable();
                    $table->timestamp('completed_at')->nullable();
                    $table->timestamps();

                    $table->unique(['source_site', 'wc_order_id'], 'legacy_woo_source_order_unique');
                });
            } catch (\Throwable $e) {
                // Table already created concurrently
            }
        }
    }

    public function scopePaid($query)
    {
        return $query->where('payment_status', self::PAYMENT_PAID);
    }

    public function scopeSource($query, string $site)
    {
        return $query->where('source_site', $site);
    }

    /**
     * Normalize a course or WooCommerce product title into a canonical matching key
     * so equivalent titles across old WooCommerce sites and live nexcourses.com merge cleanly
     * (e.g. "Computer Architecture (Nex – 5265)" === "Computer Architecture (Nex - 5265)").
     */
    public static function normalizeCourseKey(?string $title): string
    {
        $s = html_entity_decode((string) ($title ?? ''), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $s = mb_strtolower($s, 'UTF-8');
        // Remove "(archived)" suffix if appended
        $s = preg_replace('/\s*\(archived\)\s*$/u', '', $s) ?? $s;
        // Normalize en-dash / em-dash / minus to ASCII hyphen
        $s = str_replace(["\u{2013}", "\u{2014}", "\u{2212}"], '-', $s);
        // Normalize ampersand to "and"
        $s = str_replace('&', ' and ', $s);
        // Collapse spaces around hyphens (e.g. "nex - 5265" -> "nex-5265")
        $s = preg_replace('/\s*-\s*/u', '-', $s) ?? $s;
        // Keep only letters, digits, hyphens, and spaces
        $s = preg_replace('/[^a-z0-9\-\s]+/u', ' ', $s) ?? $s;
        $s = preg_replace('/\s+/u', ' ', trim($s)) ?? trim($s);

        return $s;
    }

    /**
     * Normalize either an exported legacy order record OR a raw WooCommerce REST API v3 order payload
     * into a database-ready array for safe idempotent upsert().
     *
     * @param  array<string, mixed>  $row
     * @return array<string, mixed>|null
     */
    public static function normalizeForUpsert(array $row, string $defaultSource = 'beta.novonex.tech'): ?array
    {
        $wcOrderId = (int) ($row['wc_order_id'] ?? $row['id'] ?? 0);
        if ($wcOrderId <= 0) {
            return null;
        }

        $sourceSite = trim((string) ($row['source_site'] ?? $defaultSource));
        if ($sourceSite === '') {
            $sourceSite = $defaultSource;
        }

        $rawStatus = strtolower(trim((string) ($row['status'] ?? 'completed')));
        $paymentStatus = strtolower(trim((string) ($row['payment_status'] ?? '')));
        if ($paymentStatus === '') {
            $paymentStatus = match ($rawStatus) {
                'completed' => self::PAYMENT_PAID,
                'processing', 'on-hold', 'pending' => self::PAYMENT_PENDING,
                'refunded' => self::PAYMENT_REFUNDED,
                'cancelled' => self::PAYMENT_CANCELLED,
                default => self::PAYMENT_FAILED,
            };
        }

        $total = round((float) ($row['total'] ?? 0), 2);
        $discountTotal = round((float) ($row['discount_total'] ?? 0), 2);

        // Extract line items from either normalized `items` or raw Woo `line_items`
        $rawItems = $row['items'] ?? $row['line_items'] ?? [];
        $items = [];
        $computedSubtotal = 0.0;

        if (is_array($rawItems)) {
            foreach ($rawItems as $it) {
                if (! is_array($it)) {
                    continue;
                }
                $itemSub = round((float) ($it['subtotal'] ?? $it['price'] ?? 0), 2);
                $itemTotal = round((float) ($it['total'] ?? $itemSub), 2);
                $computedSubtotal += $itemSub;
                $items[] = [
                    'product_id' => isset($it['product_id']) ? (int) $it['product_id'] : null,
                    'name' => html_entity_decode((string) ($it['name'] ?? ''), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
                    'quantity' => max(1, (int) ($it['quantity'] ?? 1)),
                    'subtotal' => $itemSub,
                    'total' => $itemTotal,
                ];
            }
        }

        $subtotal = isset($row['subtotal'])
            ? round((float) $row['subtotal'], 2)
            : ($computedSubtotal > 0 ? round($computedSubtotal, 2) : round($total + $discountTotal, 2));

        // Billing / customer info
        $billing = is_array($row['billing'] ?? null) ? $row['billing'] : [];
        $email = trim((string) ($row['customer_email'] ?? $billing['email'] ?? ''));
        $phone = trim((string) ($row['customer_phone'] ?? $billing['phone'] ?? ''));
        $name = trim((string) ($row['customer_name'] ?? trim(((string) ($billing['first_name'] ?? '')) . ' ' . ((string) ($billing['last_name'] ?? '')))));

        if ($name === '') {
            if ($email !== '' && str_contains($email, '@')) {
                $name = explode('@', $email)[0];
            } elseif ($phone !== '') {
                $name = $phone;
            } else {
                $custId = $row['customer_id'] ?? $wcOrderId;
                $name = "Customer #{$custId}";
            }
        }

        // Coupons
        $couponCodes = $row['coupon_codes'] ?? null;
        if ($couponCodes === null && is_array($row['coupon_lines'] ?? null)) {
            $codes = array_values(array_filter(array_map(
                fn ($c) => is_array($c) ? trim((string) ($c['code'] ?? '')) : '',
                $row['coupon_lines']
            )));
            $couponCodes = count($codes) > 0 ? implode(', ', $codes) : null;
        }

        $paymentMethod = trim((string) ($row['payment_method'] ?? ''));
        if ($paymentMethod === '') {
            $paymentMethod = $total <= 0 ? 'free' : 'unknown';
        }

        $paymentMethodTitle = isset($row['payment_method_title']) && trim((string) $row['payment_method_title']) !== ''
            ? html_entity_decode(trim((string) $row['payment_method_title']), ENT_QUOTES | ENT_HTML5, 'UTF-8')
            : null;

        $orderNumber = trim((string) ($row['order_number'] ?? ''));
        if ($orderNumber === '') {
            $rawNumber = trim((string) ($row['number'] ?? $wcOrderId));
            $orderNumber = str_starts_with(strtoupper($rawNumber), 'WC-') ? $rawNumber : "WC-{$rawNumber}";
        }

        $itemsSummary = isset($row['items_summary']) && trim((string) $row['items_summary']) !== ''
            ? trim((string) $row['items_summary'])
            : (count($items) > 0 ? implode(', ', array_map(fn ($i) => $i['name'], $items)) : null);

        $orderedAt = self::parseTimestamp($row['ordered_at'] ?? $row['date_created'] ?? null);
        $paidAt = self::parseTimestamp($row['paid_at'] ?? $row['date_paid'] ?? null);
        $completedAt = self::parseTimestamp($row['completed_at'] ?? $row['date_completed'] ?? null);

        $meta = is_array($row['meta'] ?? null) ? $row['meta'] : null;
        $now = now()->format('Y-m-d H:i:s');

        return [
            'source_site' => mb_substr($sourceSite, 0, 120),
            'wc_order_id' => $wcOrderId,
            'order_number' => mb_substr($orderNumber, 0, 64),
            'status' => mb_substr($rawStatus, 0, 40),
            'payment_status' => mb_substr($paymentStatus, 0, 40),
            'customer_id' => ! empty($row['customer_id']) ? (int) $row['customer_id'] : null,
            'customer_name' => mb_substr($name, 0, 255),
            'customer_email' => $email !== '' ? mb_substr($email, 0, 255) : null,
            'customer_phone' => $phone !== '' ? mb_substr($phone, 0, 60) : null,
            'sender_phone' => ! empty($row['sender_phone']) ? mb_substr(trim((string) $row['sender_phone']), 0, 60) : null,
            'currency' => mb_substr(strtoupper(trim((string) ($row['currency'] ?? 'BDT'))), 0, 10),
            'subtotal' => $subtotal,
            'discount_total' => $discountTotal,
            'total' => $total,
            'payment_method' => mb_substr($paymentMethod, 0, 100),
            'payment_method_title' => $paymentMethodTitle !== null ? mb_substr($paymentMethodTitle, 0, 255) : null,
            'transaction_id' => ! empty($row['transaction_id']) ? mb_substr(trim((string) $row['transaction_id']), 0, 191) : null,
            'coupon_codes' => $couponCodes !== null ? mb_substr((string) $couponCodes, 0, 255) : null,
            'items_count' => count($items) > 0 ? count($items) : (int) ($row['items_count'] ?? 0),
            'items_summary' => $itemsSummary !== null ? mb_substr($itemsSummary, 0, 1000) : null,
            'items' => count($items) > 0 ? json_encode($items, JSON_UNESCAPED_UNICODE) : null,
            'customer_note' => ! empty($row['customer_note']) ? mb_substr(trim((string) $row['customer_note']), 0, 1000) : null,
            'meta' => $meta !== null ? json_encode($meta, JSON_UNESCAPED_UNICODE) : null,
            'ordered_at' => $orderedAt,
            'paid_at' => $paidAt,
            'completed_at' => $completedAt,
            'created_at' => $orderedAt ?? $now,
            'updated_at' => $now,
        ];
    }

    protected static function parseTimestamp(mixed $value): ?string
    {
        if (empty($value) || ! is_string($value)) {
            return null;
        }

        try {
            return Carbon::parse($value)->format('Y-m-d H:i:s');
        } catch (\Throwable $e) {
            return null;
        }
    }
}
