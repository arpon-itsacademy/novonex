<?php

namespace Tests\Feature;

use App\Models\Coupon;
use App\Models\Course;
use App\Models\Order;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PerProductCouponTest extends TestCase
{
    use RefreshDatabase;

    protected User $student;
    protected Course $courseA;
    protected Course $courseB;
    protected Course $courseC;

    protected function setUp(): void
    {
        parent::setUp();

        $this->student = User::create([
            'name' => 'Coupon Student',
            'phone' => '+8801700000401',
            'email' => 'coupon-student@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->courseA = Course::create([
            'title' => 'Course A',
            'price' => 1000,
            'status' => Course::STATUS_PUBLISHED,
        ]);

        $this->courseB = Course::create([
            'title' => 'Course B',
            'price' => 1500,
            'status' => Course::STATUS_PUBLISHED,
        ]);

        $this->courseC = Course::create([
            'title' => 'Course C',
            'price' => 200,
            'status' => Course::STATUS_PUBLISHED,
        ]);
    }

    public function test_fixed_coupon_applies_per_product_with_item_price_cap(): void
    {
        Coupon::create([
            'code' => 'FLAT300',
            'title' => 'Flat 300 Per Product',
            'discount_type' => Coupon::TYPE_FIXED,
            'discount_amount' => 300,
            'scope_type' => Coupon::SCOPE_ALL,
            'user_restriction_type' => Coupon::USER_ALL,
            'usage_limit_per_user' => 5,
            'is_active' => true,
        ]);

        Sanctum::actingAs($this->student);

        // Cart subtotal: 1000 + 1500 + 200 = 2700
        // Per-product discounts: 300 + 300 + 200 (capped at price of Course C) = 800
        // Final price: 2700 - 800 = 1900
        $res = $this->postJson('/api/coupons/validate', [
            'code' => 'FLAT300',
            'course_ids' => [$this->courseA->id, $this->courseB->id, $this->courseC->id],
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('valid', true)
            ->assertJsonPath('per_product', true)
            ->assertJsonPath('qualifying_courses_count', 3)
            ->assertJsonPath('calculated_discount', 800)
            ->assertJsonPath('final_price', 1900);

        // Checkout with the same cart should persist 800 coupon_discount and 1900 final_amount
        $checkoutRes = $this->postJson('/api/orders/checkout', [
            'course_ids' => [$this->courseA->id, $this->courseB->id, $this->courseC->id],
            'payment_method' => 'manual_bkash',
            'transaction_ref' => 'TRXPERPROD1',
            'sender_phone' => '01700000401',
            'coupon_code' => 'FLAT300',
        ]);

        $checkoutRes->assertStatus(201);
        $order = Order::latest('id')->firstOrFail();
        $this->assertEquals(800.0, (float) $order->coupon_discount);
        $this->assertEquals(1900.0, (float) $order->final_amount);
    }

    public function test_percentage_coupon_applies_per_product_with_per_product_max_cap(): void
    {
        $courseBig = Course::create([
            'title' => 'Course Big',
            'price' => 2000,
            'status' => Course::STATUS_PUBLISHED,
        ]);

        Coupon::create([
            'code' => 'PCT20CAP',
            'title' => '20% Off Max 250 Per Product',
            'discount_type' => Coupon::TYPE_PERCENTAGE,
            'discount_amount' => 20,
            'max_discount_amount' => 250,
            'scope_type' => Coupon::SCOPE_ALL,
            'user_restriction_type' => Coupon::USER_ALL,
            'usage_limit_per_user' => 5,
            'is_active' => true,
        ]);

        Sanctum::actingAs($this->student);

        // Course A (1000): 20% = 200 (<= 250) -> 200
        // Course Big (2000): 20% = 400 (capped at 250) -> 250
        // Total discount = 450, Final = 3000 - 450 = 2550
        $res = $this->postJson('/api/coupons/validate', [
            'code' => 'PCT20CAP',
            'course_ids' => [$this->courseA->id, $courseBig->id],
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('valid', true)
            ->assertJsonPath('qualifying_courses_count', 2)
            ->assertJsonPath('calculated_discount', 450)
            ->assertJsonPath('final_price', 2550);
    }

    public function test_scoped_coupon_only_discounts_qualifying_products(): void
    {
        $coupon = Coupon::create([
            'code' => 'ONLYA300',
            'title' => '300 Off Course A Only',
            'discount_type' => Coupon::TYPE_FIXED,
            'discount_amount' => 300,
            'scope_type' => Coupon::SCOPE_COURSE,
            'user_restriction_type' => Coupon::USER_ALL,
            'usage_limit_per_user' => 5,
            'is_active' => true,
        ]);
        $coupon->courses()->sync([$this->courseA->id]);

        Sanctum::actingAs($this->student);

        // Cart has Course A (1000) + Course B (1500) = 2500
        // Only Course A qualifies -> discount = 300, final = 2200
        $res = $this->postJson('/api/coupons/validate', [
            'code' => 'ONLYA300',
            'course_ids' => [$this->courseA->id, $this->courseB->id],
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('valid', true)
            ->assertJsonPath('qualifying_courses_count', 1)
            ->assertJsonPath('calculated_discount', 300)
            ->assertJsonPath('final_price', 2200);
    }
}
