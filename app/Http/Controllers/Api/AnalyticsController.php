<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\LegacyWooOrder;
use App\Models\Order;
use App\Models\User;
use App\Services\OrderRevenueAllocator;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class AnalyticsController extends Controller
{
    public function getStats(Request $request): JsonResponse
    {
        $authUser = $request->user();
        if (! $authUser || ! $authUser->isAdmin()) {
            // Allow non-financial operational counters ONLY when explicitly requested for staff dashboard home
            if ($authUser && $authUser->canAccessAdminDashboard() && $request->boolean('dashboard_only')) {
                return response()->json([
                    'can_view_earnings' => false,
                    'summary' => [
                        'total_pending_orders' => Order::pending()->count(),
                        'total_students' => User::where('role', User::ROLE_STUDENT)->count(),
                        'total_teachers' => User::where('role', User::ROLE_TEACHER)->count(),
                        'total_courses' => Course::count(),
                        'published_courses' => Course::published()->count(),
                        'draft_courses' => Course::where('status', Course::STATUS_DRAFT)->count(),
                    ],
                    'recent_students' => User::where('role', User::ROLE_STUDENT)
                        ->latest()
                        ->limit(5)
                        ->get(['id', 'name', 'phone', 'email', 'created_at']),
                ]);
            }

            abort(403, 'Only administrators can access revenue and earnings analytics.');
        }

        try {
            $tz = 'Asia/Dhaka';
            $now = Carbon::now($tz);

            $source = strtolower(trim((string) $request->input('source', 'combined')));
            if (! in_array($source, ['combined', 'live', 'legacy'], true)) {
                $source = 'combined';
            }

            $includeLive = $source === 'combined' || $source === 'live';
            $includeLegacy = $source === 'combined' || $source === 'legacy';

            $hasLegacyTable = false;
            try {
                LegacyWooOrder::ensureTableExists();
                $hasLegacyTable = Schema::hasTable('legacy_woo_orders');
            } catch (\Throwable $e) {
                $hasLegacyTable = false;
            }

            // 1. Core Summary Metrics (separate + active source)
            $liveTotalRevenue = (float) Order::paid()->sum('final_amount');
            $livePaidOrders = Order::paid()->count();
            $totalPendingOrders = Order::pending()->count();

            $legacyTotalRevenue = $hasLegacyTable ? (float) LegacyWooOrder::paid()->sum('total') : 0.0;
            $legacyPaidOrders = $hasLegacyTable ? LegacyWooOrder::paid()->count() : 0;
            $legacyPaidNonZeroOrders = $hasLegacyTable ? LegacyWooOrder::paid()->where('total', '>', 0)->count() : 0;
            $legacyTotalOrders = $hasLegacyTable ? LegacyWooOrder::count() : 0;

            $totalRevenue = ($includeLive ? $liveTotalRevenue : 0.0) + ($includeLegacy ? $legacyTotalRevenue : 0.0);
            $totalPaidOrders = ($includeLive ? $livePaidOrders : 0) + ($includeLegacy ? $legacyPaidOrders : 0);

            // Date Range handling
            $filter = $request->input('period', '30days');
            $startDate = null;
            $endDate = $now->copy()->endOfDay();

            switch ($filter) {
                case 'today':
                    $startDate = $now->copy()->startOfDay();
                    break;
                case 'yesterday':
                    $startDate = $now->copy()->subDay()->startOfDay();
                    $endDate = $now->copy()->subDay()->endOfDay();
                    break;
                case '7days':
                    $startDate = $now->copy()->subDays(6)->startOfDay();
                    break;
                case '30days':
                    $startDate = $now->copy()->subDays(29)->startOfDay();
                    break;
                case 'this_month':
                    $startDate = $now->copy()->startOfMonth();
                    break;
                case 'last_month':
                    $startDate = $now->copy()->subMonth()->startOfMonth();
                    $endDate = $now->copy()->subMonth()->endOfMonth();
                    break;
                case 'all_time':
                    $earliestCandidates = [];
                    if ($includeLive) {
                        $minLive = Order::paid()->min('created_at');
                        if ($minLive) {
                            $earliestCandidates[] = Carbon::parse($minLive, $tz);
                        }
                    }
                    if ($includeLegacy && $hasLegacyTable) {
                        $minLegacy = LegacyWooOrder::paid()->min('ordered_at');
                        if ($minLegacy) {
                            $earliestCandidates[] = Carbon::parse($minLegacy, $tz);
                        }
                    }
                    $startDate = count($earliestCandidates) > 0
                        ? collect($earliestCandidates)->sort()->first()->copy()->startOfDay()
                        : $now->copy()->subDays(29)->startOfDay();
                    break;
                case 'custom':
                    if ($request->filled('from_date')) {
                        $startDate = Carbon::parse($request->from_date, $tz)->startOfDay();
                    } else {
                        $startDate = $now->copy()->subDays(29)->startOfDay();
                    }
                    if ($request->filled('to_date')) {
                        $endDate = Carbon::parse($request->to_date, $tz)->endOfDay();
                    }
                    break;
                default:
                    $startDate = $now->copy()->subDays(29)->startOfDay();
            }

            // Helper closures for summing over a date range across selected source(s)
            $sumRange = function (Carbon $from, Carbon $to) use ($includeLive, $includeLegacy, $hasLegacyTable): array {
                $rev = 0.0;
                $cnt = 0;

                if ($includeLive) {
                    $liveQ = Order::paid()->whereBetween('created_at', [$from, $to]);
                    $rev += (float) $liveQ->sum('final_amount');
                    $cnt += (clone $liveQ)->count();
                }

                if ($includeLegacy && $hasLegacyTable) {
                    $legQ = LegacyWooOrder::paid()->whereBetween('ordered_at', [$from, $to]);
                    $rev += (float) $legQ->sum('total');
                    $cnt += (clone $legQ)->count();
                }

                return [round($rev, 2), $cnt];
            };

            [$todayRevenue] = $sumRange($now->copy()->startOfDay(), $now->copy()->endOfDay());
            [$yesterdayRevenue] = $sumRange($now->copy()->subDay()->startOfDay(), $now->copy()->subDay()->endOfDay());
            [$thisMonthRevenue] = $sumRange($now->copy()->startOfMonth(), $now->copy()->endOfMonth());
            [$lastMonthRevenue] = $sumRange($now->copy()->subMonth()->startOfMonth(), $now->copy()->subMonth()->endOfMonth());
            [$periodRevenue, $periodPaidOrders] = $sumRange($startDate, $endDate);

            // 2. User & Course Metrics
            $totalStudents = User::where('role', User::ROLE_STUDENT)->count();
            $totalTeachers = User::where('role', User::ROLE_TEACHER)->count();
            $totalCourses = Course::count();
            $publishedCourses = Course::published()->count();
            $draftCourses = Course::where('status', Course::STATUS_DRAFT)->count();

            // 3. Revenue Trend for selected range (daily for <= 62 days, monthly for wider ranges like all_time)
            $daySpan = max(1, (int) $startDate->diffInDays($endDate) + 1);
            $groupByMonth = $daySpan > 62;

            $periodRows = [];
            if ($includeLive) {
                $livePeriodOrders = Order::paid()
                    ->whereBetween('created_at', [$startDate, $endDate])
                    ->get(['created_at', 'final_amount']);
                foreach ($livePeriodOrders as $o) {
                    if ($o->created_at) {
                        $periodRows[] = [
                            'dt' => Carbon::parse($o->created_at, $tz),
                            'amount' => (float) $o->final_amount,
                        ];
                    }
                }
            }
            if ($includeLegacy && $hasLegacyTable) {
                $legacyPeriodOrders = LegacyWooOrder::paid()
                    ->whereBetween('ordered_at', [$startDate, $endDate])
                    ->get(['ordered_at', 'total']);
                foreach ($legacyPeriodOrders as $lo) {
                    if ($lo->ordered_at) {
                        $periodRows[] = [
                            'dt' => Carbon::parse($lo->ordered_at, $tz),
                            'amount' => (float) $lo->total,
                        ];
                    }
                }
            }

            $dailyTrends = [];
            if ($groupByMonth) {
                $buckets = [];
                $cursor = $startDate->copy()->startOfMonth();
                $endMonth = $endDate->copy()->startOfMonth();
                while ($cursor->lte($endMonth)) {
                    $key = $cursor->format('Y-m');
                    $buckets[$key] = [
                        'date' => $key,
                        'label' => $cursor->format('M Y'),
                        'revenue' => 0.0,
                        'orders' => 0,
                    ];
                    $cursor->addMonth();
                }

                foreach ($periodRows as $r) {
                    $key = $r['dt']->format('Y-m');
                    if (isset($buckets[$key])) {
                        $buckets[$key]['revenue'] = round($buckets[$key]['revenue'] + $r['amount'], 2);
                        $buckets[$key]['orders']++;
                    }
                }
                $dailyTrends = array_values($buckets);
            } else {
                $buckets = [];
                $cursor = $startDate->copy()->startOfDay();
                $endDay = $endDate->copy()->startOfDay();
                while ($cursor->lte($endDay)) {
                    $key = $cursor->format('Y-m-d');
                    $buckets[$key] = [
                        'date' => $key,
                        'label' => $cursor->format('M d'),
                        'revenue' => 0.0,
                        'orders' => 0,
                    ];
                    $cursor->addDay();
                }

                foreach ($periodRows as $r) {
                    $key = $r['dt']->format('Y-m-d');
                    if (isset($buckets[$key])) {
                        $buckets[$key]['revenue'] = round($buckets[$key]['revenue'] + $r['amount'], 2);
                        $buckets[$key]['orders']++;
                    }
                }
                $dailyTrends = array_values($buckets);
            }

            // 4. Monthly Revenue Trend (covers all months with revenue when legacy/all_time, or last 6 months minimum)
            $monthlyBuckets = [];
            if ($includeLegacy && $hasLegacyTable && $legacyTotalOrders > 0) {
                $allMonthRows = [];
                if ($includeLive) {
                    foreach (Order::paid()->get(['created_at', 'final_amount']) as $o) {
                        if ($o->created_at) {
                            $k = Carbon::parse($o->created_at, $tz)->format('Y-m');
                            $allMonthRows[$k] = round(($allMonthRows[$k] ?? 0.0) + (float) $o->final_amount, 2);
                        }
                    }
                }
                foreach (LegacyWooOrder::paid()->get(['ordered_at', 'total']) as $lo) {
                    if ($lo->ordered_at) {
                        $k = Carbon::parse($lo->ordered_at, $tz)->format('Y-m');
                        $allMonthRows[$k] = round(($allMonthRows[$k] ?? 0.0) + (float) $lo->total, 2);
                    }
                }

                // Always include last 6 months in combined mode so recent live months appear even if 0
                if ($includeLive) {
                    for ($i = 5; $i >= 0; $i--) {
                        $k = $now->copy()->subMonths($i)->format('Y-m');
                        if (! array_key_exists($k, $allMonthRows)) {
                            $allMonthRows[$k] = 0.0;
                        }
                    }
                }

                ksort($allMonthRows);
                foreach ($allMonthRows as $ym => $sum) {
                    // Skip zero-revenue legacy-only gap months unless within last 6 months
                    $monthCarbon = Carbon::createFromFormat('Y-m', $ym, $tz)->startOfMonth();
                    $monthlyBuckets[] = [
                        'month' => $monthCarbon->format('M Y'),
                        'revenue' => round($sum, 2),
                    ];
                }
            } else {
                for ($i = 5; $i >= 0; $i--) {
                    $mStart = $now->copy()->subMonths($i)->startOfMonth();
                    $mEnd = $now->copy()->subMonths($i)->endOfMonth();
                    [$mSum] = $sumRange($mStart, $mEnd);

                    $monthlyBuckets[] = [
                        'month' => $mStart->format('M Y'),
                        'revenue' => $mSum,
                    ];
                }
            }

            // 5. Live Course Sales Breakdown Table (Proportional Ratio Allocation across multi-course & bundle orders)
            // When source === 'combined', matching legacy WooCommerce product orders (e.g. Nex-5265) merge directly into their course row!
            $coursesSales = [];
            $liveNexpilotRevenue = 0.0;
            $courseAgg = [];
            $courseIdByNormKey = [];

            if ($includeLive) {
                try {
                    $allCourses = Course::select('id', 'title', 'price')->get();
                    foreach ($allCourses as $c) {
                        $cid = (int) $c->id;
                        $courseAgg[$cid] = [
                            'id' => $cid,
                            'title' => $c->title,
                            'price' => round((float) $c->price, 2),
                            'units_sold' => 0,
                            'live_units_sold' => 0,
                            'legacy_units_sold' => 0,
                            'gross_sales' => 0.0,
                            'discount_total' => 0.0,
                            'net_revenue' => 0.0,
                            'live_net_revenue' => 0.0,
                            'legacy_net_revenue' => 0.0,
                        ];
                        $normKey = LegacyWooOrder::normalizeCourseKey($c->title);
                        if ($normKey !== '' && ! isset($courseIdByNormKey[$normKey])) {
                            $courseIdByNormKey[$normKey] = $cid;
                        }
                    }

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

                    foreach ($paidOrders as $paidOrder) {
                        $allocation = OrderRevenueAllocator::allocate($paidOrder);
                        $liveNexpilotRevenue = round($liveNexpilotRevenue + $allocation['nexpilot_net_total'], 2);

                        foreach ($allocation['items'] as $allocItem) {
                            $cid = $allocItem['course_id'];
                            if (! isset($courseAgg[$cid])) {
                                $trashedCourse = Course::withTrashed()->find($cid);
                                $courseAgg[$cid] = [
                                    'id' => $cid,
                                    'title' => $trashedCourse ? ($trashedCourse->title . ' (Archived)') : "Course #{$cid}",
                                    'price' => $trashedCourse ? round((float) $trashedCourse->price, 2) : $allocItem['item_price'],
                                    'units_sold' => 0,
                                    'live_units_sold' => 0,
                                    'legacy_units_sold' => 0,
                                    'gross_sales' => 0.0,
                                    'discount_total' => 0.0,
                                    'net_revenue' => 0.0,
                                    'live_net_revenue' => 0.0,
                                    'legacy_net_revenue' => 0.0,
                                ];
                            }

                            $courseAgg[$cid]['units_sold']++;
                            $courseAgg[$cid]['live_units_sold']++;
                            $courseAgg[$cid]['gross_sales'] = round($courseAgg[$cid]['gross_sales'] + $allocItem['gross_share'], 2);
                            $courseAgg[$cid]['discount_total'] = round($courseAgg[$cid]['discount_total'] + $allocItem['discount_share'], 2);
                            $courseAgg[$cid]['net_revenue'] = round($courseAgg[$cid]['net_revenue'] + $allocItem['net_share'], 2);
                            $courseAgg[$cid]['live_net_revenue'] = round($courseAgg[$cid]['live_net_revenue'] + $allocItem['net_share'], 2);
                        }
                    }
                } catch (\Throwable $ce) {
                    \Log::warning('Analytics course sales query notice: ' . $ce->getMessage());
                }
            }

            // 5b. Legacy WooCommerce Product Sales Breakdown & Payment Methods
            $legacyProductSales = [];
            $legacyPaymentMethods = [];
            if ($includeLegacy && $hasLegacyTable && $legacyPaidOrders > 0) {
                try {
                    $productAgg = [];
                    $paidLegacyRows = LegacyWooOrder::paid()->get(['items', 'subtotal', 'total', 'payment_method']);

                    $methodAgg = [];
                    foreach ($paidLegacyRows as $row) {
                        $pm = $row->payment_method ?: 'free';
                        if (! isset($methodAgg[$pm])) {
                            $methodAgg[$pm] = ['method' => $pm, 'orders_count' => 0, 'revenue' => 0.0];
                        }
                        $methodAgg[$pm]['orders_count']++;
                        $methodAgg[$pm]['revenue'] = round($methodAgg[$pm]['revenue'] + (float) $row->total, 2);

                        $items = is_array($row->items) ? $row->items : [];
                        $itemCount = count($items);
                        if ($itemCount > 0) {
                            $rawItemTotals = array_map(fn ($it) => max(0.0, (float) ($it['total'] ?? 0)), $items);
                            $rawItemSubtotals = array_map(fn ($it) => max(0.0, (float) ($it['subtotal'] ?? 0)), $items);
                            $sumItemTotals = round(array_sum($rawItemTotals), 2);
                            $orderTotal = round(max(0.0, (float) $row->total), 2);

                            $allocatedTotals = abs($sumItemTotals - $orderTotal) > 0.01
                                ? OrderRevenueAllocator::distributeProportional(
                                    $orderTotal,
                                    $sumItemTotals > 0 ? $rawItemTotals : $rawItemSubtotals
                                )
                                : $rawItemTotals;

                            foreach ($items as $idx => $it) {
                                $pName = trim((string) ($it['name'] ?? 'Unknown Product'));
                                if ($pName === '') {
                                    $pName = 'Unknown Product';
                                }
                                $qty = max(1, (int) ($it['quantity'] ?? 1));
                                $sub = round(max($allocatedTotals[$idx], (float) $rawItemSubtotals[$idx]), 2);
                                $tot = round((float) $allocatedTotals[$idx], 2);
                                $disc = round(max(0.0, $sub - $tot), 2);

                                // In combined mode, merge into the matching live course row so e.g. DSA-1 (Nex-5265) shows combined total!
                                $normKey = LegacyWooOrder::normalizeCourseKey($pName);
                                if ($source === 'combined' && isset($courseIdByNormKey[$normKey])) {
                                    $cid = $courseIdByNormKey[$normKey];
                                    $courseAgg[$cid]['units_sold'] += $qty;
                                    $courseAgg[$cid]['legacy_units_sold'] += $qty;
                                    $courseAgg[$cid]['gross_sales'] = round($courseAgg[$cid]['gross_sales'] + $sub, 2);
                                    $courseAgg[$cid]['discount_total'] = round($courseAgg[$cid]['discount_total'] + $disc, 2);
                                    $courseAgg[$cid]['net_revenue'] = round($courseAgg[$cid]['net_revenue'] + $tot, 2);
                                    $courseAgg[$cid]['legacy_net_revenue'] = round($courseAgg[$cid]['legacy_net_revenue'] + $tot, 2);
                                    continue;
                                }

                                if (! isset($productAgg[$pName])) {
                                    $productAgg[$pName] = [
                                        'title' => $pName,
                                        'units_sold' => 0,
                                        'paid_units' => 0,
                                        'gross_sales' => 0.0,
                                        'net_revenue' => 0.0,
                                    ];
                                }
                                $productAgg[$pName]['units_sold'] += $qty;
                                if ($tot > 0) {
                                    $productAgg[$pName]['paid_units'] += $qty;
                                }
                                $productAgg[$pName]['gross_sales'] = round($productAgg[$pName]['gross_sales'] + $sub, 2);
                                $productAgg[$pName]['net_revenue'] = round($productAgg[$pName]['net_revenue'] + $tot, 2);
                            }
                        }
                    }

                    usort($productAgg, fn ($a, $b) => $b['net_revenue'] <=> $a['net_revenue'] ?: $b['units_sold'] <=> $a['units_sold']);
                    $legacyProductSales = array_values($productAgg);

                    usort($methodAgg, fn ($a, $b) => $b['revenue'] <=> $a['revenue']);
                    $legacyPaymentMethods = array_values($methodAgg);
                } catch (\Throwable $le) {
                    \Log::warning('Analytics legacy product sales notice: ' . $le->getMessage());
                }
            }

            if ($includeLive) {
                usort($courseAgg, fn ($a, $b) => $b['net_revenue'] <=> $a['net_revenue'] ?: $b['units_sold'] <=> $a['units_sold']);
                $coursesSales = array_values($courseAgg);
            }

            // 6. Recent Paid Orders (Live)
            $recentOrders = [];
            try {
                $recentOrders = Order::paid()
                    ->with(['user:id,name,phone', 'course:id,title'])
                    ->latest()
                    ->limit(5)
                    ->get();
            } catch (\Throwable $oe) {
                \Log::warning('Analytics recent orders notice: ' . $oe->getMessage());
            }

            // 7. Recent Students
            $recentStudents = [];
            try {
                $recentStudents = User::where('role', User::ROLE_STUDENT)
                    ->latest()
                    ->limit(5)
                    ->get(['id', 'name', 'phone', 'email', 'created_at']);
            } catch (\Throwable $se) {
                \Log::warning('Analytics recent students notice: ' . $se->getMessage());
            }

            return response()->json([
                'source' => $source,
                'summary' => [
                    'total_revenue' => round($totalRevenue, 2),
                    'live_revenue' => round($liveTotalRevenue, 2),
                    'live_nexpilot_revenue' => round($liveNexpilotRevenue, 2),
                    'legacy_revenue' => round($legacyTotalRevenue, 2),
                    'today_revenue' => $todayRevenue,
                    'yesterday_revenue' => $yesterdayRevenue,
                    'this_month_revenue' => $thisMonthRevenue,
                    'last_month_revenue' => $lastMonthRevenue,
                    'period_revenue' => $periodRevenue,
                    'period_paid_orders' => $periodPaidOrders,
                    'total_paid_orders' => $totalPaidOrders,
                    'live_paid_orders' => $livePaidOrders,
                    'legacy_paid_orders' => $legacyPaidOrders,
                    'legacy_paid_nonzero_orders' => $legacyPaidNonZeroOrders,
                    'legacy_total_orders' => $legacyTotalOrders,
                    'total_pending_orders' => $totalPendingOrders,
                    'total_students' => $totalStudents,
                    'total_teachers' => $totalTeachers,
                    'total_courses' => $totalCourses,
                    'published_courses' => $publishedCourses,
                    'draft_courses' => $draftCourses,
                ],
                'daily_trends' => $dailyTrends,
                'trend_granularity' => $groupByMonth ? 'monthly' : 'daily',
                'monthly_trends' => $monthlyBuckets,
                'course_sales' => $coursesSales,
                'legacy_product_sales' => $legacyProductSales,
                'legacy_payment_methods' => $legacyPaymentMethods,
                'recent_orders' => $recentOrders,
                'recent_students' => $recentStudents,
                'date_range' => [
                    'start' => $startDate->format('Y-m-d'),
                    'end' => $endDate->format('Y-m-d'),
                ],
            ]);
        } catch (\Throwable $e) {
            \Log::error('AnalyticsController Error: ' . $e->getMessage() . ' at ' . $e->getFile() . ':' . $e->getLine());

            return response()->json([
                'source' => 'combined',
                'summary' => [
                    'total_revenue' => 0,
                    'live_revenue' => 0,
                    'legacy_revenue' => 0,
                    'today_revenue' => 0,
                    'yesterday_revenue' => 0,
                    'this_month_revenue' => 0,
                    'last_month_revenue' => 0,
                    'period_revenue' => 0,
                    'period_paid_orders' => 0,
                    'total_paid_orders' => 0,
                    'live_paid_orders' => 0,
                    'legacy_paid_orders' => 0,
                    'legacy_paid_nonzero_orders' => 0,
                    'legacy_total_orders' => 0,
                    'total_pending_orders' => 0,
                    'total_students' => 0,
                    'total_teachers' => 0,
                    'total_courses' => 0,
                    'published_courses' => 0,
                    'draft_courses' => 0,
                ],
                'daily_trends' => [],
                'trend_granularity' => 'daily',
                'monthly_trends' => [],
                'course_sales' => [],
                'legacy_product_sales' => [],
                'legacy_payment_methods' => [],
                'recent_orders' => [],
                'recent_students' => [],
                'date_range' => [
                    'start' => date('Y-m-d'),
                    'end' => date('Y-m-d'),
                ],
                'error' => $e->getMessage(),
            ]);
        }
    }
}
