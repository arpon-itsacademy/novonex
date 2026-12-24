<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Order;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CustomRoleAdminEscalationTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $secondAdmin;
    protected User $customStaff;
    protected User $student;
    protected Role $staffRole;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Primary Admin',
            'phone' => '+8801700001001',
            'email' => 'primary-admin@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_ADMIN,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->secondAdmin = User::create([
            'name' => 'Secondary Admin',
            'phone' => '+8801700001002',
            'email' => 'secondary-admin@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_ADMIN,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->staffRole = Role::create([
            'name' => 'User Manager',
            'slug' => 'user-manager',
            'description' => 'Can manage students and teachers',
            'permissions' => ['users.view', 'users.create', 'users.edit', 'users.delete', 'roles.manage', 'orders.view'],
            'is_system' => false,
        ]);

        $this->customStaff = User::create([
            'name' => 'Custom Staff User',
            'phone' => '+8801700001003',
            'email' => 'custom-staff@example.com',
            'password' => Hash::make('password123'),
            'role' => 'custom',
            'custom_role_id' => $this->staffRole->id,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->student = User::create([
            'name' => 'Normal Student',
            'phone' => '+8801700001004',
            'email' => 'normal-student@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);
    }

    public function test_custom_role_user_cannot_create_an_admin_account(): void
    {
        Sanctum::actingAs($this->customStaff);

        $this->postJson('/api/admin/users', [
            'name' => 'Rogue Admin',
            'phone' => '01700001099',
            'email' => 'rogue-admin@example.com',
            'password' => 'secret123',
            'role' => 'admin',
            'status' => 'active',
        ])->assertStatus(403);

        $this->assertDatabaseMissing('users', ['email' => 'rogue-admin@example.com']);
    }

    public function test_custom_role_user_cannot_promote_self_or_others_to_admin(): void
    {
        Sanctum::actingAs($this->customStaff);

        // Cannot promote student via changeRole
        $this->postJson("/api/admin/users/{$this->student->id}/role", [
            'role' => 'admin',
        ])->assertStatus(403);

        // Cannot promote self via changeRole
        $this->postJson("/api/admin/users/{$this->customStaff->id}/role", [
            'role' => 'admin',
        ])->assertStatus(403);

        // Cannot promote student via update endpoint
        $this->putJson("/api/admin/users/{$this->student->id}", [
            'name' => $this->student->name,
            'email' => $this->student->email,
            'phone' => $this->student->phone,
            'role' => 'admin',
        ])->assertStatus(403);

        // Cannot promote self via update endpoint
        $this->putJson("/api/admin/users/{$this->customStaff->id}", [
            'name' => $this->customStaff->name,
            'email' => $this->customStaff->email,
            'phone' => $this->customStaff->phone,
            'role' => 'admin',
        ])->assertStatus(403);

        $this->assertEquals(User::ROLE_STUDENT, $this->student->fresh()->role);
        $this->assertEquals('custom', $this->customStaff->fresh()->role);
    }

    public function test_custom_role_user_cannot_modify_deactivate_or_delete_existing_admin_accounts(): void
    {
        Sanctum::actingAs($this->customStaff);

        // Cannot edit admin profile or reset admin password
        $this->putJson("/api/admin/users/{$this->secondAdmin->id}", [
            'name' => 'Hijacked Admin',
            'email' => $this->secondAdmin->email,
            'phone' => $this->secondAdmin->phone,
            'password' => 'hijacked123',
        ])->assertStatus(403);

        // Cannot demote admin
        $this->postJson("/api/admin/users/{$this->secondAdmin->id}/role", [
            'role' => 'student',
        ])->assertStatus(403);

        // Cannot deactivate admin
        $this->postJson("/api/admin/users/{$this->secondAdmin->id}/status")
            ->assertStatus(403);

        // Cannot update admin avatar
        $this->postJson("/api/admin/users/{$this->secondAdmin->id}/avatar", [
            'photo_url' => 'https://example.com/pwn.jpg',
        ])->assertStatus(403);

        // Cannot delete admin
        $this->deleteJson("/api/admin/users/{$this->secondAdmin->id}")
            ->assertStatus(403);

        $freshAdmin = $this->secondAdmin->fresh();
        $this->assertNotNull($freshAdmin);
        $this->assertEquals(User::ROLE_ADMIN, $freshAdmin->role);
        $this->assertEquals(User::STATUS_ACTIVE, $freshAdmin->status);
        $this->assertTrue(Hash::check('password123', $freshAdmin->password));
    }

    public function test_custom_role_user_can_still_create_and_manage_non_admin_users(): void
    {
        Sanctum::actingAs($this->customStaff);

        $this->postJson('/api/admin/users', [
            'name' => 'New Teacher',
            'phone' => '01700001088',
            'email' => 'new-teacher@example.com',
            'password' => 'secret123',
            'role' => 'teacher',
            'status' => 'active',
        ])->assertStatus(201);

        $this->postJson("/api/admin/users/{$this->student->id}/role", [
            'role' => 'teacher',
        ])->assertStatus(200);

        $this->assertEquals(User::ROLE_TEACHER, $this->student->fresh()->role);
    }

    public function test_custom_role_creation_and_update_strip_wildcard_and_analytics_permissions(): void
    {
        Sanctum::actingAs($this->customStaff);

        $res = $this->postJson('/api/admin/roles', [
            'name' => 'Sneaky Role',
            'permissions' => ['*', 'analytics.view', 'orders.manage', 'courses.view'],
        ])->assertStatus(201);

        $permissions = $res->json('role.permissions');
        $this->assertContains('courses.view', $permissions);
        $this->assertNotContains('*', $permissions);
        $this->assertNotContains('analytics.view', $permissions);
        $this->assertNotContains('orders.manage', $permissions);
    }

    public function test_custom_role_user_cannot_approve_reject_cancel_or_bulk_update_orders(): void
    {
        $course = Course::create([
            'title' => 'Security Test Course',
            'price' => 500,
            'status' => Course::STATUS_PUBLISHED,
        ]);

        $order = Order::create([
            'order_number' => 'ORD-LOCK-001',
            'user_id' => $this->student->id,
            'course_id' => $course->id,
            'original_price' => 500,
            'discount_amount' => 0,
            'final_amount' => 500,
            'payment_status' => Order::PAYMENT_PENDING,
            'order_status' => Order::ORDER_PENDING,
            'payment_method' => 'manual_bkash',
        ]);

        // Custom role user can view orders read-only
        Sanctum::actingAs($this->customStaff);
        $this->getJson('/api/admin/orders')->assertStatus(200);

        // Cannot approve, reject, cancel, change status, or bulk update
        $this->postJson("/api/admin/orders/{$order->id}/confirm-payment")
            ->assertStatus(403);

        $this->postJson("/api/admin/orders/{$order->id}/reject-payment", ['reason' => 'Fake'])
            ->assertStatus(403);

        $this->postJson("/api/admin/orders/{$order->id}/status", ['payment_status' => 'paid'])
            ->assertStatus(403);

        $this->putJson("/api/admin/orders/{$order->id}/status", ['payment_status' => 'cancelled'])
            ->assertStatus(403);

        $this->postJson('/api/admin/orders/bulk-status', [
            'order_ids' => [$order->id],
            'payment_status' => 'paid',
        ])->assertStatus(403);

        $this->postJson('/api/admin/orders/bulk-status', [
            'order_ids' => [$order->id],
            'payment_status' => 'cancelled',
        ])->assertStatus(403);

        // Order remains untouched
        $this->assertEquals(Order::PAYMENT_PENDING, $order->fresh()->payment_status);

        // Real admin CAN approve and cancel normally
        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/orders/{$order->id}/confirm-payment")
            ->assertStatus(200);
        $this->assertEquals(Order::PAYMENT_PAID, $order->fresh()->payment_status);

        $this->postJson("/api/admin/orders/{$order->id}/status", ['payment_status' => 'cancelled'])
            ->assertStatus(200);
        $this->assertEquals(Order::PAYMENT_CANCELLED, $order->fresh()->payment_status);
    }

    public function test_real_admin_can_still_create_and_promote_admin_users(): void
    {
        Sanctum::actingAs($this->admin);

        $this->postJson('/api/admin/users', [
            'name' => 'Legit Admin',
            'phone' => '01700001077',
            'email' => 'legit-admin@example.com',
            'password' => 'secret123',
            'role' => 'admin',
            'status' => 'active',
        ])->assertStatus(201);

        $this->postJson("/api/admin/users/{$this->student->id}/role", [
            'role' => 'admin',
        ])->assertStatus(200);

        $this->assertEquals(User::ROLE_ADMIN, $this->student->fresh()->role);
    }
}
