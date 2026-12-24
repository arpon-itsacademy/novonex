<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\CourseSection;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\User;
use App\Models\WebsiteSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class VdoCipherOfflineOtpTest extends TestCase
{
    use RefreshDatabase;

    public function test_enrolled_student_gets_offline_drm_license_rules_synced_with_enrollment_expiry(): void
    {
        $student = User::create([
            'name' => 'Offline Student',
            'phone' => '+8801700004001',
            'email' => 'offline-student@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);

        $course = Course::create([
            'title' => 'Offline Physics Course',
            'price' => 500,
            'status' => Course::STATUS_PUBLISHED,
        ]);

        $section = CourseSection::create([
            'course_id' => $course->id,
            'title' => 'Chapter 1',
            'sort_order' => 1,
        ]);

        $lesson = Lesson::create([
            'course_id' => $course->id,
            'section_id' => $section->id,
            'title' => 'DRM Lecture 1',
            'slug' => 'drm-lecture-1',
            'video_provider' => 'vdocipher',
            'video_url' => '1234567890abcdef1234567890abcdef',
            'is_preview' => false,
            'sort_order' => 1,
        ]);

        // Unenrolled student is blocked
        Sanctum::actingAs($student);
        $this->getJson("/api/learning/lessons/{$lesson->id}/vdocipher-otp?offline=1")
            ->assertStatus(403);

        // Enroll student with 5-day expiry
        Enrollment::create([
            'user_id' => $student->id,
            'course_id' => $course->id,
            'status' => Enrollment::STATUS_ACTIVE,
            'enrolled_at' => now(),
            'expires_at' => now()->addDays(5),
        ]);

        // Configure VdoCipher API key
        $settings = WebsiteSetting::current();
        $settings->update([
            'vdocipher_settings' => [
                'enabled' => true,
                'api_secret_key' => 'test-secret-key-123',
                'watermark_enabled' => true,
            ],
        ]);

        Http::fake([
            'https://dev.vdocipher.com/api/videos/*/otp' => Http::response([
                'otp' => 'offline-otp-xyz',
                'playbackInfo' => 'offline-pb-xyz',
            ], 200),
        ]);

        $res = $this->getJson("/api/learning/lessons/{$lesson->id}/vdocipher-otp?offline=1")
            ->assertStatus(200)
            ->assertJsonPath('otp', 'offline-otp-xyz')
            ->assertJsonPath('offline', true);

        $rentalDuration = (int) $res->json('rentalDuration');
        $this->assertGreaterThan(4 * 86400, $rentalDuration);
        $this->assertLessThanOrEqual(5 * 86400, $rentalDuration);

        Http::assertSent(function ($request) {
            $body = $request->data();
            if (! isset($body['licenseRules'])) {
                return false;
            }
            $rules = json_decode($body['licenseRules'], true);
            return ($rules['canPersist'] ?? false) === true && ($rules['rentalDuration'] ?? 0) > 0;
        });
    }
}
