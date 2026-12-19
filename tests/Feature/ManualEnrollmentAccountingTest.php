<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ManualEnrollmentAccountingTest extends TestCase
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
            'name' => 'Admin Finance',
            'phone' => '+8801700000301',
            'email' => 'admin-finance@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_ADMIN,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->student1 = User::create([
            'name' => 'Cash Student',
            'phone' => '+8801700000302',
            'email' => 'cash-student@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->student2 = User::create([
            'name' => 'Scholarship Student',
            'phone' => '+8801700000303',
            'email' => 'free-student@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->course = Course::create([
            'title' => 'Accounting Test Course',
            'price' => 2000,
            'status' => Course::STATUS_PUBLISHED,
        ]);
    }

    public function test_manual_enrollment_records_custom_paid_amount_and_adds_to_accounts_revenue(): void
    {
        Sanctum::actingAs($this->admin);

        // Enroll 2 students with different paid amounts (750 cash + 0 scholarship)
        $res = $this->postJson('/api/admin/manual-enrollment/enroll', [
            'target_type' => 'course',
            'target_id' => $this->course->id,
            'user_ids' => [$this->student1->id, $this->student2->id],
            'paid_amount' => 750,
            'user_amounts' => [
                $this->student1->id => 750,
                $this->student2->id => 0,
            ],
            'payment_method' => 'manual_cash',
            'transaction_ref' => 'CASH-101',
            'send_sms' => false,
            'notes' => 'Office desk payment',
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('enrolled_count', 2)
            ->assertJsonPath('total_revenue_added', 750);

        $order1 = Order::where('user_id', $this->student1->id)->firstOrFail();
        $this->assertEquals(2000.0, (float) $order1->original_price);
        $this->assertEquals(1250.0, (float) $order1->discount_amount);
        $this->assertEquals(750.0, (float) $order1->final_amount);
        $this->assertEquals('manual_cash', $order1->payment_method);
        $this->assertEquals(Order::PAYMENT_PAID, $order1->payment_status);

        $payment1 = Payment::where('order_id', $order1->id)->firstOrFail();
        $this->assertEquals(750.0, (float) $payment1->amount);
        $this->assertEquals('CASH-101', $payment1->transaction_ref);

        $order2 = Order::where('user_id', $this->student2->id)->firstOrFail();
        $this->assertEquals(0.0, (float) $order2->final_amount);
        $this->assertEquals(2000.0, (float) $order2->discount_amount);

        // Verify revenue shows up accurately in Analytics / Accounts
        $analyticsRes = $this->getJson('/api/admin/analytics');
        $analyticsRes->assertStatus(200);
        $this->assertEquals(750.0, (float) $analyticsRes->json('summary.total_revenue'));

        // Verify both appear in manual enrollment history
        $historyRes = $this->getJson('/api/admin/manual-enrollment/history');
        $historyRes->assertStatus(200)
            ->assertJsonPath('total', 2);
    }
}
