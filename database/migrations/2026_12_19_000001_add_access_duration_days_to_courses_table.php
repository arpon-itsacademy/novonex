<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('courses') && ! Schema::hasColumn('courses', 'access_duration_days')) {
            Schema::table('courses', function (Blueprint $table) {
                $table->unsignedInteger('access_duration_days')->nullable()->after('class_starts_at');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('courses') && Schema::hasColumn('courses', 'access_duration_days')) {
            Schema::table('courses', function (Blueprint $table) {
                $table->dropColumn('access_duration_days');
            });
        }
    }
};
