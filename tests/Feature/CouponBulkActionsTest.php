<?php

namespace Tests\Feature;

use App\Models\Coupon;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CouponBulkActionsTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Coupon Admin',
            'phone' => '+8801700003001',
            'email' => 'coupon-admin@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_ADMIN,
            'status' => User::STATUS_ACTIVE,
        ]);

        Coupon::ensureTableExists();
    }

    protected function makeCoupon(string $code, bool $active = true): Coupon
    {
        return Coupon::create([
            'code' => $code,
            'title' => $code,
            'discount_type' => 'fixed',
            'discount_amount' => 100,
            'scope_type' => 'all',
            'user_restriction_type' => 'all',
            'usage_limit_per_user' => 1,
            'times_used' => 0,
            'is_active' => $active,
            'created_by' => $this->admin->id,
        ]);
    }

    public function test_admin_can_bulk_activate_deactivate_trash_restore_force_delete_and_empty_trash(): void
    {
        $c1 = $this->makeCoupon('BULK100', true);
        $c2 = $this->makeCoupon('BULK200', true);
        $c3 = $this->makeCoupon('BULK300', false);

        Sanctum::actingAs($this->admin);

        // 1. Bulk deactivate
        $this->postJson('/api/admin/coupons/bulk-action', [
            'action' => 'deactivate',
            'coupon_ids' => [$c1->id, $c2->id],
        ])->assertStatus(200)->assertJsonPath('affected_count', 2);

        $this->assertFalse((bool) $c1->fresh()->is_active);
        $this->assertFalse((bool) $c2->fresh()->is_active);

        // 2. Bulk activate
        $this->postJson('/api/admin/coupons/bulk-action', [
            'action' => 'activate',
            'coupon_ids' => [$c1->id, $c3->id],
        ])->assertStatus(200)->assertJsonPath('affected_count', 2);

        $this->assertTrue((bool) $c1->fresh()->is_active);
        $this->assertTrue((bool) $c3->fresh()->is_active);

        // 3. Bulk move to trash
        $this->postJson('/api/admin/coupons/bulk-action', [
            'action' => 'trash',
            'coupon_ids' => [$c1->id, $c2->id, $c3->id],
        ])->assertStatus(200)->assertJsonPath('affected_count', 3);

        $this->assertEquals(0, Coupon::count());
        $this->assertEquals(3, Coupon::onlyTrashed()->count());

        // 4. Bulk restore
        $this->postJson('/api/admin/coupons/bulk-action', [
            'action' => 'restore',
            'coupon_ids' => [$c1->id],
        ])->assertStatus(200)->assertJsonPath('affected_count', 1);

        $this->assertEquals(1, Coupon::count());
        $this->assertEquals(2, Coupon::onlyTrashed()->count());

        // 5. Bulk force delete
        $this->postJson('/api/admin/coupons/bulk-action', [
            'action' => 'force_delete',
            'coupon_ids' => [$c2->id],
        ])->assertStatus(200)->assertJsonPath('affected_count', 1);

        $this->assertNull(Coupon::withTrashed()->find($c2->id));
        $this->assertEquals(1, Coupon::onlyTrashed()->count());

        // 6. Empty trash
        $this->postJson('/api/admin/coupons/bulk-action', [
            'action' => 'empty_trash',
        ])->assertStatus(200)->assertJsonPath('affected_count', 1);

        $this->assertEquals(0, Coupon::onlyTrashed()->count());
        $this->assertNotNull(Coupon::find($c1->id));
    }

    public function test_custom_role_without_marketing_coupons_cannot_run_bulk_actions(): void
    {
        $c1 = $this->makeCoupon('PROTECTED10', true);

        $role = Role::create([
            'name' => 'Course Only',
            'slug' => 'course-only',
            'permissions' => ['courses.view'],
            'is_system' => false,
        ]);

        $staff = User::create([
            'name' => 'Course Staff',
            'phone' => '+8801700003002',
            'email' => 'course-staff-coupon@example.com',
            'password' => Hash::make('password123'),
            'role' => 'custom',
            'custom_role_id' => $role->id,
            'status' => User::STATUS_ACTIVE,
        ]);

        Sanctum::actingAs($staff);

        $this->postJson('/api/admin/coupons/bulk-action', [
            'action' => 'trash',
            'coupon_ids' => [$c1->id],
        ])->assertStatus(403);

        $this->assertNotNull(Coupon::find($c1->id));
    }
}
