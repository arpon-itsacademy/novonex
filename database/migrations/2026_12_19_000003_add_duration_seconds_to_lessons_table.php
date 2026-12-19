<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('lessons') && ! Schema::hasColumn('lessons', 'duration_seconds')) {
            Schema::table('lessons', function (Blueprint $table) {
                $table->unsignedInteger('duration_seconds')->nullable()->after('duration_minutes');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('lessons') && Schema::hasColumn('lessons', 'duration_seconds')) {
            Schema::table('lessons', function (Blueprint $table) {
                $table->dropColumn('duration_seconds');
            });
        }
    }
};
