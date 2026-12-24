<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\CourseBundle;
use App\Models\LegacyWooOrder;
use App\Models\Order;
use App\Services\OrderRevenueAllocator;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AdminTeacherEarningsController extends Controller
{
    /**
     * List all searchable Courses (automatically combined with matching old-site WooCommerce orders),
     * Bundles, and unmatched Legacy WooCommerce Products with revenue & sales counts.
     */
    public function targets(Request $request): JsonResponse
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Only administrators can access earnings data.');

        $search = strtolower(trim((string) $request->input('search', '')));

        // 1. Pre-aggregate live course & bundle revenue proportionally using OrderRevenueAllocator
        $courseStats = [];
        $bundleStats = [];

        $paidOrders = Order::paid()
            ->with('items:id,order_id,course_id,price')
            ->get([
                'id',
                'course_id',
                'bundle_id',
                'original_price',
                'final_amount',
                'has_nexpilot',
                'nexpilot_price',
            ]);

        foreach ($paidOrders as $order) {
            $alloc = OrderRevenueAllocator::allocate($order);

            if (! empty($order->bundle_id)) {
                $bid = (int) $order->bundle_id;
                if (! isset($bundleStats[$bid])) {
                    $bundleStats[$bid] = ['units_sold' => 0, 'net_revenue' => 0.0];
                }
                $bundleStats[$bid]['units_sold']++;
                $bundleStats[$bid]['net_revenue'] = round($bundleStats[$bid]['net_revenue'] + $alloc['course_net_total'], 2);
            }

            foreach ($alloc['items'] as $ai) {
                $cid = $ai['course_id'];
                if (! isset($courseStats[$cid])) {
                    $courseStats[$cid] = ['units_sold' => 0, 'net_revenue' => 0.0];
                }
                $courseStats[$cid]['units_sold']++;
                $courseStats[$cid]['net_revenue'] = round($courseStats[$cid]['net_revenue'] + $ai['net_share'], 2);
            }
        }

        // 2. Pre-aggregate legacy WooCommerce products keyed by normalized course title
        $legacyByNormKey = [];
        $legacyRawAgg = [];

        try {
            LegacyWooOrder::ensureTableExists();
            if (Schema::hasTable('legacy_woo_orders')) {
                foreach (LegacyWooOrder::paid()->get(['source_site', 'items', 'total']) as $lo) {
                    $items = is_array($lo->items) ? $lo->items : [];
                    if (count($items) === 0) {
                        continue;
                    }
                    $rawTotals = array_map(fn ($it) => max(0.0, (float) ($it['total'] ?? 0)), $items);
                    $rawSubs = array_map(fn ($it) => max(0.0, (float) ($it['subtotal'] ?? 0)), $items);
                    $sumRaw = round(array_sum($rawTotals), 2);
                    $orderTotal = round(max(0.0, (float) $lo->total), 2);

                    $allocated = abs($sumRaw - $orderTotal) > 0.01
                        ? OrderRevenueAllocator::distributeProportional($orderTotal, $sumRaw > 0 ? $rawTotals : $rawSubs)
                        : $rawTotals;

                    foreach ($items as $idx => $it) {
                        $name = trim((string) ($it['name'] ?? ''));
                        if ($name === '') {
                            continue;
                        }
                        $qty = max(1, (int) ($it['quantity'] ?? 1));
                        $net = (float) $allocated[$idx];
                        $normKey = LegacyWooOrder::normalizeCourseKey($name);

                        if (! isset($legacyByNormKey[$normKey])) {
                            $legacyByNormKey[$normKey] = [
                                'units_sold' => 0,
                                'net_revenue' => 0.0,
                                'sources' => [],
                            ];
                        }
                        $legacyByNormKey[$normKey]['units_sold'] += $qty;
                        $legacyByNormKey[$normKey]['net_revenue'] = round($legacyByNormKey[$normKey]['net_revenue'] + $net, 2);
                        $legacyByNormKey[$normKey]['sources'][$lo->source_site ?: 'old-site'] = true;

                        if (! isset($legacyRawAgg[$normKey])) {
                            $legacyRawAgg[$normKey] = [
                                'key' => 'legacy_product:' . $name,
                                'type' => 'legacy_product',
                                'id' => $name,
                                'product_name' => $name,
                                'title' => $name,
                                'price' => round((float) ($it['subtotal'] ?? $it['total'] ?? 0), 2),
                                'regular_price' => round((float) ($it['subtotal'] ?? $it['total'] ?? 0), 2),
                                'status' => 'legacy',
                                'instructors' => [],
                                'units_sold' => 0,
                                'live_units_sold' => 0,
                                'legacy_units_sold' => 0,
                                'net_revenue' => 0.0,
                                'live_net_revenue' => 0.0,
                                'legacy_net_revenue' => 0.0,
                                'has_legacy_orders' => true,
                                'source' => $lo->source_site ?: 'novonex.tech',
                            ];
                        }
                        $legacyRawAgg[$normKey]['units_sold'] += $qty;
                        $legacyRawAgg[$normKey]['legacy_units_sold'] += $qty;
                        $legacyRawAgg[$normKey]['net_revenue'] = round($legacyRawAgg[$normKey]['net_revenue'] + $net, 2);
                        $legacyRawAgg[$normKey]['legacy_net_revenue'] = round($legacyRawAgg[$normKey]['legacy_net_revenue'] + $net, 2);
                    }
                }
            }
        } catch (\Throwable $e) {
            // Non-blocking
        }

        // 3. Live Courses (most recently created first, merged with matching legacy WooCommerce product stats)
        $courses = Course::withTrashed()
            ->with(['instructors:id,name', 'instructor:id,name'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get(['id', 'title', 'slug', 'price', 'sale_price', 'status', 'instructor_id', 'created_at', 'deleted_at']);

        $matchedNormKeys = [];
        $courseTargets = [];

        foreach ($courses as $c) {
            $liveStat = $courseStats[(int) $c->id] ?? ['units_sold' => 0, 'net_revenue' => 0.0];
            $normKey = LegacyWooOrder::normalizeCourseKey($c->title);
            $legacyStat = $legacyByNormKey[$normKey] ?? ['units_sold' => 0, 'net_revenue' => 0.0, 'sources' => []];

            if ($legacyStat['units_sold'] > 0) {
                $matchedNormKeys[$normKey] = true;
            }

            $combinedUnits = $liveStat['units_sold'] + $legacyStat['units_sold'];
            $combinedNet = round($liveStat['net_revenue'] + $legacyStat['net_revenue'], 2);

            // Skip deleted courses that never had any live or legacy sales
            if ($c->trashed() && $combinedUnits === 0) {
                continue;
            }

            $instructorNames = $c->instructors->pluck('name')->filter()->values()->all();
            if ($c->instructor && ! in_array($c->instructor->name, $instructorNames, true)) {
                array_unshift($instructorNames, $c->instructor->name);
            }

            $sourceLabel = $legacyStat['units_sold'] > 0
                ? 'nexcourses.com + ' . implode(', ', array_keys($legacyStat['sources']))
                : 'nexcourses.com';

            $courseTargets[] = [
                'key' => 'course:' . $c->id,
                'type' => 'course',
                'id' => (int) $c->id,
                'title' => $c->trashed() ? ($c->title . ' (Archived)') : $c->title,
                'price' => round((float) ($c->sale_price ?? $c->price ?? 0), 2),
                'regular_price' => round((float) ($c->price ?? 0), 2),
                'status' => $c->trashed() ? 'archived' : $c->status,
                'instructors' => $instructorNames,
                'units_sold' => $combinedUnits,
                'live_units_sold' => $liveStat['units_sold'],
                'legacy_units_sold' => $legacyStat['units_sold'],
                'net_revenue' => $combinedNet,
                'live_net_revenue' => $liveStat['net_revenue'],
                'legacy_net_revenue' => $legacyStat['net_revenue'],
                'has_legacy_orders' => $legacyStat['units_sold'] > 0,
                'source' => $sourceLabel,
                'created_at' => $c->created_at ? $c->created_at->toIso8601String() : null,
            ];
        }

        // 4. Live Course Bundles (most recently created first)
        $bundleTargets = [];
        if (Schema::hasTable('course_bundles')) {
            $bundles = CourseBundle::with(['courses:id,title'])
                ->orderByDesc('created_at')
                ->orderByDesc('id')
                ->get();

            foreach ($bundles as $b) {
                $stat = $bundleStats[(int) $b->id] ?? ['units_sold' => 0, 'net_revenue' => 0.0];
                $bundleTargets[] = [
                    'key' => 'bundle:' . $b->id,
                    'type' => 'bundle',
                    'id' => (int) $b->id,
                    'title' => $b->title,
                    'price' => round((float) ($b->sale_price ?? $b->regular_price ?? 0), 2),
                    'regular_price' => round((float) ($b->regular_price ?? 0), 2),
                    'status' => $b->status,
                    'instructors' => [],
                    'courses_count' => $b->courses->count(),
                    'included_courses' => $b->courses->pluck('title')->values()->all(),
                    'units_sold' => $stat['units_sold'],
                    'live_units_sold' => $stat['units_sold'],
                    'legacy_units_sold' => 0,
                    'net_revenue' => $stat['net_revenue'],
                    'live_net_revenue' => $stat['net_revenue'],
                    'legacy_net_revenue' => 0.0,
                    'has_legacy_orders' => false,
                    'source' => 'nexcourses.com',
                    'created_at' => $b->created_at ? $b->created_at->toIso8601String() : null,
                ];
            }
        }

        // 5. Remaining Legacy WooCommerce Products (that don't already have a matching Live Course)
        $legacyTargets = [];
        foreach ($legacyRawAgg as $normKey => $item) {
            if (isset($matchedNormKeys[$normKey])) {
                continue;
            }
            $legacyTargets[] = $item;
        }
        usort($legacyTargets, fn ($a, $b) => $b['net_revenue'] <=> $a['net_revenue'] ?: strcmp($a['title'], $b['title']));

        // Keep live courses and bundles in recently-created-first order by default
        $all = array_merge($courseTargets, $bundleTargets, $legacyTargets);

        if ($search !== '') {
            $all = array_values(array_filter($all, function ($t) use ($search) {
                $haystack = strtolower($t['title'] . ' ' . implode(' ', $t['instructors'] ?? []) . ' ' . ($t['source'] ?? ''));
                return str_contains($haystack, $search);
            }));
        }

        return response()->json([
            'targets' => $all,
            'counts' => [
                'courses' => count($courseTargets),
                'bundles' => count($bundleTargets),
                'legacy_products' => count($legacyTargets),
            ],
        ]);
    }

    /**
     * Detailed earnings breakdown + student purchase list for a selected Course, Bundle, or Legacy Product.
     */
    public function report(Request $request): JsonResponse
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Only administrators can access earnings data.');

        $report = $this->buildEarningsReport($request);
        if (isset($report['error'])) {
            return response()->json(['message' => $report['error']], $report['status'] ?? 422);
        }

        return response()->json($report);
    }

    /**
     * Export full Teacher Earnings report + Student Purchase list as a UTF-8 Excel-friendly CSV.
     */
    public function exportCsv(Request $request): StreamedResponse|JsonResponse
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Only administrators can export earnings data.');

        $report = $this->buildEarningsReport($request);
        if (isset($report['error'])) {
            return response()->json(['message' => $report['error']], $report['status'] ?? 422);
        }

        $target = $report['target'];
        $summary = $report['summary'];
        $students = $report['students'];

        $slug = Str::slug($target['title'] ?: 'teachers-earnings', '-');
        if ($slug === '') {
            $slug = 'teachers-earnings';
        }
        $filename = "teachers-earnings-{$slug}-" . date('Y-m-d') . '.csv';

        return response()->streamDownload(function () use ($target, $summary, $students) {
            $out = fopen('php://output', 'w');
            // UTF-8 BOM for clean Excel rendering of Bengali characters
            fwrite($out, "\xEF\xBB\xBF");

            $pct = $summary['instructor_percentage'];
            $platformPct = $summary['platform_percentage'];

            // Summary Header Block
            fputcsv($out, ['TEACHERS EARNINGS & PAYOUT REPORT']);
            fputcsv($out, ['Target Name', $this->sanitizeCsvCell($target['title'])]);
            fputcsv($out, ['Target Type', strtoupper($target['type'])]);
            fputcsv($out, ['Data Source Mode', strtoupper($summary['source'] ?? 'combined')]);
            fputcsv($out, ['Assigned Instructor(s)', ! empty($target['instructors']) ? implode(', ', $target['instructors']) : 'N/A']);
            fputcsv($out, ['Date Range', ($summary['from_date'] || $summary['to_date']) ? (($summary['from_date'] ?: 'Start') . ' to ' . ($summary['to_date'] ?: 'Today')) : 'All Time']);
            fputcsv($out, ['Generated At', Carbon::now('Asia/Dhaka')->format('Y-m-d h:i A') . ' (Asia/Dhaka)']);
            fputcsv($out, []);

            fputcsv($out, ['FINANCIAL SUMMARY', 'VALUE']);
            fputcsv($out, ['Total Students / Orders', $summary['total_orders'] . " (Paid: {$summary['paid_orders_count']}, Free: {$summary['free_orders_count']})"]);
            fputcsv($out, ['Live Site Orders / Net (nexcourses.com)', "{$summary['live_orders_count']} orders / BDT " . number_format((float) $summary['live_net_revenue'], 2, '.', '')]);
            fputcsv($out, ['Old Site WooCommerce Orders / Net', "{$summary['legacy_orders_count']} orders / BDT " . number_format((float) $summary['legacy_net_revenue'], 2, '.', '')]);
            fputcsv($out, ['Total Gross Sales (BDT)', number_format((float) $summary['total_gross_sales'], 2, '.', '')]);
            fputcsv($out, ['Total Discounts & Points (BDT)', number_format((float) $summary['total_discount'], 2, '.', '')]);
            fputcsv($out, ['Total Net Revenue Earned (BDT)', number_format((float) $summary['total_net_revenue'], 2, '.', '')]);
            fputcsv($out, ['Instructor Share Percentage (%)', number_format((float) $pct, 2, '.', '') . '%']);
            fputcsv($out, ["Instructor Payable Amount ({$pct}%) (BDT)", number_format((float) $summary['instructor_payable'], 2, '.', '')]);
            fputcsv($out, ["My / Platform Net Earning ({$platformPct}%) (BDT)", number_format((float) $summary['platform_earning'], 2, '.', '')]);
            fputcsv($out, []);

            // Student List Table Header
            fputcsv($out, [
                'SL',
                'Source Website',
                'Order Number',
                'Purchase Date',
                'Student Name',
                'Student Phone',
                'Student Email',
                'Purchase Type',
                'Order Total Paid (BDT)',
                'Course Ratio (%)',
                'Course Gross Price (BDT)',
                'Discount / Points Share (BDT)',
                'Course Net Amount (BDT)',
                "My / Platform Earning ({$platformPct}%) (BDT)",
                "Instructor Payable ({$pct}%) (BDT)",
                'Payment Method',
                'Transaction ID',
                'Discounts / Coupon / Points Used',
            ]);

            $sumGross = 0.0;
            $sumDisc = 0.0;
            $sumNet = 0.0;
            $sumPlatform = 0.0;
            $sumInstructor = 0.0;

            foreach ($students as $idx => $row) {
                $sumGross = round($sumGross + (float) $row['gross_amount'], 2);
                $sumDisc = round($sumDisc + (float) $row['discount_amount'], 2);
                $sumNet = round($sumNet + (float) $row['net_amount'], 2);
                $sumPlatform = round($sumPlatform + (float) $row['platform_earning'], 2);
                $sumInstructor = round($sumInstructor + (float) $row['instructor_earning'], 2);

                fputcsv($out, [
                    $idx + 1,
                    $row['source_site'] ?? 'nexcourses.com',
                    $row['order_number'],
                    $row['purchased_at'] ?: '',
                    $this->sanitizeCsvCell($row['student_name']),
                    $this->sanitizeCsvCell($row['student_phone']),
                    $this->sanitizeCsvCell($row['student_email']),
                    $row['purchase_type'],
                    number_format((float) $row['order_total_paid'], 2, '.', ''),
                    number_format((float) $row['ratio_percent'], 2, '.', '') . '%',
                    number_format((float) $row['gross_amount'], 2, '.', ''),
                    number_format((float) $row['discount_amount'], 2, '.', ''),
                    number_format((float) $row['net_amount'], 2, '.', ''),
                    number_format((float) $row['platform_earning'], 2, '.', ''),
                    number_format((float) $row['instructor_earning'], 2, '.', ''),
                    $row['payment_method'],
                    $this->sanitizeCsvCell($row['transaction_ref']),
                    $this->sanitizeCsvCell($row['discount_details']),
                ]);
            }

            // Grand Total Row
            fputcsv($out, [
                '',
                '',
                'TOTAL',
                '',
                count($students) . ' Student(s)',
                '',
                '',
                '',
                '',
                '',
                number_format($sumGross, 2, '.', ''),
                number_format($sumDisc, 2, '.', ''),
                number_format($sumNet, 2, '.', ''),
                number_format($sumPlatform, 2, '.', ''),
                number_format($sumInstructor, 2, '.', ''),
                '',
                '',
                '',
            ]);

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Build the full earnings report array for a course, bundle, or legacy WooCommerce product.
     * For live courses, automatically merges matching old-site WooCommerce orders unless source=live.
     *
     * @return array<string, mixed>
     */
    protected function buildEarningsReport(Request $request): array
    {
        $type = strtolower(trim((string) $request->input('type', 'course')));
        if (! in_array($type, ['course', 'bundle', 'legacy_product'], true)) {
            return ['error' => 'Invalid target type. Must be course, bundle, or legacy_product.', 'status' => 422];
        }

        $source = strtolower(trim((string) $request->input('source', 'combined')));
        if (! in_array($source, ['combined', 'live', 'legacy'], true)) {
            $source = 'combined';
        }

        $percentage = round(min(100.0, max(0.0, (float) $request->input('percentage', 0))), 2);
        $platformPercentage = round(100.0 - $percentage, 2);
        $paidOnly = filter_var($request->input('paid_only', false), FILTER_VALIDATE_BOOLEAN);

        $tz = 'Asia/Dhaka';
        $fromDateStr = trim((string) $request->input('from_date', ''));
        $toDateStr = trim((string) $request->input('to_date', ''));
        $fromCarbon = null;
        $toCarbon = null;

        try {
            if ($fromDateStr !== '') {
                $fromCarbon = Carbon::parse($fromDateStr, $tz)->startOfDay();
            }
            if ($toDateStr !== '') {
                $toCarbon = Carbon::parse($toDateStr, $tz)->endOfDay();
            }
        } catch (\Throwable $e) {
            return ['error' => 'Invalid date filter format.', 'status' => 422];
        }

        $targetInfo = null;
        $studentRows = [];

        if ($type === 'course') {
            $courseId = (int) $request->input('id', 0);
            $course = Course::withTrashed()->with(['instructors:id,name', 'instructor:id,name'])->find($courseId);
            if (! $course) {
                return ['error' => 'Selected course not found.', 'status' => 404];
            }

            $instructorNames = $course->instructors->pluck('name')->filter()->values()->all();
            if ($course->instructor && ! in_array($course->instructor->name, $instructorNames, true)) {
                array_unshift($instructorNames, $course->instructor->name);
            }

            $targetInfo = [
                'type' => 'course',
                'id' => (int) $course->id,
                'title' => $course->trashed() ? ($course->title . ' (Archived)') : $course->title,
                'price' => round((float) ($course->sale_price ?? $course->price ?? 0), 2),
                'regular_price' => round((float) ($course->price ?? 0), 2),
                'instructors' => $instructorNames,
                'source' => 'nexcourses.com',
            ];

            // 1. Live orders from nexcourses.com
            if ($source === 'combined' || $source === 'live') {
                $ordersQuery = Order::paid()
                    ->where(function ($q) use ($courseId) {
                        $q->where('course_id', $courseId)
                            ->orWhereHas('items', fn ($iq) => $iq->where('course_id', $courseId));
                    })
                    ->with([
                        'user:id,name,phone,email',
                        'latestPayment',
                        'items:id,order_id,course_id,price',
                        'bundle:id,title',
                    ])
                    ->orderByDesc('created_at')
                    ->orderByDesc('id');

                if ($fromCarbon) {
                    $ordersQuery->where('created_at', '>=', $fromCarbon);
                }
                if ($toCarbon) {
                    $ordersQuery->where('created_at', '<=', $toCarbon);
                }

                foreach ($ordersQuery->get() as $order) {
                    $alloc = OrderRevenueAllocator::allocate($order);
                    $matched = null;
                    foreach ($alloc['items'] as $ai) {
                        if ($ai['course_id'] === $courseId) {
                            $matched = $ai;
                            break;
                        }
                    }
                    if (! $matched) {
                        continue;
                    }

                    $netAmount = (float) $matched['net_share'];
                    if ($paidOnly && $netAmount <= 0) {
                        continue;
                    }

                    $itemCount = count($alloc['items']);
                    if (! empty($order->bundle_id)) {
                        $purchaseType = 'Bundle' . ($order->bundle ? " ({$order->bundle->title})" : '');
                    } elseif ($itemCount > 1) {
                        $purchaseType = "Multi-Course Cart ({$itemCount} courses)";
                    } else {
                        $purchaseType = 'Single Course';
                    }

                    $instructorEarning = round($netAmount * ($percentage / 100), 2);
                    $platformEarning = round($netAmount - $instructorEarning, 2);

                    $studentRows[] = [
                        'order_id' => (int) $order->id,
                        'source_site' => 'nexcourses.com',
                        'is_legacy' => false,
                        'order_number' => $order->order_number,
                        'purchased_at' => $order->created_at ? Carbon::parse($order->created_at, $tz)->format('Y-m-d H:i') : null,
                        'sort_ts' => $order->created_at ? Carbon::parse($order->created_at, $tz)->timestamp : 0,
                        'student_name' => $order->user?->name ?? 'Unknown Student',
                        'student_phone' => $order->user?->phone ?? '',
                        'student_email' => $order->user?->email ?? '',
                        'purchase_type' => $purchaseType,
                        'order_total_paid' => round((float) $order->final_amount, 2),
                        'ratio_percent' => (float) $matched['ratio_percent'],
                        'gross_amount' => (float) $matched['gross_share'],
                        'discount_amount' => (float) $matched['discount_share'],
                        'net_amount' => $netAmount,
                        'instructor_earning' => $instructorEarning,
                        'platform_earning' => $platformEarning,
                        'payment_method' => str_replace('manual_', '', (string) $order->payment_method),
                        'transaction_ref' => $order->latestPayment?->transaction_ref ?? '',
                        'discount_details' => $this->formatOrderDiscountDetails($order),
                    ];
                }
            }

            // 2. Matching Old Site WooCommerce orders (novonex.tech & beta.novonex.tech)
            if ($source === 'combined' || $source === 'legacy') {
                $targetNormKey = LegacyWooOrder::normalizeCourseKey($course->title);
                $legacyRows = $this->collectLegacyRowsByNormalizedKey($targetNormKey, $percentage, $paidOnly, $fromCarbon, $toCarbon, $tz);
                if (count($legacyRows) > 0) {
                    $legacySites = array_values(array_unique(array_map(fn ($r) => $r['source_site'], $legacyRows)));
                    $targetInfo['source'] = 'nexcourses.com + ' . implode(', ', $legacySites);
                    $studentRows = array_merge($studentRows, $legacyRows);
                }
            }

            // Sort merged student list newest-first
            usort($studentRows, fn ($a, $b) => ($b['sort_ts'] ?? 0) <=> ($a['sort_ts'] ?? 0) ?: strcmp((string) $b['order_number'], (string) $a['order_number']));
        } elseif ($type === 'bundle') {
            $bundleId = (int) $request->input('id', 0);
            $bundle = CourseBundle::with('courses:id,title')->find($bundleId);
            if (! $bundle) {
                return ['error' => 'Selected bundle not found.', 'status' => 404];
            }

            $targetInfo = [
                'type' => 'bundle',
                'id' => (int) $bundle->id,
                'title' => $bundle->title,
                'price' => round((float) ($bundle->sale_price ?? $bundle->regular_price ?? 0), 2),
                'regular_price' => round((float) ($bundle->regular_price ?? 0), 2),
                'instructors' => [],
                'included_courses' => $bundle->courses->pluck('title')->values()->all(),
                'source' => 'nexcourses.com',
            ];

            $ordersQuery = Order::paid()
                ->where('bundle_id', $bundleId)
                ->with([
                    'user:id,name,phone,email',
                    'latestPayment',
                    'items:id,order_id,course_id,price',
                ])
                ->orderByDesc('created_at')
                ->orderByDesc('id');

            if ($fromCarbon) {
                $ordersQuery->where('created_at', '>=', $fromCarbon);
            }
            if ($toCarbon) {
                $ordersQuery->where('created_at', '<=', $toCarbon);
            }

            foreach ($ordersQuery->get() as $order) {
                $alloc = OrderRevenueAllocator::allocate($order);
                $netAmount = (float) $alloc['course_net_total'];
                if ($paidOnly && $netAmount <= 0) {
                    continue;
                }

                $grossAmount = round((float) ($order->original_price > 0 ? $order->original_price : $netAmount), 2);
                $discountAmount = round(max(0.0, $grossAmount - $netAmount), 2);
                $instructorEarning = round($netAmount * ($percentage / 100), 2);
                $platformEarning = round($netAmount - $instructorEarning, 2);

                $studentRows[] = [
                    'order_id' => (int) $order->id,
                    'source_site' => 'nexcourses.com',
                    'is_legacy' => false,
                    'order_number' => $order->order_number,
                    'purchased_at' => $order->created_at ? Carbon::parse($order->created_at, $tz)->format('Y-m-d H:i') : null,
                    'student_name' => $order->user?->name ?? 'Unknown Student',
                    'student_phone' => $order->user?->phone ?? '',
                    'student_email' => $order->user?->email ?? '',
                    'purchase_type' => 'Bundle (' . $bundle->courses->count() . ' courses)',
                    'order_total_paid' => round((float) $order->final_amount, 2),
                    'ratio_percent' => 100.0,
                    'gross_amount' => $grossAmount,
                    'discount_amount' => $discountAmount,
                    'net_amount' => $netAmount,
                    'instructor_earning' => $instructorEarning,
                    'platform_earning' => $platformEarning,
                    'payment_method' => str_replace('manual_', '', (string) $order->payment_method),
                    'transaction_ref' => $order->latestPayment?->transaction_ref ?? '',
                    'discount_details' => $this->formatOrderDiscountDetails($order),
                ];
            }
        } else {
            // Standalone legacy_product (from novonex.tech / beta.novonex.tech)
            LegacyWooOrder::ensureTableExists();
            $productName = trim((string) ($request->input('product_name') ?? $request->input('id') ?? ''));
            if ($productName === '') {
                return ['error' => 'Product name is required.', 'status' => 422];
            }

            $normKey = LegacyWooOrder::normalizeCourseKey($productName);
            $studentRows = $this->collectLegacyRowsByNormalizedKey($normKey, $percentage, $paidOnly, $fromCarbon, $toCarbon, $tz);

            $sources = array_values(array_unique(array_map(fn ($r) => $r['source_site'], $studentRows)));
            $samplePrice = 0.0;
            foreach ($studentRows as $r) {
                if ($r['gross_amount'] > 0) {
                    $samplePrice = $r['gross_amount'];
                    break;
                }
            }

            $targetInfo = [
                'type' => 'legacy_product',
                'id' => $productName,
                'product_name' => $productName,
                'title' => $productName,
                'price' => $samplePrice,
                'regular_price' => $samplePrice,
                'instructors' => [],
                'source' => count($sources) > 0 ? implode(', ', $sources) : 'novonex.tech',
            ];
        }

        // Totals (including Live vs Old Site split)
        $totalOrders = count($studentRows);
        $paidOrdersCount = 0;
        $freeOrdersCount = 0;
        $liveOrdersCount = 0;
        $liveNetRevenue = 0.0;
        $legacyOrdersCount = 0;
        $legacyNetRevenue = 0.0;
        $totalGross = 0.0;
        $totalDiscount = 0.0;
        $totalNet = 0.0;

        foreach ($studentRows as &$r) {
            unset($r['sort_ts']);
            if ($r['net_amount'] > 0) {
                $paidOrdersCount++;
            } else {
                $freeOrdersCount++;
            }
            if (! empty($r['is_legacy'])) {
                $legacyOrdersCount++;
                $legacyNetRevenue = round($legacyNetRevenue + $r['net_amount'], 2);
            } else {
                $liveOrdersCount++;
                $liveNetRevenue = round($liveNetRevenue + $r['net_amount'], 2);
            }
            $totalGross = round($totalGross + $r['gross_amount'], 2);
            $totalDiscount = round($totalDiscount + $r['discount_amount'], 2);
            $totalNet = round($totalNet + $r['net_amount'], 2);
        }
        unset($r);

        $instructorPayable = round($totalNet * ($percentage / 100), 2);
        $platformEarning = round($totalNet - $instructorPayable, 2);

        return [
            'target' => $targetInfo,
            'summary' => [
                'source' => $source,
                'total_orders' => $totalOrders,
                'paid_orders_count' => $paidOrdersCount,
                'free_orders_count' => $freeOrdersCount,
                'live_orders_count' => $liveOrdersCount,
                'live_net_revenue' => $liveNetRevenue,
                'legacy_orders_count' => $legacyOrdersCount,
                'legacy_net_revenue' => $legacyNetRevenue,
                'total_gross_sales' => $totalGross,
                'total_discount' => $totalDiscount,
                'total_net_revenue' => $totalNet,
                'instructor_percentage' => $percentage,
                'platform_percentage' => $platformPercentage,
                'instructor_payable' => $instructorPayable,
                'platform_earning' => $platformEarning,
                'from_date' => $fromDateStr !== '' ? $fromDateStr : null,
                'to_date' => $toDateStr !== '' ? $toDateStr : null,
                'paid_only' => $paidOnly,
            ],
            'students' => $studentRows,
        ];
    }

    /**
     * Collect all paid legacy WooCommerce order line items matching a normalized course key.
     *
     * @return array<int, array<string, mixed>>
     */
    protected function collectLegacyRowsByNormalizedKey(
        string $targetNormKey,
        float $percentage,
        bool $paidOnly,
        ?Carbon $fromCarbon,
        ?Carbon $toCarbon,
        string $tz
    ): array {
        if ($targetNormKey === '') {
            return [];
        }

        try {
            LegacyWooOrder::ensureTableExists();
            if (! Schema::hasTable('legacy_woo_orders')) {
                return [];
            }
        } catch (\Throwable $e) {
            return [];
        }

        $query = LegacyWooOrder::paid()
            ->orderByDesc('ordered_at')
            ->orderByDesc('wc_order_id');

        if ($fromCarbon) {
            $query->where('ordered_at', '>=', $fromCarbon);
        }
        if ($toCarbon) {
            $query->where('ordered_at', '<=', $toCarbon);
        }

        // Fast SQL pre-filter using longest distinctive token (e.g. course code "5265" or main word)
        preg_match('/nex-?(\d+)/i', $targetNormKey, $codeMatch);
        if (! empty($codeMatch[1])) {
            $query->where('items_summary', 'like', '%' . $codeMatch[1] . '%');
        }

        $rows = [];
        foreach ($query->get() as $lo) {
            $items = is_array($lo->items) ? $lo->items : [];
            if (count($items) === 0) {
                continue;
            }

            $rawTotals = array_map(fn ($it) => max(0.0, (float) ($it['total'] ?? 0)), $items);
            $rawSubs = array_map(fn ($it) => max(0.0, (float) ($it['subtotal'] ?? 0)), $items);
            $sumRaw = round(array_sum($rawTotals), 2);
            $orderTotal = round(max(0.0, (float) $lo->total), 2);
            $weightBase = $sumRaw > 0 ? $rawTotals : $rawSubs;
            $weightSum = array_sum($weightBase);

            $allocated = abs($sumRaw - $orderTotal) > 0.01
                ? OrderRevenueAllocator::distributeProportional($orderTotal, $weightBase)
                : $rawTotals;

            foreach ($items as $idx => $it) {
                $name = trim((string) ($it['name'] ?? ''));
                if ($name === '' || LegacyWooOrder::normalizeCourseKey($name) !== $targetNormKey) {
                    continue;
                }

                $netAmount = round((float) $allocated[$idx], 2);
                if ($paidOnly && $netAmount <= 0) {
                    continue;
                }

                $grossAmount = round(max($netAmount, (float) $rawSubs[$idx]), 2);
                $discountAmount = round(max(0.0, $grossAmount - $netAmount), 2);
                $ratio = $weightSum > 0
                    ? round(($weightBase[$idx] / $weightSum) * 100, 2)
                    : round(100 / count($items), 2);

                $instructorEarning = round($netAmount * ($percentage / 100), 2);
                $platformEarning = round($netAmount - $instructorEarning, 2);

                $dt = $lo->ordered_at ? Carbon::parse($lo->ordered_at, $tz) : null;

                $rows[] = [
                    'order_id' => (int) $lo->id,
                    'source_site' => $lo->source_site ?: 'novonex.tech',
                    'is_legacy' => true,
                    'order_number' => $lo->order_number,
                    'purchased_at' => $dt ? $dt->format('Y-m-d H:i') : null,
                    'sort_ts' => $dt ? $dt->timestamp : 0,
                    'student_name' => $lo->customer_name ?: 'Customer',
                    'student_phone' => $lo->customer_phone ?: '',
                    'student_email' => $lo->customer_email ?: '',
                    'purchase_type' => count($items) > 1
                        ? 'Old Site Multi-Item (' . count($items) . ' items)'
                        : 'Old Site WooCommerce',
                    'order_total_paid' => $orderTotal,
                    'ratio_percent' => $ratio,
                    'gross_amount' => $grossAmount,
                    'discount_amount' => $discountAmount,
                    'net_amount' => $netAmount,
                    'instructor_earning' => $instructorEarning,
                    'platform_earning' => $platformEarning,
                    'payment_method' => (string) ($lo->payment_method ?: 'free'),
                    'transaction_ref' => (string) ($lo->transaction_id ?: ''),
                    'discount_details' => $lo->coupon_codes ? "Coupon: {$lo->coupon_codes}" : '',
                ];
            }
        }

        return $rows;
    }

    protected function formatOrderDiscountDetails(Order $order): string
    {
        $parts = [];
        if (! empty($order->coupon_code)) {
            $parts[] = "Coupon: {$order->coupon_code} (-" . number_format((float) ($order->coupon_discount ?? 0), 2) . ')';
        }
        if ((int) ($order->points_redeemed ?? 0) > 0) {
            $parts[] = "Points: {$order->points_redeemed} pts (-" . number_format((float) ($order->points_discount ?? 0), 2) . ')';
        }
        if (! empty($order->affiliate_code) && (float) ($order->affiliate_discount ?? 0) > 0) {
            $parts[] = "Ref: {$order->affiliate_code} (-" . number_format((float) $order->affiliate_discount, 2) . ')';
        }
        if ((float) ($order->dynamic_offer_discount ?? 0) > 0) {
            $title = $order->dynamic_offer_title ?: 'Offer';
            $parts[] = "{$title} (-" . number_format((float) $order->dynamic_offer_discount, 2) . ')';
        }

        return implode('; ', $parts);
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
