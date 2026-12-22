<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\CourseBundle;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\User;
use App\Services\OrderRevenueAllocator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProportionalCourseRevenueTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $student;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin Ratio',
            'phone' => '+8801700000501',
            'email' => 'admin-ratio@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_ADMIN,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->student = User::create([
            'name' => 'Student Ratio',
            'phone' => '+8801700000502',
            'email' => 'student-ratio@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);
    }

    public function test_multi_course_cart_with_discount_and_points_divides_revenue_proportionally_across_courses(): void
    {
        $courseA = Course::create(['title' => 'Course A', 'price' => 500, 'status' => Course::STATUS_PUBLISHED]);
        $courseB = Course::create(['title' => 'Course B', 'price' => 300, 'status' => Course::STATUS_PUBLISHED]);
        $courseC = Course::create(['title' => 'Course C', 'price' => 200, 'status' => Course::STATUS_PUBLISHED]);

        // 3 courses bought in one cart: subtotal 1000, coupon 100 + dynamic offer 100 + points 100 => final_amount 700
        $order = Order::create([
            'order_number' => Order::generateOrderNumber(),
            'user_id' => $this->student->id,
            'course_id' => $courseA->id, // Primary course only!
            'original_price' => 1000,
            'discount_amount' => 0,
            'coupon_discount' => 100,
            'dynamic_offer_discount' => 100,
            'points_redeemed' => 100,
            'points_discount' => 100,
            'final_amount' => 700,
            'payment_status' => Order::PAYMENT_PAID,
            'order_status' => Order::ORDER_COMPLETED,
            'payment_method' => 'shurjopay',
        ]);

        OrderItem::create(['order_id' => $order->id, 'course_id' => $courseA->id, 'price' => 500]);
        OrderItem::create(['order_id' => $order->id, 'course_id' => $courseB->id, 'price' => 300]);
        OrderItem::create(['order_id' => $order->id, 'course_id' => $courseC->id, 'price' => 200]);

        Sanctum::actingAs($this->admin);

        // 1. Check Analytics Course Sales Breakdown
        $res = $this->getJson('/api/admin/analytics?source=live');
        $res->assertStatus(200);

        $salesByCourse = collect($res->json('course_sales'))->keyBy('id');

        $this->assertEquals(1, $salesByCourse[$courseA->id]['units_sold']);
        $this->assertEquals(500.0, (float) $salesByCourse[$courseA->id]['gross_sales']);
        $this->assertEquals(350.0, (float) $salesByCourse[$courseA->id]['net_revenue']);
        $this->assertEquals(150.0, (float) $salesByCourse[$courseA->id]['discount_total']);

        $this->assertEquals(1, $salesByCourse[$courseB->id]['units_sold']);
        $this->assertEquals(300.0, (float) $salesByCourse[$courseB->id]['gross_sales']);
        $this->assertEquals(210.0, (float) $salesByCourse[$courseB->id]['net_revenue']);
        $this->assertEquals(90.0, (float) $salesByCourse[$courseB->id]['discount_total']);

        $this->assertEquals(1, $salesByCourse[$courseC->id]['units_sold']);
        $this->assertEquals(200.0, (float) $salesByCourse[$courseC->id]['gross_sales']);
        $this->assertEquals(140.0, (float) $salesByCourse[$courseC->id]['net_revenue']);
        $this->assertEquals(60.0, (float) $salesByCourse[$courseC->id]['discount_total']);

        // Exact sum conservation check
        $totalCourseNet = $salesByCourse->sum('net_revenue');
        $this->assertEquals(700.0, round($totalCourseNet, 2));

        // 2. Check Admin Orders endpoint attaches allocated_net_price & allocation_ratio to each item
        $ordersRes = $this->getJson('/api/admin/orders');
        $ordersRes->assertStatus(200);
        $items = collect($ordersRes->json('data.0.items'))->keyBy('course_id');

        $this->assertEquals(350.0, (float) $items[$courseA->id]['allocated_net_price']);
        $this->assertEquals(50.0, (float) $items[$courseA->id]['allocation_ratio']);
        $this->assertEquals(210.0, (float) $items[$courseB->id]['allocated_net_price']);
        $this->assertEquals(30.0, (float) $items[$courseB->id]['allocation_ratio']);
        $this->assertEquals(140.0, (float) $items[$courseC->id]['allocated_net_price']);
        $this->assertEquals(20.0, (float) $items[$courseC->id]['allocation_ratio']);
    }

    public function test_indivisible_amount_conserves_exact_paisa_and_handles_bundles_and_nexpilot(): void
    {
        // 100.00 split equally across 3 courses must sum to exactly 100.00 (33.34 + 33.33 + 33.33)
        $shares = OrderRevenueAllocator::distributeProportional(100.00, [459, 459, 459]);
        $this->assertEquals([33.34, 33.33, 33.33], $shares);
        $this->assertEquals(100.00, round(array_sum($shares), 2));

        // Bundle order (course_id = null) + NexPilot add-on order
        $c1 = Course::create(['title' => 'Bundle C1', 'price' => 400, 'status' => Course::STATUS_PUBLISHED]);
        $c2 = Course::create(['title' => 'Bundle C2', 'price' => 600, 'status' => Course::STATUS_PUBLISHED]);
        $bundle = CourseBundle::create([
            'title' => 'Test Combo',
            'slug' => 'test-combo',
            'regular_price' => 1000,
            'sale_price' => 500,
            'status' => 'published',
        ]);

        // Bundle order with 2 courses (paid 500 => 200 to C1 (40%), 300 to C2 (60%))
        $bundleOrder = Order::create([
            'order_number' => Order::generateOrderNumber(),
            'user_id' => $this->student->id,
            'course_id' => $c1->id,
            'bundle_id' => $bundle->id,
            'original_price' => 1000,
            'discount_amount' => 500,
            'final_amount' => 500,
            'payment_status' => Order::PAYMENT_PAID,
            'order_status' => Order::ORDER_COMPLETED,
            'payment_method' => 'manual_cash',
        ]);
        OrderItem::create(['order_id' => $bundleOrder->id, 'course_id' => $c1->id, 'price' => 400]);
        OrderItem::create(['order_id' => $bundleOrder->id, 'course_id' => $c2->id, 'price' => 600]);

        // Also verify OrderRevenueAllocator works cleanly when course_id is null on a bundle order
        $bundleOrderNullCourse = clone $bundleOrder;
        $bundleOrderNullCourse->course_id = null;
        $bundleOrderNullCourse->setRelation('items', $bundleOrder->items()->get());
        $nullCourseAlloc = OrderRevenueAllocator::allocate($bundleOrderNullCourse);
        $this->assertEquals(200.0, $nullCourseAlloc['items'][0]['net_share']);
        $this->assertEquals(300.0, $nullCourseAlloc['items'][1]['net_share']);

        // Order with NexPilot add-on: course 400 + nexpilot 100 = 500 final_amount
        $npOrder = Order::create([
            'order_number' => Order::generateOrderNumber(),
            'user_id' => $this->student->id,
            'course_id' => $c1->id,
            'original_price' => 400,
            'discount_amount' => 0,
            'final_amount' => 500,
            'has_nexpilot' => true,
            'nexpilot_price' => 100,
            'payment_status' => Order::PAYMENT_PAID,
            'order_status' => Order::ORDER_COMPLETED,
            'payment_method' => 'shurjopay',
        ]);
        OrderItem::create(['order_id' => $npOrder->id, 'course_id' => $c1->id, 'price' => 400]);

        Sanctum::actingAs($this->admin);
        $res = $this->getJson('/api/admin/analytics?source=live');
        $res->assertStatus(200);

        $salesByCourse = collect($res->json('course_sales'))->keyBy('id');
        // C1 = 200 (bundle) + 400 (npOrder course portion) = 600
        $this->assertEquals(2, $salesByCourse[$c1->id]['units_sold']);
        $this->assertEquals(600.0, (float) $salesByCourse[$c1->id]['net_revenue']);
        // C2 = 300 (bundle)
        $this->assertEquals(1, $salesByCourse[$c2->id]['units_sold']);
        $this->assertEquals(300.0, (float) $salesByCourse[$c2->id]['net_revenue']);
        // NexPilot = 100; Total live revenue = 600 + 300 + 100 = 1000
        $this->assertEquals(100.0, (float) $res->json('summary.live_nexpilot_revenue'));
        $this->assertEquals(1000.0, (float) $res->json('summary.live_revenue'));
    }
}
