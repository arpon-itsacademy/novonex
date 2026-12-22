<?php

namespace App\Services;

use App\Models\Order;

class OrderRevenueAllocator
{
    /**
     * Allocate an order's net course revenue and gross sales proportionally across all its courses
     * using each course item's checkout price ratio (Largest Remainder Method for exact paisa match).
     *
     * Handles:
     * - Single-course orders (with or without order_items rows)
     * - Multi-course cart orders with course sale discounts, coupons, dynamic offers, affiliate discounts, and reward points
     * - Bundle manual enrollment orders (where order.course_id is null and courses live in order_items)
     * - Orders with NexPilot AI add-on (separated from course net pool so course shares remain accurate)
     *
     * @return array{
     *   course_net_total: float,
     *   nexpilot_net_total: float,
     *   items: array<int, array{
     *     order_item_id: int|null,
     *     course_id: int,
     *     item_price: float,
     *     ratio_percent: float,
     *     gross_share: float,
     *     net_share: float,
     *     discount_share: float
     *   }>
     * }
     */
    public static function allocate(Order $order): array
    {
        $finalAmount = round(max(0.0, (float) ($order->final_amount ?? 0)), 2);
        $rawNexpilot = ($order->has_nexpilot && (float) ($order->nexpilot_price ?? 0) > 0)
            ? round((float) $order->nexpilot_price, 2)
            : 0.0;

        $nexpilotNet = round(min($finalAmount, $rawNexpilot), 2);
        $courseNetPool = round(max(0.0, $finalAmount - $nexpilotNet), 2);
        $originalPrice = round(max(0.0, (float) ($order->original_price ?? 0)), 2);

        $orderItems = $order->relationLoaded('items') ? $order->items : $order->items()->get();

        $entries = [];
        if ($orderItems->isNotEmpty()) {
            foreach ($orderItems as $item) {
                if (empty($item->course_id)) {
                    continue;
                }
                $entries[] = [
                    'order_item_id' => (int) $item->id,
                    'course_id' => (int) $item->course_id,
                    'weight' => round(max(0.0, (float) ($item->price ?? 0)), 2),
                ];
            }
        } elseif (! empty($order->course_id)) {
            $entries[] = [
                'order_item_id' => null,
                'course_id' => (int) $order->course_id,
                'weight' => $originalPrice > 0 ? $originalPrice : $courseNetPool,
            ];
        }

        $count = count($entries);
        if ($count === 0) {
            return [
                'course_net_total' => $courseNetPool,
                'nexpilot_net_total' => $nexpilotNet,
                'items' => [],
            ];
        }

        $weights = array_map(fn ($e) => $e['weight'], $entries);
        $weightSum = array_sum($weights);

        // Allocate net course revenue across items using Largest Remainder Method (exact to 0.01 BDT)
        $netShares = self::distributeProportional($courseNetPool, $weights);

        // Allocate gross sales across items:
        // If single item, use order.original_price when > 0; if multi-item, distribute order.original_price proportionally
        $grossPool = $originalPrice > 0 ? $originalPrice : round($weightSum, 2);
        $grossShares = self::distributeProportional($grossPool, $weights);

        $allocated = [];
        foreach ($entries as $idx => $entry) {
            $ratio = $weightSum > 0
                ? round(($entry['weight'] / $weightSum) * 100, 2)
                : round(100 / $count, 2);

            $gross = $grossShares[$idx];
            $net = $netShares[$idx];
            $discount = round(max(0.0, $gross - $net), 2);

            $allocated[] = [
                'order_item_id' => $entry['order_item_id'],
                'course_id' => $entry['course_id'],
                'item_price' => $entry['weight'],
                'ratio_percent' => $ratio,
                'gross_share' => $gross,
                'net_share' => $net,
                'discount_share' => $discount,
            ];
        }

        return [
            'course_net_total' => $courseNetPool,
            'nexpilot_net_total' => $nexpilotNet,
            'items' => $allocated,
        ];
    }

    /**
     * Distribute a monetary total across N weights using integer cents/paisa + Largest Remainder Method,
     * guaranteeing sum(result) === round(total, 2) with zero floating-point drift.
     *
     * @param  array<int, float>  $weights
     * @return array<int, float>
     */
    public static function distributeProportional(float $total, array $weights): array
    {
        $n = count($weights);
        if ($n === 0) {
            return [];
        }

        $totalPaisa = (int) round(max(0.0, $total) * 100);
        if ($totalPaisa === 0) {
            return array_fill(0, $n, 0.0);
        }

        $weightSum = 0.0;
        foreach ($weights as $w) {
            $weightSum += max(0.0, (float) $w);
        }

        $floors = [];
        $remainders = [];
        $allocatedSum = 0;

        for ($i = 0; $i < $n; $i++) {
            $exact = $weightSum > 0
                ? ($totalPaisa * (max(0.0, (float) $weights[$i]) / $weightSum))
                : ($totalPaisa / $n);

            $floorVal = (int) floor($exact);
            $floors[$i] = $floorVal;
            $allocatedSum += $floorVal;
            $remainders[$i] = [
                'index' => $i,
                'rem' => $exact - $floorVal,
                'weight' => max(0.0, (float) $weights[$i]),
            ];
        }

        $leftover = $totalPaisa - $allocatedSum;
        if ($leftover > 0) {
            usort($remainders, function ($a, $b) {
                $cmp = $b['rem'] <=> $a['rem'];
                if ($cmp !== 0) {
                    return $cmp;
                }
                $wCmp = $b['weight'] <=> $a['weight'];
                if ($wCmp !== 0) {
                    return $wCmp;
                }
                return $a['index'] <=> $b['index'];
            });

            for ($k = 0; $k < $leftover && $k < $n; $k++) {
                $floors[$remainders[$k]['index']]++;
            }
        }

        $result = [];
        for ($i = 0; $i < $n; $i++) {
            $result[$i] = round($floors[$i] / 100, 2);
        }

        return $result;
    }
}
