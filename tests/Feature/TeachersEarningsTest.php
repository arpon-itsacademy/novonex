<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\CourseBundle;
use App\Models\LegacyWooOrder;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TeachersEarningsTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $teacher;
    protected User $student;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin Payroll',
            'phone' => '+8801700000601',
            'email' => 'admin-te@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_ADMIN,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->teacher = User::create([
            'name' => 'Dr. Physics Teacher',
            'phone' => '+8801700000602',
            'email' => 'teacher-te@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_TEACHER,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->student = User::create([
            'name' => 'Rahim Student',
            'phone' => '+8801700000603',
            'email' => 'rahim@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);
    }

    public function test_teachers_earnings_targets_report_and_csv_export_with_proportional_cart_discount(): void
    {
        $courseA = Course::create([
            'title' => 'Physics Mastery',
            'price' => 500,
            'status' => Course::STATUS_PUBLISHED,
            'instructor_id' => $this->teacher->id,
        ]);
        $courseB = Course::create([
            'title' => 'Chemistry Mastery',
            'price' => 500,
            'status' => Course::STATUS_PUBLISHED,
        ]);

        $bundle = CourseBundle::create([
            'title' => 'Science Combo',
            'slug' => 'science-combo',
            'regular_price' => 1000,
            'sale_price' => 600,
            'status' => 'published',
        ]);

        // Multi-course order: Course A (500) + Course B (500) = 1000, minus discount & points => 700 paid
        // Proportional share: Course A gets 350.00 (50%), Course B gets 350.00 (50%)
        $cartOrder = Order::create([
            'order_number' => 'ORD-TE-001',
            'user_id' => $this->student->id,
            'course_id' => $courseA->id,
            'original_price' => 1000,
            'discount_amount' => 100,
            'coupon_code' => 'SAVE100',
            'coupon_discount' => 100,
            'points_redeemed' => 100,
            'points_discount' => 100,
            'final_amount' => 700,
            'payment_status' => Order::PAYMENT_PAID,
            'order_status' => Order::ORDER_COMPLETED,
            'payment_method' => 'manual_bkash',
        ]);
        OrderItem::create(['order_id' => $cartOrder->id, 'course_id' => $courseA->id, 'price' => 500]);
        OrderItem::create(['order_id' => $cartOrder->id, 'course_id' => $courseB->id, 'price' => 500]);
        Payment::create([
            'order_id' => $cartOrder->id,
            'transaction_ref' => 'BKASH999',
            'sender_phone' => '01700000603',
            'amount' => 700,
            'payment_method' => 'manual_bkash',
            'status' => Payment::STATUS_APPROVED,
        ]);

        // Bundle order: paid 600
        $bundleOrder = Order::create([
            'order_number' => 'MAN-TE-002',
            'user_id' => $this->student->id,
            'course_id' => $courseA->id,
            'bundle_id' => $bundle->id,
            'original_price' => 1000,
            'discount_amount' => 400,
            'final_amount' => 600,
            'payment_status' => Order::PAYMENT_PAID,
            'order_status' => Order::ORDER_COMPLETED,
            'payment_method' => 'manual_cash',
        ]);
        OrderItem::create(['order_id' => $bundleOrder->id, 'course_id' => $courseA->id, 'price' => 500]);
        OrderItem::create(['order_id' => $bundleOrder->id, 'course_id' => $courseB->id, 'price' => 500]);

        // Also seed 1 legacy WooCommerce order
        LegacyWooOrder::ensureTableExists();
        LegacyWooOrder::create([
            'source_site' => 'beta.novonex.tech',
            'wc_order_id' => 9001,
            'order_number' => 'WC-9001',
            'status' => 'completed',
            'payment_status' => 'paid',
            'customer_name' => 'Old Site Buyer',
            'customer_phone' => '01799999999',
            'customer_email' => 'old@example.com',
            'subtotal' => 317,
            'discount_total' => 0,
            'total' => 317,
            'payment_method' => 'woo_bkash',
            'items_count' => 1,
            'items_summary' => 'Physics (Nex-5252)',
            'items' => [['product_id' => 11186, 'name' => 'Physics (Nex-5252)', 'quantity' => 1, 'subtotal' => 317, 'total' => 317]],
            'ordered_at' => '2025-05-10 12:00:00',
        ]);

        Sanctum::actingAs($this->admin);

        // 1. Searchable targets list (most recently created course appears first by default)
        $targetsRes = $this->getJson('/api/admin/teachers-earnings/targets');
        $targetsRes->assertStatus(200)
            ->assertJsonPath('counts.courses', 2)
            ->assertJsonPath('counts.bundles', 1)
            ->assertJsonPath('counts.legacy_products', 1)
            ->assertJsonPath('targets.0.id', $courseB->id)
            ->assertJsonPath('targets.1.id', $courseA->id);

        // 2. Course A report at 40% instructor share
        // Course A total net = 350 (cart) + 300 (bundle 50%) = 650.00
        // Instructor 40% = 260.00, Platform 60% = 390.00
        $reportRes = $this->getJson("/api/admin/teachers-earnings/report?type=course&id={$courseA->id}&percentage=40");
        $reportRes->assertStatus(200)
            ->assertJsonPath('target.title', 'Physics Mastery')
            ->assertJsonPath('summary.total_orders', 2)
            ->assertJsonPath('summary.total_net_revenue', 650)
            ->assertJsonPath('summary.instructor_percentage', 40)
            ->assertJsonPath('summary.platform_percentage', 60)
            ->assertJsonPath('summary.instructor_payable', 260)
            ->assertJsonPath('summary.platform_earning', 390);

        // 3. Bundle report at 30% instructor share (600 * 30% = 180, platform = 420)
        $bundleRes = $this->getJson("/api/admin/teachers-earnings/report?type=bundle&id={$bundle->id}&percentage=30");
        $bundleRes->assertStatus(200)
            ->assertJsonPath('summary.total_net_revenue', 600)
            ->assertJsonPath('summary.instructor_payable', 180)
            ->assertJsonPath('summary.platform_earning', 420);

        // 4. CSV export contains student, amounts, platform earning, and instructor payable
        $csvRes = $this->get("/api/admin/teachers-earnings/export-csv?type=course&id={$courseA->id}&percentage=40");
        $csvRes->assertStatus(200);
        $csv = $csvRes->streamedContent();
        $this->assertStringContainsString('Physics Mastery', $csv);
        $this->assertStringContainsString('Dr. Physics Teacher', $csv);
        $this->assertStringContainsString('Rahim Student', $csv);
        $this->assertStringContainsString('ORD-TE-001', $csv);
        $this->assertStringContainsString('BKASH999', $csv);
        $this->assertStringContainsString('260.00', $csv);
        $this->assertStringContainsString('390.00', $csv);
        $this->assertStringContainsString('650.00', $csv);
    }

    public function test_live_course_automatically_merges_matching_old_woocommerce_orders_in_teachers_earnings_and_analytics(): void
    {
        $dsaCourse = Course::create([
            'title' => 'Data Structures and Algorithms 1 (Nex-5265)',
            'price' => 459,
            'status' => Course::STATUS_DRAFT,
            'instructor_id' => $this->teacher->id,
        ]);

        // 1 live order on nexcourses.com (paid 459)
        $liveOrder = Order::create([
            'order_number' => 'ORD-DSA-LIVE',
            'user_id' => $this->student->id,
            'course_id' => $dsaCourse->id,
            'original_price' => 459,
            'discount_amount' => 0,
            'final_amount' => 459,
            'payment_status' => Order::PAYMENT_PAID,
            'order_status' => Order::ORDER_COMPLETED,
            'payment_method' => 'shurjopay',
        ]);
        OrderItem::create(['order_id' => $liveOrder->id, 'course_id' => $dsaCourse->id, 'price' => 459]);

        // 1 old WooCommerce order on novonex.tech for the exact same course (paid 427)
        LegacyWooOrder::ensureTableExists();
        LegacyWooOrder::create([
            'source_site' => 'novonex.tech',
            'wc_order_id' => 28215,
            'order_number' => 'NVX-28215',
            'status' => 'completed',
            'payment_status' => 'paid',
            'customer_name' => 'Old DSA Student',
            'customer_phone' => '01788888888',
            'customer_email' => 'olddsa@example.com',
            'subtotal' => 427,
            'discount_total' => 0,
            'total' => 427,
            'payment_method' => 'woo_bkash',
            'items_count' => 1,
            'items_summary' => 'Data Structures and Algorithms 1 (Nex-5265)',
            'items' => [['product_id' => 28215, 'name' => 'Data Structures and Algorithms 1 (Nex-5265)', 'quantity' => 1, 'subtotal' => 427, 'total' => 427]],
            'ordered_at' => '2026-10-15 14:00:00',
        ]);

        Sanctum::actingAs($this->admin);

        // Combined Teachers Earnings report: 459 + 427 = 886.00; 50% teacher share = 443.00
        $res = $this->getJson("/api/admin/teachers-earnings/report?type=course&id={$dsaCourse->id}&percentage=50&source=combined");
        $res->assertStatus(200)
            ->assertJsonPath('summary.total_orders', 2)
            ->assertJsonPath('summary.live_orders_count', 1)
            ->assertJsonPath('summary.live_net_revenue', 459)
            ->assertJsonPath('summary.legacy_orders_count', 1)
            ->assertJsonPath('summary.legacy_net_revenue', 427)
            ->assertJsonPath('summary.total_net_revenue', 886)
            ->assertJsonPath('summary.instructor_payable', 443)
            ->assertJsonPath('summary.platform_earning', 443);

        // CSV includes both students & source sites
        $csv = $this->get("/api/admin/teachers-earnings/export-csv?type=course&id={$dsaCourse->id}&percentage=50&source=combined")->streamedContent();
        $this->assertStringContainsString('ORD-DSA-LIVE', $csv);
        $this->assertStringContainsString('NVX-28215', $csv);
        $this->assertStringContainsString('Old DSA Student', $csv);
        $this->assertStringContainsString('886.00', $csv);
        $this->assertStringContainsString('443.00', $csv);

        // Combined Analytics course_sales merges old site orders without double counting in legacy_product_sales
        $analytics = $this->getJson('/api/admin/analytics?source=combined&period=all_time')->assertStatus(200);
        $dsaRow = collect($analytics->json('course_sales'))->firstWhere('id', $dsaCourse->id);
        $this->assertEquals(2, $dsaRow['units_sold']);
        $this->assertEquals(886.0, (float) $dsaRow['net_revenue']);
        $this->assertEquals(459.0, (float) $dsaRow['live_net_revenue']);
        $this->assertEquals(427.0, (float) $dsaRow['legacy_net_revenue']);
        $this->assertEmpty($analytics->json('legacy_product_sales'));
    }

    public function test_student_cannot_access_teachers_earnings_endpoints(): void
    {
        Sanctum::actingAs($this->student);

        $this->getJson('/api/admin/teachers-earnings/targets')->assertStatus(403);
        $this->getJson('/api/admin/teachers-earnings/report?type=course&id=1')->assertStatus(403);
        $this->get('/api/admin/teachers-earnings/export-csv?type=course&id=1')->assertStatus(403);
    }
}
