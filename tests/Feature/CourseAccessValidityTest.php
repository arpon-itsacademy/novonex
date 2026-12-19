<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\CourseSection;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CourseAccessValidityTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $student;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Admin User',
            'phone' => '+8801700000101',
            'email' => 'admin-validity@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_ADMIN,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->student = User::create([
            'name' => 'Student User',
            'phone' => '+8801700000102',
            'email' => 'student-validity@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);
    }

    public function test_admin_can_set_access_duration_and_student_gets_timed_enrollment(): void
    {
        Sanctum::actingAs($this->admin);

        $createRes = $this->postJson('/api/admin/courses', [
            'title' => 'Timed Access Course',
            'price' => 0,
            'status' => Course::STATUS_PUBLISHED,
            'access_duration_days' => 30,
        ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('course.access_duration_days', 30);

        $courseId = $createRes->json('course.id');

        Sanctum::actingAs($this->student);

        $enrollRes = $this->postJson("/api/courses/{$courseId}/enroll-free");
        $enrollRes->assertStatus(201);

        $enrollment = Enrollment::where('user_id', $this->student->id)
            ->where('course_id', $courseId)
            ->firstOrFail();

        $this->assertNotNull($enrollment->expires_at);
        $this->assertEquals(
            $enrollment->enrolled_at->copy()->addDays(30)->timestamp,
            $enrollment->expires_at->timestamp
        );

        $myCoursesRes = $this->getJson('/api/student/my-courses');
        $myCoursesRes->assertStatus(200)
            ->assertJsonCount(1)
            ->assertJsonPath('0.access_duration_days', 30)
            ->assertJsonPath('0.is_expired', false);

        $this->assertNotNull($myCoursesRes->json('0.expires_at'));
    }

    public function test_updating_course_access_duration_updates_active_enrollment_expiry(): void
    {
        $course = Course::create([
            'title' => 'Updatable Access Course',
            'price' => 0,
            'status' => Course::STATUS_PUBLISHED,
            'access_duration_days' => 30,
        ]);

        $enrolledAt = now()->subDays(5);
        $enrollment = Enrollment::create([
            'user_id' => $this->student->id,
            'course_id' => $course->id,
            'status' => Enrollment::STATUS_ACTIVE,
            'enrolled_at' => $enrolledAt,
        ]);

        $this->assertEquals(
            $enrolledAt->copy()->addDays(30)->timestamp,
            $enrollment->expires_at->timestamp
        );

        Sanctum::actingAs($this->admin);

        // Extend duration to 90 days
        $this->putJson("/api/admin/courses/{$course->id}", [
            'title' => 'Updatable Access Course',
            'price' => 0,
            'status' => Course::STATUS_PUBLISHED,
            'access_duration_days' => 90,
        ])->assertStatus(200)
            ->assertJsonPath('course.access_duration_days', 90);

        $enrollment->refresh();
        $this->assertEquals(
            $enrolledAt->copy()->addDays(90)->timestamp,
            $enrollment->expires_at->timestamp
        );

        // Switch to lifetime access (null)
        $this->putJson("/api/admin/courses/{$course->id}", [
            'title' => 'Updatable Access Course',
            'price' => 0,
            'status' => Course::STATUS_PUBLISHED,
            'access_duration_days' => null,
        ])->assertStatus(200);

        $enrollment->refresh();
        $this->assertNull($enrollment->expires_at);
    }

    public function test_expired_enrollment_blocks_lessons_and_marks_expired_in_my_courses(): void
    {
        $course = Course::create([
            'title' => 'Expiring Course',
            'price' => 0,
            'status' => Course::STATUS_PUBLISHED,
            'access_duration_days' => 7,
        ]);

        $section = CourseSection::create([
            'course_id' => $course->id,
            'title' => 'Section 1',
            'sort_order' => 1,
        ]);

        $lesson = Lesson::create([
            'course_id' => $course->id,
            'section_id' => $section->id,
            'title' => 'Protected Lesson',
            'slug' => 'protected-lesson',
            'is_preview' => false,
            'status' => 'published',
            'sort_order' => 1,
        ]);

        Enrollment::create([
            'user_id' => $this->student->id,
            'course_id' => $course->id,
            'status' => Enrollment::STATUS_ACTIVE,
            'enrolled_at' => now()->subDays(10),
        ]);

        $this->assertFalse($this->student->isEnrolledIn($course->id));

        Sanctum::actingAs($this->student);

        $this->getJson('/api/student/my-courses')
            ->assertStatus(200)
            ->assertJsonPath('0.is_expired', true);

        $this->getJson("/api/learning/{$course->id}/first-lesson")
            ->assertStatus(403)
            ->assertJsonPath('is_expired', true);

        $this->getJson("/api/learning/{$course->id}/lessons/{$lesson->id}")
            ->assertStatus(403);

        $this->postJson("/api/learning/lessons/{$lesson->id}/progress")
            ->assertStatus(403)
            ->assertJsonPath('is_expired', true);
    }

    public function test_admin_can_set_exact_expiry_datetime_and_access_is_revoked_after_deadline(): void
    {
        Sanctum::actingAs($this->admin);

        $futureDeadline = now()->addDays(15)->startOfMinute();

        $createRes = $this->postJson('/api/admin/courses', [
            'title' => 'Fixed Deadline Course',
            'price' => 0,
            'status' => Course::STATUS_PUBLISHED,
            'access_expires_at' => $futureDeadline->toIso8601String(),
        ]);

        $createRes->assertStatus(201);
        $courseId = $createRes->json('course.id');
        $course = Course::findOrFail($courseId);

        $this->assertNotNull($course->access_expires_at);
        $this->assertEquals($futureDeadline->timestamp, $course->access_expires_at->timestamp);
        $this->assertNull($course->access_duration_days);

        $section = CourseSection::create([
            'course_id' => $course->id,
            'title' => 'Section 1',
            'sort_order' => 1,
        ]);

        $lesson = Lesson::create([
            'course_id' => $course->id,
            'section_id' => $section->id,
            'title' => 'Deadline Lesson',
            'slug' => 'deadline-lesson',
            'is_preview' => false,
            'status' => 'published',
            'sort_order' => 1,
        ]);

        // Student enrolls before deadline -> has active access
        Sanctum::actingAs($this->student);
        $this->postJson("/api/courses/{$courseId}/enroll-free")->assertStatus(201);

        $enrollment = Enrollment::where('user_id', $this->student->id)
            ->where('course_id', $courseId)
            ->firstOrFail();

        $this->assertEquals($futureDeadline->timestamp, $enrollment->expires_at->timestamp);
        $this->assertTrue($this->student->isEnrolledIn($courseId));

        $this->getJson('/api/student/my-courses')
            ->assertStatus(200)
            ->assertJsonPath('0.is_expired', false);

        $this->getJson("/api/learning/{$courseId}/lessons/{$lesson->id}")
            ->assertStatus(200);

        // Admin moves the deadline to the past -> access immediately revoked
        Sanctum::actingAs($this->admin);
        $pastDeadline = now()->subMinutes(5)->startOfMinute();

        $this->putJson("/api/admin/courses/{$courseId}", [
            'title' => 'Fixed Deadline Course',
            'price' => 0,
            'status' => Course::STATUS_PUBLISHED,
            'access_expires_at' => $pastDeadline->toIso8601String(),
        ])->assertStatus(200);

        $enrollment->refresh();
        $this->assertEquals($pastDeadline->timestamp, $enrollment->expires_at->timestamp);
        $this->assertFalse($this->student->isEnrolledIn($courseId));

        Sanctum::actingAs($this->student);

        $this->getJson('/api/student/my-courses')
            ->assertStatus(200)
            ->assertJsonPath('0.is_expired', true);

        $this->getJson("/api/learning/{$courseId}/first-lesson")
            ->assertStatus(403)
            ->assertJsonPath('is_expired', true);

        $this->getJson("/api/learning/{$courseId}/lessons/{$lesson->id}")
            ->assertStatus(403);

        $this->postJson("/api/learning/lessons/{$lesson->id}/progress")
            ->assertStatus(403);
    }
}
