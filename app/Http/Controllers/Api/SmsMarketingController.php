<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\SmsCampaign;
use App\Models\User;
use App\Models\WebsiteSetting;
use App\Services\GreenWebSmsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SmsMarketingController extends Controller
{
    /**
     * Get courses list with enrolled students count for audience selection.
     */
    public function getCourses(): JsonResponse
    {
        $courses = Course::select('id', 'title', 'thumbnail', 'status')
            ->withCount(['enrollments' => function ($q) {
                $q->where('status', 'active');
            }])
            ->latest()
            ->get();

        return response()->json($courses);
    }

    /**
     * Preview recipient count and samples based on audience criteria.
     */
    public function getPreview(Request $request): JsonResponse
    {
        $targetType = $request->input('target_type', 'all');
        $courseId = $request->input('course_id');
        $customNumbers = $request->input('custom_numbers');
        $rawMessage = $request->input('message', '');

        $recipients = $this->resolveRecipients($targetType, $courseId, $customNumbers);

        $total = count($recipients);
        $sample = array_slice($recipients, 0, 5);

        $course = null;
        if ($targetType === 'course' && $courseId) {
            $course = Course::select('id', 'title', 'thumbnail')->find($courseId);
        }

        $setting = WebsiteSetting::first();
        $siteName = $setting ? $setting->site_name : 'Novonex Academy';

        // Prepare sample preview with dynamic variable replacement
        $maskedSample = array_map(function ($item) use ($course, $siteName, $rawMessage) {
            $phone = $item['phone'];
            $len = strlen($phone);
            if ($len > 6) {
                $masked = substr($phone, 0, 4) . str_repeat('*', $len - 7) . substr($phone, -3);
            } else {
                $masked = $phone;
            }

            $studentCourse = !empty($item['course_title'])
                ? $item['course_title']
                : ($course ? $course->title : 'Physics 1st Paper');

            $renderedMessage = '';
            if (!empty($rawMessage)) {
                $renderedMessage = str_replace(
                    [
                        '{name}', '{student_name}',
                        '{phone}', '{number}',
                        '{email}',
                        '{course_title}', '{course_name}',
                        '{site_name}',
                        '{date}'
                    ],
                    [
                        $item['name'] ?: 'Student', $item['name'] ?: 'Student',
                        $item['phone'], $item['phone'],
                        $item['email'] ?: 'student@mail.com',
                        $studentCourse, $studentCourse,
                        $siteName,
                        now()->format('d M, Y')
                    ],
                    $rawMessage
                );
            }

            return [
                'name' => $item['name'],
                'phone' => $masked,
                'raw_phone' => $item['phone'],
                'email' => $item['email'] ?? '',
                'course_title' => $studentCourse,
                'rendered_preview' => $renderedMessage,
            ];
        }, $sample);

        return response()->json([
            'total_recipients' => $total,
            'sample_recipients' => $maskedSample,
            'course' => $course,
            'site_name' => $siteName,
        ]);
    }

    /**
     * Send marketing / bulk SMS to targeted audience.
     */
    public function sendMarketingSms(Request $request, GreenWebSmsService $smsService): JsonResponse
    {
        $request->validate([
            'target_type' => ['required', 'string', 'in:all,students,active_students,teachers,course,custom'],
            'course_id' => ['nullable', 'required_if:target_type,course', 'exists:courses,id'],
            'custom_numbers' => ['nullable', 'required_if:target_type,custom', 'string'],
            'message' => ['required', 'string', 'min:2', 'max:1000'],
            'title' => ['nullable', 'string', 'max:120'],
        ]);

        $targetType = $request->input('target_type');
        $courseId = $request->input('course_id');
        $customNumbers = $request->input('custom_numbers');
        $rawMessage = $request->input('message');
        $titleInput = $request->input('title');

        $recipients = $this->resolveRecipients($targetType, $courseId, $customNumbers);

        if (empty($recipients)) {
            return response()->json([
                'message' => 'No valid mobile number found for the selected target audience.',
            ], 422);
        }

        $course = null;
        if ($targetType === 'course' && $courseId) {
            $course = Course::find($courseId);
        }

        $setting = WebsiteSetting::first();
        $siteName = $setting ? $setting->site_name : 'Novonex Academy';

        $campaignTitle = $titleInput;
        if (empty($campaignTitle)) {
            if ($targetType === 'course' && $course) {
                $campaignTitle = $course->title . ' - Student Notice';
            } elseif ($targetType === 'students') {
                $campaignTitle = 'All Students Broadcast';
            } elseif ($targetType === 'active_students') {
                $campaignTitle = 'Enrolled Active Students Notice';
            } elseif ($targetType === 'teachers') {
                $campaignTitle = 'All Instructors Notice';
            } elseif ($targetType === 'custom') {
                $campaignTitle = 'Custom Number Campaign';
            } else {
                $campaignTitle = 'All Users Broadcast Campaign';
            }
        }

        // Create campaign record
        $campaign = SmsCampaign::create([
            'user_id' => auth()->id(),
            'title' => $campaignTitle,
            'target_type' => $targetType,
            'course_id' => $courseId,
            'message' => $rawMessage,
            'total_recipients' => count($recipients),
            'status' => 'processing',
        ]);

        $sentCount = 0;
        $failedCount = 0;

        foreach ($recipients as $recipient) {
            $studentCourse = !empty($recipient['course_title'])
                ? $recipient['course_title']
                : ($course ? $course->title : '');

            // Replace all dynamic variables
            $personalizedMessage = str_replace(
                [
                    '{name}', '{student_name}',
                    '{phone}', '{number}',
                    '{email}',
                    '{course_title}', '{course_name}',
                    '{site_name}',
                    '{date}'
                ],
                [
                    $recipient['name'] ?: 'Student', $recipient['name'] ?: 'Student',
                    $recipient['phone'], $recipient['phone'],
                    $recipient['email'] ?: '',
                    $studentCourse, $studentCourse,
                    $siteName,
                    now()->format('d M, Y')
                ],
                $rawMessage
            );

            $result = $smsService->sendSms(
                $recipient['phone'],
                $personalizedMessage,
                'marketing',
                $campaign->id
            );

            if ($result['success']) {
                $sentCount++;
            } else {
                $failedCount++;
            }
        }

        $campaign->update([
            'sent_count' => $sentCount,
            'failed_count' => $failedCount,
            'status' => 'completed',
        ]);

        return response()->json([
            'message' => "Campaign completed successfully! Sent: {$sentCount}, Failed: {$failedCount}.",
            'campaign' => $campaign->load('course:id,title'),
        ]);
    }

    /**
     * Get campaign history.
     */
    public function getHistory(): JsonResponse
    {
        $campaigns = SmsCampaign::with(['course:id,title', 'user:id,name'])
            ->latest()
            ->paginate(15);

        return response()->json($campaigns);
    }

    /**
     * Helper to resolve recipients list without duplicates with course & email info.
     *
     * @return array<int, array{id?: int|null, name: string, phone: string, email: string, course_title: string}>
     */
    protected function resolveRecipients(string $targetType, ?int $courseId, ?string $customNumbers): array
    {
        $uniqueMap = [];

        if ($targetType === 'course' && $courseId) {
            $course = Course::find($courseId);
            $courseTitle = $course ? $course->title : '';

            $users = User::whereHas('enrollments', function ($q) use ($courseId) {
                $q->where('course_id', $courseId)->where('status', 'active');
            })
            ->whereNotNull('phone')
            ->select('id', 'name', 'phone', 'email')
            ->get();

            foreach ($users as $user) {
                $normalized = User::normalizePhone($user->phone);
                if ($normalized && User::isValidPhoneNumber($normalized)) {
                    $uniqueMap[$normalized] = [
                        'id' => $user->id,
                        'name' => $user->name,
                        'phone' => $normalized,
                        'email' => $user->email ?? '',
                        'course_title' => $courseTitle,
                    ];
                }
            }
        } elseif ($targetType === 'active_students') {
            $users = User::whereHas('enrollments', function ($q) {
                $q->where('status', 'active');
            })
            ->with(['enrollments' => function ($q) {
                $q->where('status', 'active')->latest()->with('course:id,title');
            }])
            ->whereNotNull('phone')
            ->select('id', 'name', 'phone', 'email')
            ->get();

            foreach ($users as $user) {
                $normalized = User::normalizePhone($user->phone);
                if ($normalized && User::isValidPhoneNumber($normalized)) {
                    $uniqueMap[$normalized] = [
                        'id' => $user->id,
                        'name' => $user->name,
                        'phone' => $normalized,
                        'email' => $user->email ?? '',
                        'course_title' => $user->enrollments->first()?->course?->title ?? '',
                    ];
                }
            }
        } elseif ($targetType === 'students') {
            $users = User::where('role', 'student')
                ->with(['enrollments' => function ($q) {
                    $q->where('status', 'active')->latest()->with('course:id,title');
                }])
                ->whereNotNull('phone')
                ->select('id', 'name', 'phone', 'email')
                ->get();

            foreach ($users as $user) {
                $normalized = User::normalizePhone($user->phone);
                if ($normalized && User::isValidPhoneNumber($normalized)) {
                    $uniqueMap[$normalized] = [
                        'id' => $user->id,
                        'name' => $user->name,
                        'phone' => $normalized,
                        'email' => $user->email ?? '',
                        'course_title' => $user->enrollments->first()?->course?->title ?? '',
                    ];
                }
            }
        } elseif ($targetType === 'teachers') {
            $users = User::where('role', 'teacher')
                ->whereNotNull('phone')
                ->select('id', 'name', 'phone', 'email')
                ->get();

            foreach ($users as $user) {
                $normalized = User::normalizePhone($user->phone);
                if ($normalized && User::isValidPhoneNumber($normalized)) {
                    $uniqueMap[$normalized] = [
                        'id' => $user->id,
                        'name' => $user->name,
                        'phone' => $normalized,
                        'email' => $user->email ?? '',
                        'course_title' => 'Instructor',
                    ];
                }
            }
        } elseif ($targetType === 'all') {
            $users = User::with(['enrollments' => function ($q) {
                $q->where('status', 'active')->latest()->with('course:id,title');
            }])
            ->whereNotNull('phone')
            ->select('id', 'name', 'phone', 'email')
            ->get();

            foreach ($users as $user) {
                $normalized = User::normalizePhone($user->phone);
                if ($normalized && User::isValidPhoneNumber($normalized)) {
                    $uniqueMap[$normalized] = [
                        'id' => $user->id,
                        'name' => $user->name,
                        'phone' => $normalized,
                        'email' => $user->email ?? '',
                        'course_title' => $user->enrollments->first()?->course?->title ?? '',
                    ];
                }
            }
        } elseif ($targetType === 'custom' && $customNumbers) {
            $rawList = preg_split('/[\r\n,]+/', $customNumbers, -1, PREG_SPLIT_NO_EMPTY);
            foreach ($rawList as $raw) {
                $trimmed = trim($raw);
                if (! empty($trimmed)) {
                    $normalized = User::normalizePhone($trimmed);
                    if ($normalized && User::isValidPhoneNumber($normalized)) {
                        $existingUser = User::where('phone', $normalized)->orWhere('phone', $trimmed)->first();
                        $uniqueMap[$normalized] = [
                            'id' => $existingUser ? $existingUser->id : null,
                            'name' => $existingUser ? $existingUser->name : 'Customer',
                            'phone' => $normalized,
                            'email' => $existingUser ? ($existingUser->email ?? '') : '',
                            'course_title' => '',
                        ];
                    }
                }
            }
        }

        return array_values($uniqueMap);
    }
}
