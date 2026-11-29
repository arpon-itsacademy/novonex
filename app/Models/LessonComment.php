<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class LessonComment extends Model
{
    protected $fillable = [
        'lesson_id',
        'user_id',
        'parent_id',
        'content',
        'attachment_url',
        'attachment_name',
        'attachment_type',
    ];

    public static function booted(): void
    {
        parent::booted();

        if (Schema::hasTable('lesson_comments')) {
            try {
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
            } catch (\Throwable $e) {
                // Ignore if already created or schema modified concurrently
            }
        }
    }

    public function lesson(): BelongsTo
    {
        return $this->belongsTo(Lesson::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(LessonComment::class, 'parent_id');
    }

    public function replies(): HasMany
    {
        return $this->hasMany(LessonComment::class, 'parent_id')->with('user')->oldest();
    }
}
