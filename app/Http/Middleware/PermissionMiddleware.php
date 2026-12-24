<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class PermissionMiddleware
{
    /**
     * Enforce granular RBAC permissions for custom role users.
     *
     * Usage examples:
     *   - middleware('permission:courses.delete')
     *   - middleware('permission:courses.view,courses.edit')
     *   - middleware('permission:teacher,exams.delete')  // allows real teachers OR custom role with exams.delete
     */
    public function handle(Request $request, Closure $next, string ...$permissions): Response
    {
        if (! Auth::check()) {
            abort(401, 'Authentication required.');
        }

        $user = Auth::user();

        // Super Admins always pass permission middleware
        if ($user->isAdmin()) {
            return $next($request);
        }

        // Handle special "teacher" token for endpoints shared between teachers and staff
        $allowTeacher = in_array('teacher', $permissions, true);
        $requiredPermissions = array_values(array_filter($permissions, fn (string $p) => $p !== 'teacher'));

        if ($allowTeacher && empty($user->custom_role_id) && $user->isTeacher()) {
            return $next($request);
        }

        if ($requiredPermissions !== [] && $user->hasAnyPermission($requiredPermissions)) {
            return $next($request);
        }

        abort(403, 'You do not have permission to perform this action.');
    }
}
