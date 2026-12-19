<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BulkOrderStatusTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $student1;
    protected User $student2;
    protected Course $course;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin Bulk',
            'phone' => '+8801700000201',
            'email' => 'admin-bulk@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_ADMIN,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->student1 = User::create([
            'name' => 'Student One',
            'phone' => '+8801700000202',
            'email' => 'student1-bulk@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->student2 = User::create([
            'name' => 'Student Two',
            'phone' => '+8801700000203',
            'email' => 'student2-bulk@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->course = Course::create([
            'title' => 'Bulk Test Course',
            'price' => 1500,
            'status' => Course::STATUS_PUBLISHED,
        ]);
    }

    protected function createOrderFor(User $user, string $paymentStatus = Order::PAYMENT_PENDING): Order
    {
        $order = Order::create([
            'order_number' => Order::generateOrderNumber(),
            'user_id' => $user->id,
            'course_id' => $this->course->id,
            'original_price' => 1500,
            'discount_amount' => 0,
            'final_amount' => 1500,
            'payment_status' => $paymentStatus,
            'order_status' => Order::ORDER_PROCESSING,
            'payment_method' => 'manual_bkash',
        ]);

        Payment::create([
            'order_id' => $order->id,
            'transaction_ref' => 'TRX' . rand(10000, 99999),
            'sender_phone' => $user->phone,
            'amount' => 1500,
            'payment_method' => 'manual_bkash',
            'status' => Payment::STATUS_PENDING,
        ]);

        return $order;
    }

    public function test_admin_can_bulk_approve_reject_pending_cancel_and_refund_orders(): void
    {
        $order1 = $this->createOrderFor($this->student1);
        $order2 = $this->createOrderFor($this->student2);

        Sanctum::actingAs($this->admin);

        // 1. Bulk Approve
        $this->postJson('/api/admin/orders/bulk-status', [
            'order_ids' => [$order1->id, $order2->id],
            'payment_status' => Order::PAYMENT_PAID,
            'reason' => 'Bulk verified',
        ])->assertStatus(200)
            ->assertJsonPath('updated_count', 2)
            ->assertJsonPath('skipped_count', 0);

        $this->assertTrue($this->student1->isEnrolledIn($this->course->id));
        $this->assertTrue($this->student2->isEnrolledIn($this->course->id));

        // Re-running Approve skips already-approved orders cleanly
        $this->postJson('/api/admin/orders/bulk-status', [
            'order_ids' => [$order1->id, $order2->id],
            'payment_status' => Order::PAYMENT_PAID,
        ])->assertStatus(200)
            ->assertJsonPath('updated_count', 0)
            ->assertJsonPath('skipped_count', 2);

        // 2. Bulk Reject (Not Approve)
        $this->postJson('/api/admin/orders/bulk-status', [
            'order_ids' => [$order1->id, $order2->id],
            'payment_status' => Order::PAYMENT_FAILED,
            'reason' => 'Fake TrxID',
        ])->assertStatus(200)
            ->assertJsonPath('updated_count', 2);

        $this->assertFalse($this->student1->isEnrolledIn($this->course->id));
        $this->assertFalse($this->student2->isEnrolledIn($this->course->id));
        $this->assertEquals(Order::PAYMENT_FAILED, $order1->fresh()->payment_status);
        $this->assertEquals('Fake TrxID', $order1->fresh()->notes);

        // 3. Bulk Set Pending
        $this->postJson('/api/admin/orders/bulk-status', [
            'order_ids' => [$order1->id],
            'payment_status' => Order::PAYMENT_PENDING,
        ])->assertStatus(200)
            ->assertJsonPath('updated_count', 1);

        $this->assertEquals(Order::PAYMENT_PENDING, $order1->fresh()->payment_status);

        // 4. Bulk Cancelled & Refunded
        $this->postJson('/api/admin/orders/bulk-status', [
            'order_ids' => [$order1->id],
            'payment_status' => Order::PAYMENT_CANCELLED,
        ])->assertStatus(200)
            ->assertJsonPath('updated_count', 1);
        $this->assertEquals(Order::PAYMENT_CANCELLED, $order1->fresh()->payment_status);

        $this->postJson('/api/admin/orders/bulk-status', [
            'order_ids' => [$order2->id],
            'payment_status' => Order::PAYMENT_REFUNDED,
            'reason' => 'Refunded to bKash',
        ])->assertStatus(200)
            ->assertJsonPath('updated_count', 1);
        $this->assertEquals(Order::PAYMENT_REFUNDED, $order2->fresh()->payment_status);
    }

    public function test_student_cannot_call_bulk_order_status_endpoint(): void
    {
        $order = $this->createOrderFor($this->student1);
        Sanctum::actingAs($this->student1);

        $this->postJson('/api/admin/orders/bulk-status', [
            'order_ids' => [$order->id],
            'payment_status' => Order::PAYMENT_PAID,
        ])->assertStatus(403);
    }
}
