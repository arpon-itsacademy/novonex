<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Enrollment;
use App\Models\LegacyWooOrder;
use App\Models\Order;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class LegacyWooOrdersAccountingTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $student;
    protected Course $course;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin Accounts',
            'phone' => '+8801700000401',
            'email' => 'admin-woo@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_ADMIN,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->student = User::create([
            'name' => 'Live Student',
            'phone' => '+8801700000402',
            'email' => 'student-woo@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->course = Course::create([
            'title' => 'Live Nex-5266 Course',
            'price' => 459,
            'status' => Course::STATUS_PUBLISHED,
        ]);
    }

    public function test_admin_can_import_legacy_woo_orders_without_affecting_live_tables_and_analytics_aggregates_correctly(): void
    {
        // Create 1 live paid order on nexcourses.com
        Order::create([
            'order_number' => Order::generateOrderNumber(),
            'user_id' => $this->student->id,
            'course_id' => $this->course->id,
            'original_price' => 459,
            'discount_amount' => 0,
            'final_amount' => 459,
            'payment_status' => Order::PAYMENT_PAID,
            'order_status' => Order::ORDER_COMPLETED,
            'payment_method' => 'shurjopay',
        ]);

        $initialUsersCount = User::count();
        $initialCoursesCount = Course::count();
        $initialLiveOrdersCount = Order::count();
        $initialEnrollmentsCount = Enrollment::count();

        Sanctum::actingAs($this->admin);

        // Import batch of WooCommerce orders (completed paid, completed free, cancelled, on-hold)
        $payload = [
            'source_site' => 'beta.novonex.tech',
            'orders' => [
                [
                    'wc_order_id' => 6014,
                    'order_number' => 'WC-6014',
                    'status' => 'completed',
                    'payment_status' => 'paid',
                    'customer_name' => 'Test Buyer One',
                    'customer_email' => 'buyer1@example.com',
                    'customer_phone' => '01711111111',
                    'subtotal' => 729,
                    'discount_total' => 0,
                    'total' => 729,
                    'payment_method' => 'woo_bkash',
                    'payment_method_title' => 'bKash',
                    'items' => [
                        ['product_id' => 5698, 'name' => 'Elite Membership', 'quantity' => 1, 'subtotal' => 729, 'total' => 729],
                    ],
                    'ordered_at' => '2025-03-01 19:49:36',
                ],
                [
                    'wc_order_id' => 6033,
                    'order_number' => 'WC-6033',
                    'status' => 'completed',
                    'payment_status' => 'paid',
                    'customer_name' => 'Free Unlock',
                    'customer_email' => 'free@example.com',
                    'customer_phone' => '01722222222',
                    'subtotal' => 0,
                    'discount_total' => 0,
                    'total' => 0,
                    'payment_method' => 'free',
                    'items' => [
                        ['product_id' => 5433, 'name' => 'Coordinate Geometry (Nex-5251)', 'quantity' => 1, 'subtotal' => 0, 'total' => 0],
                    ],
                    'ordered_at' => '2025-03-01 22:40:33',
                ],
                [
                    'wc_order_id' => 16184,
                    'order_number' => 'WC-16184',
                    'status' => 'cancelled',
                    'payment_status' => 'cancelled',
                    'customer_name' => 'Cancelled User',
                    'customer_email' => 'cancel@example.com',
                    'customer_phone' => '01406038242',
                    'subtotal' => 1458,
                    'discount_total' => 0,
                    'total' => 1458,
                    'payment_method' => 'nagorikpay',
                    'items' => [
                        ['product_id' => 11401, 'name' => 'Elite 5252', 'quantity' => 2, 'subtotal' => 1458, 'total' => 1458],
                    ],
                    'ordered_at' => '2025-10-29 11:22:18',
                ],
            ],
        ];

        $importRes = $this->postJson('/api/admin/legacy-orders/import', $payload);
        $importRes->assertStatus(200)
            ->assertJsonPath('processed_count', 3)
            ->assertJsonPath('summary.total_orders', 3)
            ->assertJsonPath('summary.completed_orders', 2)
            ->assertJsonPath('summary.paid_completed_orders', 1)
            ->assertJsonPath('summary.completed_revenue', 729);

        // Re-importing the exact same orders must be idempotent (zero duplicates)
        $reImportRes = $this->postJson('/api/admin/legacy-orders/import', $payload);
        $reImportRes->assertStatus(200)
            ->assertJsonPath('summary.total_orders', 3);

        // CRITICAL SAFETY CHECK: Live production tables MUST remain completely untouched
        $this->assertEquals($initialUsersCount, User::count());
        $this->assertEquals($initialCoursesCount, Course::count());
        $this->assertEquals($initialLiveOrdersCount, Order::count());
        $this->assertEquals($initialEnrollmentsCount, Enrollment::count());

        // Verify listing & search filter
        $listRes = $this->getJson('/api/admin/legacy-orders?search=Elite&amount_type=paid_only');
        $listRes->assertStatus(200)
            ->assertJsonPath('total', 2);

        // Verify Analytics: Combined vs Live vs Legacy
        $combinedAnalytics = $this->getJson('/api/admin/analytics?source=combined&period=all_time');
        $combinedAnalytics->assertStatus(200);
        $this->assertEquals(459.0, (float) $combinedAnalytics->json('summary.live_revenue'));
        $this->assertEquals(729.0, (float) $combinedAnalytics->json('summary.legacy_revenue'));
        $this->assertEquals(1188.0, (float) $combinedAnalytics->json('summary.total_revenue'));
        $this->assertEquals(1188.0, (float) $combinedAnalytics->json('summary.period_revenue'));

        $liveOnly = $this->getJson('/api/admin/analytics?source=live&period=all_time');
        $liveOnly->assertStatus(200);
        $this->assertEquals(459.0, (float) $liveOnly->json('summary.total_revenue'));

        $legacyOnly = $this->getJson('/api/admin/analytics?source=legacy&period=all_time');
        $legacyOnly->assertStatus(200);
        $this->assertEquals(729.0, (float) $legacyOnly->json('summary.total_revenue'));
        $this->assertNotEmpty($legacyOnly->json('legacy_product_sales'));
    }

    public function test_admin_can_import_gzipped_json_file_and_export_csv(): void
    {
        Sanctum::actingAs($this->admin);

        $gzBytes = gzencode(json_encode([
            'source_site' => 'beta.novonex.tech',
            'orders' => [
                [
                    'id' => 15973,
                    'status' => 'completed',
                    'total' => '97.00',
                    'discount_total' => '0.00',
                    'payment_method' => 'nagorikpay',
                    'billing' => ['email' => 'test@example.com', 'phone' => '01714417404'],
                    'line_items' => [
                        ['product_id' => 8791, 'name' => 'SPL Question Solve', 'quantity' => 1, 'subtotal' => '97.00', 'total' => '97.00'],
                    ],
                    'date_created' => '2025-09-04T16:10:11',
                ],
            ],
        ]));

        $file = UploadedFile::fake()->createWithContent('orders.json.gz', $gzBytes);

        $this->post('/api/admin/legacy-orders/import', [
            'file' => $file,
        ])->assertStatus(200)
            ->assertJsonPath('processed_count', 1)
            ->assertJsonPath('summary.completed_revenue', 97);

        $this->assertDatabaseHas('legacy_woo_orders', [
            'wc_order_id' => 15973,
            'order_number' => 'WC-15973',
            'payment_status' => LegacyWooOrder::PAYMENT_PAID,
        ]);

        // CSV Export works
        $csvRes = $this->get('/api/admin/legacy-orders/export-csv');
        $csvRes->assertStatus(200);
        $this->assertStringContainsString('WC-15973', $csvRes->streamedContent());
    }

    public function test_student_cannot_access_legacy_orders_endpoints(): void
    {
        Sanctum::actingAs($this->student);

        $this->getJson('/api/admin/legacy-orders')->assertStatus(403);
        $this->postJson('/api/admin/legacy-orders/import', ['orders' => []])->assertStatus(403);
        $this->get('/api/admin/legacy-orders/export-csv')->assertStatus(403);
    }
}
