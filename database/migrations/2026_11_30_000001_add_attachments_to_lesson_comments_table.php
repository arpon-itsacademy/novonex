<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (Schema::hasTable('lesson_comments')) {
            Schema::table('lesson_comments', function (Blueprint $table) {
                if (!Schema::hasColumn('lesson_comments', 'attachment_url')) {
                    $table->text('attachment_url')->nullable()->after('content');
                }
                if (!Schema::hasColumn('lesson_comments', 'attachment_name')) {
                    $table->string('attachment_name')->nullable()->after('attachment_url');
                }
                if (!Schema::hasColumn('lesson_comments', 'attachment_type')) {
                    $table->string('attachment_type', 32)->nullable()->after('attachment_name');
                }
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasTable('lesson_comments')) {
            Schema::table('lesson_comments', function (Blueprint $table) {
                $columns = [];
                if (Schema::hasColumn('lesson_comments', 'attachment_url')) {
                    $columns[] = 'attachment_url';
                }
                if (Schema::hasColumn('lesson_comments', 'attachment_name')) {
                    $columns[] = 'attachment_name';
                }
                if (Schema::hasColumn('lesson_comments', 'attachment_type')) {
                    $columns[] = 'attachment_type';
                }
                if (!empty($columns)) {
                    $table->dropColumn($columns);
                }
            });
        }
    }
};
