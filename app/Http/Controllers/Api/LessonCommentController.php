<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Lesson;
use App\Models\LessonComment;
use App\Notifications\CommentReplyNotification;
use App\Notifications\NewLessonCommentNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LessonCommentController extends Controller
{
    public function index(Lesson $lesson): JsonResponse
    {
        $comments = $lesson->comments()
            ->with(['user:id,name,role', 'replies.user:id,name,role'])
            ->latest()
            ->get();

        return response()->json($comments);
    }

    public function store(Request $request, Lesson $lesson): JsonResponse
    {
        $request->validate([
            'content' => ['nullable', 'string', 'max:2000'],
            'attachment' => ['nullable', 'file', 'max:20480', 'mimes:jpeg,png,jpg,gif,webp,svg,bmp,pdf,doc,docx,txt,zip,rar,xls,xlsx,ppt,pptx,csv'],
        ]);

        $content = trim((string)($request->input('content') ?? ''));
        if (empty($content) && !$request->hasFile('attachment')) {
            return response()->json([
                'message' => 'Please provide a comment text or attach a photo/file.',
            ], 422);
        }

        $user = auth()->user();

        $attachmentUrl = null;
        $attachmentName = null;
        $attachmentType = null;

        if ($request->hasFile('attachment')) {
            $file = $request->file('attachment');
            $attachmentName = $file->getClientOriginalName();
            $extension = strtolower($file->getClientOriginalExtension());
            $mimeType = $file->getMimeType() ?: 'application/octet-stream';

            $imageExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp'];
            if (str_starts_with($mimeType, 'image/') || in_array($extension, $imageExtensions)) {
                $attachmentType = 'image';
            } else {
                $attachmentType = 'file';
            }

            $path = $file->store('comment_attachments', 'public');
            $attachmentUrl = asset('storage/' . $path);

            try {
                $destPath = public_path('storage/' . $path);
                $destDir = dirname($destPath);
                if (!file_exists($destDir)) {
                    @mkdir($destDir, 0755, true);
                }
                @copy(storage_path('app/public/' . $path), $destPath);
            } catch (\Throwable $e) {
                // Ignore copy failure
            }
        }

        $comment = $lesson->allComments()->create([
            'user_id' => $user->id,
            'content' => $content,
            'parent_id' => null,
            'attachment_url' => $attachmentUrl,
            'attachment_name' => $attachmentName,
            'attachment_type' => $attachmentType,
        ]);

        // Notify assigned teachers of this course
        $course = $lesson->course;
        $teachers = $course->instructors()->get();

        // Also notify legacy instructor if exists and not duplicate
        if ($course->instructor && ! $teachers->contains('id', $course->instructor->id)) {
            $teachers->push($course->instructor);
        }

        foreach ($teachers as $teacher) {
            if ($teacher->id !== $user->id) {
                $teacher->notify(new NewLessonCommentNotification($comment));
            }
        }

        return response()->json([
            'message' => 'Your question/comment has been posted.',
            'comment' => $comment->load('user:id,name,role', 'replies'),
        ], 201);
    }

    public function reply(Request $request, LessonComment $comment): JsonResponse
    {
        $request->validate([
            'content' => ['nullable', 'string', 'max:2000'],
            'attachment' => ['nullable', 'file', 'max:20480', 'mimes:jpeg,png,jpg,gif,webp,svg,bmp,pdf,doc,docx,txt,zip,rar,xls,xlsx,ppt,pptx,csv'],
        ]);

        $content = trim((string)($request->input('content') ?? ''));
        if (empty($content) && !$request->hasFile('attachment')) {
            return response()->json([
                'message' => 'Please provide reply text or attach a photo/file.',
            ], 422);
        }

        $user = auth()->user();

        // Determine parent id (prevent nesting deeper than 1 level)
        $parentId = $comment->parent_id ?? $comment->id;

        $attachmentUrl = null;
        $attachmentName = null;
        $attachmentType = null;

        if ($request->hasFile('attachment')) {
            $file = $request->file('attachment');
            $attachmentName = $file->getClientOriginalName();
            $extension = strtolower($file->getClientOriginalExtension());
            $mimeType = $file->getMimeType() ?: 'application/octet-stream';

            $imageExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp'];
            if (str_starts_with($mimeType, 'image/') || in_array($extension, $imageExtensions)) {
                $attachmentType = 'image';
            } else {
                $attachmentType = 'file';
            }

            $path = $file->store('comment_attachments', 'public');
            $attachmentUrl = asset('storage/' . $path);

            try {
                $destPath = public_path('storage/' . $path);
                $destDir = dirname($destPath);
                if (!file_exists($destDir)) {
                    @mkdir($destDir, 0755, true);
                }
                @copy(storage_path('app/public/' . $path), $destPath);
            } catch (\Throwable $e) {
                // Ignore copy failure
            }
        }

        $reply = LessonComment::create([
            'lesson_id' => $comment->lesson_id,
            'user_id' => $user->id,
            'parent_id' => $parentId,
            'content' => $content,
            'attachment_url' => $attachmentUrl,
            'attachment_name' => $attachmentName,
            'attachment_type' => $attachmentType,
        ]);

        // If replied to someone else's comment, send notification
        $parentComment = LessonComment::find($parentId);
        if ($parentComment && $parentComment->user_id !== $user->id) {
            $parentComment->user->notify(new CommentReplyNotification($reply));
        }

        return response()->json([
            'message' => 'Reply added successfully.',
            'reply' => $reply->load('user:id,name,role'),
        ], 201);
    }

    public function update(Request $request, LessonComment $comment): JsonResponse
    {
        $user = auth()->user();

        // Check ownership or admin
        if ($comment->user_id !== $user->id && !($user && $user->isAdmin())) {
            return response()->json([
                'message' => 'You do not have permission to edit this comment.',
            ], 403);
        }

        $request->validate([
            'content' => ['nullable', 'string', 'max:2000'],
            'attachment' => ['nullable', 'file', 'max:20480', 'mimes:jpeg,png,jpg,gif,webp,svg,bmp,pdf,doc,docx,txt,zip,rar,xls,xlsx,ppt,pptx,csv'],
            'remove_attachment' => ['nullable'],
        ]);

        $content = trim((string)($request->input('content') ?? ''));
        $removeAttachment = filter_var($request->input('remove_attachment'), FILTER_VALIDATE_BOOLEAN);

        $attachmentUrl = $comment->attachment_url;
        $attachmentName = $comment->attachment_name;
        $attachmentType = $comment->attachment_type;

        if ($removeAttachment) {
            $attachmentUrl = null;
            $attachmentName = null;
            $attachmentType = null;
        }

        if ($request->hasFile('attachment')) {
            $file = $request->file('attachment');
            $attachmentName = $file->getClientOriginalName();
            $extension = strtolower($file->getClientOriginalExtension());
            $mimeType = $file->getMimeType() ?: 'application/octet-stream';

            $imageExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp'];
            if (str_starts_with($mimeType, 'image/') || in_array($extension, $imageExtensions)) {
                $attachmentType = 'image';
            } else {
                $attachmentType = 'file';
            }

            $path = $file->store('comment_attachments', 'public');
            $attachmentUrl = asset('storage/' . $path);

            try {
                $destPath = public_path('storage/' . $path);
                $destDir = dirname($destPath);
                if (!file_exists($destDir)) {
                    @mkdir($destDir, 0755, true);
                }
                @copy(storage_path('app/public/' . $path), $destPath);
            } catch (\Throwable $e) {
                // Ignore copy failure
            }
        }

        if (empty($content) && empty($attachmentUrl)) {
            return response()->json([
                'message' => 'Comment cannot be completely empty.',
            ], 422);
        }

        $comment->update([
            'content' => $content,
            'attachment_url' => $attachmentUrl,
            'attachment_name' => $attachmentName,
            'attachment_type' => $attachmentType,
        ]);

        return response()->json([
            'message' => 'Comment updated successfully.',
            'comment' => $comment->load('user:id,name,role'),
        ]);
    }

    public function destroy(LessonComment $comment): JsonResponse
    {
        $user = auth()->user();

        // Check ownership or admin or course instructor
        $isAuthor = $comment->user_id === $user->id;
        $isAdmin = $user && $user->isAdmin();
        $isInstructor = false;

        if (!$isAuthor && !$isAdmin && $comment->lesson && $comment->lesson->course) {
            $isInstructor = $comment->lesson->course->instructors()->where('users.id', $user->id)->exists()
                || ($comment->lesson->course->instructor_id === $user->id);
        }

        if (!$isAuthor && !$isAdmin && !$isInstructor) {
            return response()->json([
                'message' => 'You do not have permission to delete this comment.',
            ], 403);
        }

        // Delete local attachment file if exists
        if ($comment->attachment_url && str_contains($comment->attachment_url, 'comment_attachments/')) {
            try {
                $relative = substr($comment->attachment_url, strpos($comment->attachment_url, 'comment_attachments/'));
                @unlink(storage_path('app/public/' . $relative));
                @unlink(public_path('storage/' . $relative));
            } catch (\Throwable $e) {}
        }

        // If it's a parent comment, delete its replies too
        if (!$comment->parent_id) {
            LessonComment::where('parent_id', $comment->id)->delete();
        }

        $commentId = $comment->id;
        $parentId = $comment->parent_id;
        $comment->delete();

        return response()->json([
            'message' => 'Comment deleted successfully.',
            'comment_id' => $commentId,
            'parent_id' => $parentId,
        ]);
    }
}
