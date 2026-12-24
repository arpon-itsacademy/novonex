<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\LegacyWooOrder;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminOnlyEarningsAccessTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $customRoleStaff;
    protected User $teacher;
    protected User $student;
    protected Course $course;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Super Admin',
            'phone' => '+8801700000901',
            'email' => 'super-admin@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_ADMIN,
            'status' => User::STATUS_ACTIVE,
        ]);

        // Custom role even with wildcard '*' and legacy 'analytics.view' permission
        $customRole = Role::create([
            'name' => 'Operations Manager',
            'slug' => 'operations-manager',
            'description' => 'Staff manager with broad permissions',
            'permissions' => ['*', 'analytics.view', 'orders.view', 'courses.view'],
            'is_system' => false,
        ]);

        $this->customRoleStaff = User::create([
            'name' => 'Staff Manager',
            'phone' => '+8801700000902',
            'email' => 'staff-manager@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'custom_role_id' => $customRole->id,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->teacher = User::create([
            'name' => 'Course Teacher',
            'phone' => '+8801700000903',
            'email' => 'teacher-sec@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_TEACHER,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->student = User::create([
            'name' => 'Regular Student',
            'phone' => '+8801700000904',
            'email' => 'student-sec@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->course = Course::create([
            'title' => 'Data Structures and Algorithms 1 (Nex-5265)',
            'price' => 500,
            'status' => Course::STATUS_PUBLISHED,
            'instructor_id' => $this->teacher->id,
        ]);

        $order = Order::create([
            'order_number' => 'ORD-SEC-001',
            'user_id' => $this->student->id,
            'course_id' => $this->course->id,
            'original_price' => 500,
            'discount_amount' => 0,
            'final_amount' => 500,
            'payment_status' => Order::PAYMENT_PAID,
            'order_status' => Order::ORDER_COMPLETED,
            'payment_method' => 'shurjopay',
        ]);
        OrderItem::create([
            'order_id' => $order->id,
            'course_id' => $this->course->id,
            'price' => 500,
        ]);

        LegacyWooOrder::ensureTableExists();
        LegacyWooOrder::create([
            'source_site' => 'novonex.tech',
            'wc_order_id' => 55001,
            'order_number' => 'NVX-55001',
            'status' => 'completed',
            'payment_status' => 'paid',
            'customer_name' => 'Legacy Buyer',
            'customer_phone' => '01711111111',
            'customer_email' => 'legacy@example.com',
            'subtotal' => 450,
            'discount_total' => 0,
            'total' => 450,
            'payment_method' => 'woo_bkash',
            'items_count' => 1,
            'items_summary' => 'Data Structures and Algorithms 1 (Nex-5265)',
            'items' => [['product_id' => 1, 'name' => 'Data Structures and Algorithms 1 (Nex-5265)', 'quantity' => 1, 'subtotal' => 450, 'total' => 450]],
            'ordered_at' => '2026-08-01 10:00:00',
        ]);
    }

    public function test_non_admin_users_including_custom_roles_are_blocked_from_all_earnings_endpoints(): void
    {
        $nonAdmins = [
            'custom_role_staff' => $this->customRoleStaff,
            'teacher' => $this->teacher,
            'student' => $this->student,
        ];

        foreach ($nonAdmins as $label => $user) {
            Sanctum::actingAs($user);

            $this->getJson('/api/admin/analytics')
                ->assertStatus(403, "Expected 403 for {$label} on /api/admin/analytics");

            $this->getJson('/api/admin/teachers-earnings/targets')
                ->assertStatus(403, "Expected 403 for {$label} on /api/admin/teachers-earnings/targets");

            $this->getJson("/api/admin/teachers-earnings/report?type=course&id={$this->course->id}&percentage=40")
                ->assertStatus(403, "Expected 403 for {$label} on /api/admin/teachers-earnings/report");

            $this->get("/api/admin/teachers-earnings/export-csv?type=course&id={$this->course->id}&percentage=40")
                ->assertStatus(403, "Expected 403 for {$label} on /api/admin/teachers-earnings/export-csv");

            $this->getJson('/api/admin/legacy-orders')
                ->assertStatus(403, "Expected 403 for {$label} on /api/admin/legacy-orders");

            $this->getJson('/api/admin/legacy-orders/summary')
                ->assertStatus(403, "Expected 403 for {$label} on /api/admin/legacy-orders/summary");

            $this->postJson('/api/admin/legacy-orders/import', ['orders' => []])
                ->assertStatus(403, "Expected 403 for {$label} on /api/admin/legacy-orders/import");

            $this->get('/api/admin/legacy-orders/export-csv')
                ->assertStatus(403, "Expected 403 for {$label} on /api/admin/legacy-orders/export-csv");
        }
    }

    public function test_custom_role_dashboard_only_mode_returns_no_revenue_or_earnings_data(): void
    {
        Sanctum::actingAs($this->customRoleStaff);

        $response = $this->getJson('/api/admin/analytics?dashboard_only=1')
            ->assertStatus(200)
            ->assertJsonPath('can_view_earnings', false)
            ->assertJsonStructure([
                'can_view_earnings',
                'summary' => [
                    'total_pending_orders',
                    'total_students',
                    'total_teachers',
                    'total_courses',
                    'published_courses',
                    'draft_courses',
                ],
                'recent_students',
            ]);

        $payload = $response->json();
        $summary = $payload['summary'] ?? [];
        $forbiddenTopLevelKeys = [
            'daily_trends',
            'monthly_trends',
            'course_sales',
            'legacy_product_sales',
            'recent_orders',
            'legacy_summary',
        ];
        $forbiddenSummaryKeys = [
            'total_revenue',
            'live_revenue',
            'live_nexpilot_revenue',
            'legacy_revenue',
            'today_revenue',
            'yesterday_revenue',
            'this_month_revenue',
            'last_month_revenue',
            'period_revenue',
            'total_paid_orders',
        ];

        foreach ($forbiddenTopLevelKeys as $key) {
            $this->assertArrayNotHasKey($key, $payload, "Revenue key '{$key}' must not be exposed to non-admin users.");
        }
        foreach ($forbiddenSummaryKeys as $key) {
            $this->assertArrayNotHasKey($key, $summary, "Summary revenue key '{$key}' must not be exposed to non-admin users.");
        }

        // Teachers and regular students must still get 403 even with dashboard_only=1
        Sanctum::actingAs($this->teacher);
        $this->getJson('/api/admin/analytics?dashboard_only=1')->assertStatus(403);

        Sanctum::actingAs($this->student);
        $this->getJson('/api/admin/analytics?dashboard_only=1')->assertStatus(403);
    }

    public function test_role_permission_catalog_does_not_expose_analytics_or_earnings_permissions(): void
    {
        $catalog = Role::permissionCatalog();
        $this->assertArrayNotHasKey('analytics', $catalog);

        $allPermissionKeys = [];
        foreach ($catalog as $module) {
            foreach ($module['permissions'] ?? [] as $permKey => $label) {
                $allPermissionKeys[] = $permKey;
            }
        }

        $this->assertNotContains('analytics.view', $allPermissionKeys);
    }

    public function test_admin_retains_full_access_to_all_earnings_and_analytics_endpoints(): void
    {
        Sanctum::actingAs($this->admin);

        $this->getJson('/api/admin/analytics?source=combined&period=all_time')
            ->assertStatus(200)
            ->assertJsonPath('summary.total_revenue', 950);

        $this->getJson('/api/admin/teachers-earnings/targets')
            ->assertStatus(200);

        $this->getJson("/api/admin/teachers-earnings/report?type=course&id={$this->course->id}&percentage=50&source=combined")
            ->assertStatus(200)
            ->assertJsonPath('summary.total_net_revenue', 950)
            ->assertJsonPath('summary.instructor_payable', 475);

        $this->getJson('/api/admin/legacy-orders')
            ->assertStatus(200);

        $this->getJson('/api/admin/legacy-orders/summary')
            ->assertStatus(200)
            ->assertJsonPath('completed_revenue', 450);
    }
}
