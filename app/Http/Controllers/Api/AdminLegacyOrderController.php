<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\LegacyWooOrder;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AdminLegacyOrderController extends Controller
{
    public function __construct()
    {
        LegacyWooOrder::ensureTableExists();
    }

    /**
     * List imported WooCommerce legacy orders with search, filters, pagination, and accounting summary.
     */
    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Only administrators can access legacy revenue data.');

        LegacyWooOrder::ensureTableExists();

        $query = $this->buildFilteredQuery($request);

        // Filtered totals (for the active filter criteria)
        $filteredCount = (clone $query)->count();
        $filteredCompletedRevenue = (float) (clone $query)
            ->where('payment_status', LegacyWooOrder::PAYMENT_PAID)
            ->sum('total');

        // Sorting
        $sort = $request->input('sort', 'latest');
        match ($sort) {
            'oldest' => $query->orderBy('ordered_at', 'asc')->orderBy('wc_order_id', 'asc'),
            'highest_amount' => $query->orderBy('total', 'desc')->orderBy('wc_order_id', 'desc'),
            'lowest_amount' => $query->orderBy('total', 'asc')->orderBy('wc_order_id', 'desc'),
            default => $query->orderBy('ordered_at', 'desc')->orderBy('wc_order_id', 'desc'),
        };

        $perPage = min(max($request->integer('per_page', 15), 5), 100);
        $orders = $query->paginate($perPage);

        // Global accounting summary across all imported WooCommerce orders
        $summary = $this->computeSummary();
        $summary['filtered_count'] = $filteredCount;
        $summary['filtered_completed_revenue'] = round($filteredCompletedRevenue, 2);

        $response = $orders->toArray();
        $response['summary'] = $summary;

        return response()->json($response);
    }

    /**
     * Get summary statistics for imported WooCommerce orders.
     */
    public function summary(Request $request): JsonResponse
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Only administrators can access legacy revenue data.');

        LegacyWooOrder::ensureTableExists();

        return response()->json($this->computeSummary());
    }

    /**
     * Import WooCommerce orders safely into the isolated `legacy_woo_orders` table.
     * Supports either a JSON/JSON.gz file upload OR a JSON array payload (`orders`) for chunked browser uploads.
     * Never touches live `users`, `courses`, `orders`, `payments`, or `enrollments`.
     */
    public function import(Request $request): JsonResponse
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Only administrators can import legacy revenue data.');

        LegacyWooOrder::ensureTableExists();

        $sourceSite = trim((string) $request->input('source_site', 'beta.novonex.tech'));
        if ($sourceSite === '') {
            $sourceSite = 'beta.novonex.tech';
        }

        $rawOrders = null;

        if ($request->hasFile('file')) {
            $request->validate([
                'file' => ['required', 'file', 'max:25600'],
            ]);

            $file = $request->file('file');
            $content = file_get_contents($file->getRealPath());
            if ($content === false) {
                return response()->json(['message' => 'Failed to read uploaded file.'], 422);
            }

            // Decompress if gzipped (.gz)
            if (str_starts_with($content, "\x1f\x8b")) {
                $decodedGz = @gzdecode($content);
                if ($decodedGz === false) {
                    return response()->json(['message' => 'Invalid gzip archive uploaded.'], 422);
                }
                $content = $decodedGz;
            }

            $decoded = json_decode($content, true);
            if (! is_array($decoded)) {
                return response()->json(['message' => 'Invalid JSON format. Please upload a valid WooCommerce orders JSON export.'], 422);
            }

            if (isset($decoded['source_site']) && is_string($decoded['source_site']) && trim($decoded['source_site']) !== '') {
                $sourceSite = trim($decoded['source_site']);
            }

            $rawOrders = isset($decoded['orders']) && is_array($decoded['orders'])
                ? $decoded['orders']
                : $decoded;
        } else {
            $validated = $request->validate([
                'orders' => ['required', 'array', 'min:1', 'max:1000'],
                'source_site' => ['nullable', 'string', 'max:120'],
            ]);
            $rawOrders = $validated['orders'];
        }

        if (! is_array($rawOrders) || count($rawOrders) === 0) {
            return response()->json([
                'message' => 'No orders found in the uploaded payload.',
            ], 422);
        }

        $prepared = [];
        $skipped = 0;

        foreach ($rawOrders as $row) {
            if (! is_array($row)) {
                $skipped++;
                continue;
            }
            $normalized = LegacyWooOrder::normalizeForUpsert($row, $sourceSite);
            if ($normalized === null) {
                $skipped++;
                continue;
            }
            $prepared[$normalized['source_site'] . ':' . $normalized['wc_order_id']] = $normalized;
        }

        $rows = array_values($prepared);
        if (count($rows) === 0) {
            return response()->json([
                'message' => 'No valid WooCommerce order records found to import.',
                'skipped' => $skipped,
            ], 422);
        }

        $updateColumns = [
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
            'updated_at',
        ];

        $processedCount = 0;
        DB::transaction(function () use ($rows, $updateColumns, &$processedCount) {
            foreach (array_chunk($rows, 200) as $chunk) {
                LegacyWooOrder::upsert(
                    $chunk,
                    ['source_site', 'wc_order_id'],
                    $updateColumns
                );
                $processedCount += count($chunk);
            }
        });

        try {
            AuditLog::log('legacy_woo_orders_imported', 'LegacyWooOrder', null, null, [
                'source_site' => $sourceSite,
                'processed_count' => $processedCount,
                'skipped_count' => $skipped,
                'imported_by' => auth()->id(),
            ]);
        } catch (\Throwable $e) {
            // Non-blocking audit log
        }

        return response()->json([
            'message' => "{$processedCount} WooCommerce order(s) synced successfully.",
            'processed_count' => $processedCount,
            'skipped_count' => $skipped,
            'summary' => $this->computeSummary(),
        ]);
    }

    /**
     * Export filtered (or all) WooCommerce legacy orders as a UTF-8 Excel-friendly CSV file.
     */
    public function exportCsv(Request $request): StreamedResponse
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Only administrators can export legacy revenue data.');

        LegacyWooOrder::ensureTableExists();

        $query = $this->buildFilteredQuery($request)
            ->orderBy('ordered_at', 'desc')
            ->orderBy('wc_order_id', 'desc');

        $filename = 'beta-novonex-woocommerce-orders-' . date('Y-m-d') . '.csv';

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            // UTF-8 BOM for clean Excel rendering of Bengali text
            fwrite($out, "\xEF\xBB\xBF");

            fputcsv($out, [
                'Order Number',
                'WC Order ID',
                'Source Site',
                'Order Date',
                'Woo Status',
                'Payment Status',
                'Customer Name',
                'Customer Phone',
                'Customer Email',
                'Products / Items',
                'Subtotal (BDT)',
                'Discount (BDT)',
                'Total Paid (BDT)',
                'Payment Method',
                'Payment Gateway Title',
                'Transaction ID',
                'Coupon Codes',
                'Notes',
            ]);

            $query->chunk(500, function ($rows) use ($out) {
                foreach ($rows as $row) {
                    fputcsv($out, [
                        $row->order_number,
                        $row->wc_order_id,
                        $row->source_site,
                        $row->ordered_at ? $row->ordered_at->format('Y-m-d H:i:s') : '',
                        $row->status,
                        $row->payment_status,
                        $this->sanitizeCsvCell($row->customer_name),
                        $this->sanitizeCsvCell($row->customer_phone),
                        $this->sanitizeCsvCell($row->customer_email),
                        $this->sanitizeCsvCell($row->items_summary),
                        number_format((float) $row->subtotal, 2, '.', ''),
                        number_format((float) $row->discount_total, 2, '.', ''),
                        number_format((float) $row->total, 2, '.', ''),
                        $row->payment_method,
                        $this->sanitizeCsvCell($row->payment_method_title),
                        $this->sanitizeCsvCell($row->transaction_id),
                        $this->sanitizeCsvCell($row->coupon_codes),
                        $this->sanitizeCsvCell($row->customer_note),
                    ]);
                }
            });

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    protected function buildFilteredQuery(Request $request)
    {
        $query = LegacyWooOrder::query();

        if ($request->filled('source_site')) {
            $query->where('source_site', $request->input('source_site'));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('payment_status')) {
            $query->where('payment_status', $request->input('payment_status'));
        }

        if ($request->filled('payment_method')) {
            $query->where('payment_method', $request->input('payment_method'));
        }

        $amountType = $request->input('amount_type');
        if ($amountType === 'paid_only') {
            $query->where('total', '>', 0);
        } elseif ($amountType === 'free_only') {
            $query->where('total', '<=', 0);
        }

        if ($request->filled('from_date')) {
            try {
                $from = Carbon::parse($request->input('from_date'))->startOfDay();
                $query->where('ordered_at', '>=', $from);
            } catch (\Throwable $e) {
                // Ignore invalid date
            }
        }

        if ($request->filled('to_date')) {
            try {
                $to = Carbon::parse($request->input('to_date'))->endOfDay();
                $query->where('ordered_at', '<=', $to);
            } catch (\Throwable $e) {
                // Ignore invalid date
            }
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('order_number', 'like', "%{$search}%")
                    ->orWhere('customer_name', 'like', "%{$search}%")
                    ->orWhere('customer_email', 'like', "%{$search}%")
                    ->orWhere('customer_phone', 'like', "%{$search}%")
                    ->orWhere('transaction_id', 'like', "%{$search}%")
                    ->orWhere('items_summary', 'like', "%{$search}%")
                    ->orWhere('coupon_codes', 'like', "%{$search}%")
                    ->orWhere('payment_method', 'like', "%{$search}%");

                if (ctype_digit($search)) {
                    $q->orWhere('wc_order_id', (int) $search);
                }
            });
        }

        return $query;
    }

    /**
     * @return array<string, mixed>
     */
    protected function computeSummary(): array
    {
        $totalOrders = LegacyWooOrder::count();
        $completedOrders = LegacyWooOrder::where('status', LegacyWooOrder::STATUS_COMPLETED)->count();
        $paidCompletedOrders = LegacyWooOrder::where('status', LegacyWooOrder::STATUS_COMPLETED)
            ->where('total', '>', 0)
            ->count();
        $freeCompletedOrders = max(0, $completedOrders - $paidCompletedOrders);
        $completedRevenue = (float) LegacyWooOrder::where('payment_status', LegacyWooOrder::PAYMENT_PAID)->sum('total');

        $onHoldOrders = LegacyWooOrder::where('status', LegacyWooOrder::STATUS_ON_HOLD)->count();
        $onHoldTotal = (float) LegacyWooOrder::where('status', LegacyWooOrder::STATUS_ON_HOLD)->sum('total');

        $processingOrders = LegacyWooOrder::where('status', LegacyWooOrder::STATUS_PROCESSING)->count();
        $cancelledOrders = LegacyWooOrder::where('status', LegacyWooOrder::STATUS_CANCELLED)->count();
        $cancelledTotal = (float) LegacyWooOrder::where('status', LegacyWooOrder::STATUS_CANCELLED)->sum('total');

        $dateBounds = LegacyWooOrder::selectRaw('MIN(ordered_at) as earliest_order_at, MAX(ordered_at) as latest_order_at')->first();

        $methodBreakdown = LegacyWooOrder::where('payment_status', LegacyWooOrder::PAYMENT_PAID)
            ->select('payment_method')
            ->selectRaw('COUNT(*) as orders_count')
            ->selectRaw('COALESCE(SUM(total), 0) as revenue')
            ->groupBy('payment_method')
            ->orderByDesc('revenue')
            ->get()
            ->map(fn ($row) => [
                'method' => $row->payment_method ?: 'free',
                'orders_count' => (int) $row->orders_count,
                'revenue' => round((float) $row->revenue, 2),
            ])
            ->values();

        return [
            'total_orders' => $totalOrders,
            'completed_orders' => $completedOrders,
            'paid_completed_orders' => $paidCompletedOrders,
            'free_completed_orders' => $freeCompletedOrders,
            'completed_revenue' => round($completedRevenue, 2),
            'on_hold_orders' => $onHoldOrders,
            'on_hold_total' => round($onHoldTotal, 2),
            'processing_orders' => $processingOrders,
            'cancelled_orders' => $cancelledOrders,
            'cancelled_total' => round($cancelledTotal, 2),
            'earliest_order_at' => $dateBounds?->earliest_order_at,
            'latest_order_at' => $dateBounds?->latest_order_at,
            'payment_methods' => $methodBreakdown,
        ];
    }

    protected function sanitizeCsvCell(?string $val): string
    {
        $val = (string) ($val ?? '');
        if ($val !== '' && in_array($val[0], ['=', '@'], true)) {
            return "'" . $val;
        }
        return $val;
    }
}
