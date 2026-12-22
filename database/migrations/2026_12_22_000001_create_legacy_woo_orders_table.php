<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('legacy_woo_orders')) {
            Schema::create('legacy_woo_orders', function (Blueprint $table) {
                $table->id();
                $table->string('source_site', 120)->default('beta.novonex.tech')->index();
                $table->unsignedBigInteger('wc_order_id');
                $table->string('order_number', 64)->index();
                $table->string('status', 40)->default('completed')->index();
                $table->string('payment_status', 40)->default('paid')->index();
                $table->unsignedBigInteger('customer_id')->nullable();
                $table->string('customer_name', 255)->nullable();
                $table->string('customer_email', 255)->nullable()->index();
                $table->string('customer_phone', 60)->nullable()->index();
                $table->string('sender_phone', 60)->nullable();
                $table->string('currency', 10)->default('BDT');
                $table->decimal('subtotal', 12, 2)->default(0);
                $table->decimal('discount_total', 12, 2)->default(0);
                $table->decimal('total', 12, 2)->default(0);
                $table->string('payment_method', 100)->nullable()->index();
                $table->string('payment_method_title', 255)->nullable();
                $table->string('transaction_id', 191)->nullable()->index();
                $table->string('coupon_codes', 255)->nullable();
                $table->unsignedInteger('items_count')->default(0);
                $table->text('items_summary')->nullable();
                $table->json('items')->nullable();
                $table->text('customer_note')->nullable();
                $table->json('meta')->nullable();
                $table->timestamp('ordered_at')->nullable()->index();
                $table->timestamp('paid_at')->nullable();
                $table->timestamp('completed_at')->nullable();
                $table->timestamps();

                $table->unique(['source_site', 'wc_order_id'], 'legacy_woo_source_order_unique');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('legacy_woo_orders');
    }
};
