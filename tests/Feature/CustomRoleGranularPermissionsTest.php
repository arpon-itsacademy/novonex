<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\CourseBundle;
use App\Models\CourseSection;
use App\Models\Exam;
use App\Models\Lesson;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CustomRoleGranularPermissionsTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $teacher;
    protected User $student;
    protected Course $course;
    protected CourseBundle $bundle;
    protected Exam $exam;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::create([
            'name' => 'Main Admin',
            'phone' => '+8801700002001',
            'email' => 'rbac-admin@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_ADMIN,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->teacher = User::create([
            'name' => 'Faculty Teacher',
            'phone' => '+8801700002002',
            'email' => 'rbac-teacher@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_TEACHER,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->student = User::create([
            'name' => 'Demo Student',
            'phone' => '+8801700002003',
            'email' => 'rbac-student@example.com',
            'password' => Hash::make('password123'),
            'role' => User::ROLE_STUDENT,
            'status' => User::STATUS_ACTIVE,
        ]);

        $this->course = Course::create([
            'title' => 'RBAC Protected Course',
            'price' => 500,
            'status' => Course::STATUS_PUBLISHED,
            'instructor_id' => $this->teacher->id,
        ]);

        $this->bundle = CourseBundle::create([
            'title' => 'RBAC Protected Bundle',
            'slug' => 'rbac-protected-bundle',
            'regular_price' => 1000,
            'sale_price' => 700,
            'status' => 'published',
        ]);

        $this->exam = Exam::create([
            'title' => 'RBAC Protected Exam',
            'course_id' => $this->course->id,
            'created_by' => $this->admin->id,
            'duration_minutes' => 30,
            'total_marks' => 100,
            'pass_marks' => 40,
            'status' => 'published',
        ]);
    }

    protected function makeStaffWithPermissions(array $permissions, string $slugSuffix): User
    {
        $role = Role::create([
            'name' => "Role {$slugSuffix}",
            'slug' => "role-{$slugSuffix}",
            'permissions' => $permissions,
            'is_system' => false,
        ]);

        return User::create([
            'name' => "Staff {$slugSuffix}",
            'phone' => '+8801700002' . str_pad((string) rand(100, 999), 3, '0', STR_PAD_LEFT),
            'email' => "staff-{$slugSuffix}@example.com",
            'password' => Hash::make('password123'),
            'role' => 'custom',
            'custom_role_id' => $role->id,
            'status' => User::STATUS_ACTIVE,
        ]);
    }

    public function test_custom_role_without_course_delete_cannot_delete_restore_or_force_delete_courses(): void
    {
        $viewer = $this->makeStaffWithPermissions(['courses.view'], 'course-viewer');
        Sanctum::actingAs($viewer);

        // Allowed: viewing courses
        $this->getJson('/api/admin/courses')->assertStatus(200);
        $this->getJson("/api/admin/courses/{$this->course->id}")->assertStatus(200);

        // Blocked: creating, editing, deleting, restoring, force-deleting, builder, categories, manual enrollment
        $this->postJson('/api/admin/courses', [
            'title' => 'Unauthorized Course',
            'price' => 100,
        ])->assertStatus(403);

        $this->putJson("/api/admin/courses/{$this->course->id}", [
            'title' => 'Hacked Title',
            'price' => 100,
        ])->assertStatus(403);

        $this->deleteJson("/api/admin/courses/{$this->course->id}")->assertStatus(403);
        $this->postJson("/api/admin/courses/{$this->course->id}/restore")->assertStatus(403);
        $this->deleteJson("/api/admin/courses/{$this->course->id}/force-delete")->assertStatus(403);
        $this->getJson("/api/builder/{$this->course->id}/curriculum")->assertStatus(403);
        $this->postJson('/api/admin/categories', ['name' => 'Blocked Cat'])->assertStatus(403);
        $this->getJson('/api/admin/manual-enrollment/targets')->assertStatus(403);

        // Course is still intact (not soft-deleted)
        $this->assertNull($this->course->fresh()->deleted_at);
    }

    public function test_custom_role_with_course_delete_can_soft_delete_and_restore_course(): void
    {
        $deleter = $this->makeStaffWithPermissions(['courses.view', 'courses.delete'], 'course-deleter');
        Sanctum::actingAs($deleter);

        $this->deleteJson("/api/admin/courses/{$this->course->id}")->assertStatus(200);
        $this->assertNotNull(Course::withTrashed()->find($this->course->id)->deleted_at);

        $this->postJson("/api/admin/courses/{$this->course->id}/restore")->assertStatus(200);
        $this->assertNull($this->course->fresh()->deleted_at);
    }

    public function test_custom_role_granular_permissions_enforced_across_bundles_exams_users_and_other_modules(): void
    {
        $limited = $this->makeStaffWithPermissions(['bundles.view', 'exams.view', 'users.view'], 'limited-viewer');
        Sanctum::actingAs($limited);

        // Read-only allowed
        $this->getJson('/api/admin/bundles')->assertStatus(200);
        $this->getJson('/api/exams')->assertStatus(200);
        $this->getJson('/api/admin/users')->assertStatus(200);

        // Bundle mutations blocked without bundles.manage
        $this->postJson('/api/admin/bundles', ['title' => 'Nope'])->assertStatus(403);
        $this->putJson("/api/admin/bundles/{$this->bundle->id}", ['title' => 'Nope'])->assertStatus(403);
        $this->deleteJson("/api/admin/bundles/{$this->bundle->id}")->assertStatus(403);

        // Exam mutations & grading blocked without exams.create/edit/delete/grade
        $this->postJson('/api/exams', ['title' => 'Nope'])->assertStatus(403);
        $this->putJson("/api/exams/{$this->exam->id}", ['title' => 'Nope'])->assertStatus(403);
        $this->deleteJson("/api/exams/{$this->exam->id}")->assertStatus(403);
        $this->getJson("/api/exams/{$this->exam->id}/submissions")->assertStatus(403);

        // User mutations & roles blocked without users.create/edit/delete/roles.manage
        $this->postJson('/api/admin/users', ['name' => 'Nope'])->assertStatus(403);
        $this->putJson("/api/admin/users/{$this->student->id}", ['name' => 'Nope'])->assertStatus(403);
        $this->postJson("/api/admin/users/{$this->student->id}/status")->assertStatus(403);
        $this->deleteJson("/api/admin/users/{$this->student->id}")->assertStatus(403);
        $this->postJson('/api/admin/roles', ['name' => 'Nope', 'permissions' => ['users.view']])->assertStatus(403);

        // Unrelated modules blocked
        $this->getJson('/api/admin/orders')->assertStatus(403);
        $this->getJson('/api/admin/sms-settings')->assertStatus(403);
        $this->getJson('/api/admin/sms-marketing/courses')->assertStatus(403);
        $this->getJson('/api/admin/coupons')->assertStatus(403);
        $this->getJson('/api/admin/affiliate/settings')->assertStatus(403);
        $this->getJson('/api/admin/pages')->assertStatus(403);
        $this->putJson('/api/admin/website-settings', ['site_name' => 'Nope'])->assertStatus(403);
        $this->getJson('/api/admin/payments/shurjopay')->assertStatus(403);
        $this->getJson('/api/announcements/options')->assertStatus(403);
    }

    public function test_custom_role_with_any_course_permission_can_preview_course_and_play_videos(): void
    {
        $section = CourseSection::create([
            'course_id' => $this->course->id,
            'title' => 'Module 1',
            'sort_order' => 1,
        ]);

        $lesson = Lesson::create([
            'course_id' => $this->course->id,
            'section_id' => $section->id,
            'title' => 'Protected Video Lesson',
            'slug' => 'protected-video-lesson',
            'video_provider' => 'vdocipher',
            'video_url' => '<iframe src="https://player.vdocipher.com/v2/?otp=test&playbackInfo=test"></iframe>',
            'is_preview' => false,
            'sort_order' => 1,
        ]);

        // Custom role with ANY course management permission (e.g. courses.view) can preview & watch video
        $courseStaff = $this->makeStaffWithPermissions(['courses.view'], 'course-previewer');
        Sanctum::actingAs($courseStaff);

        $this->getJson("/api/learning/{$this->course->id}/first-lesson")
            ->assertStatus(200)
            ->assertJsonPath('lesson_id', $lesson->id);

        $this->getJson("/api/learning/{$this->course->id}/lessons/{$lesson->id}")
            ->assertStatus(200)
            ->assertJsonPath('lesson.id', $lesson->id);

        $this->getJson("/api/learning/lessons/{$lesson->id}/vdocipher-otp")
            ->assertStatus(200);

        $this->postJson("/api/learning/lessons/{$lesson->id}/progress")
            ->assertStatus(200);

        // Custom role WITHOUT course management permission (e.g. users.view only) is still blocked (403)
        $nonCourseStaff = $this->makeStaffWithPermissions(['users.view'], 'users-only-staff');
        Sanctum::actingAs($nonCourseStaff);

        $this->getJson("/api/learning/{$this->course->id}/first-lesson")->assertStatus(403);
        $this->getJson("/api/learning/{$this->course->id}/lessons/{$lesson->id}")->assertStatus(403);
        $this->getJson("/api/learning/lessons/{$lesson->id}/vdocipher-otp")->assertStatus(403);
    }

    public function test_teacher_retains_exam_and_announcement_access_while_admin_passes_all(): void
    {
        Sanctum::actingAs($this->teacher);
        $this->getJson('/api/exams')->assertStatus(200);
        $this->getJson('/api/announcements/options')->assertStatus(200);

        Sanctum::actingAs($this->admin);
        $this->getJson('/api/admin/courses')->assertStatus(200);
        $this->getJson('/api/admin/orders')->assertStatus(200);
        $this->getJson('/api/admin/users')->assertStatus(200);
    }
}
