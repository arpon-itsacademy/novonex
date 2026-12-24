export interface User {
  id: number;
  name: string;
  phone: string;
  registration_number?: string | null;
  email: string;
  role: 'admin' | 'teacher' | 'student' | 'custom';
  is_teacher?: boolean;
  status: 'active' | 'inactive';
  points?: number;
  photo_url?: string | null;
  enrolled_courses_count?: number;
  unread_notifications_count?: number;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  courses_count?: number;
}

export interface Instructor {
  id: number;
  name: string;
  designation?: string;
  institution?: string;
  photo_url?: string | null;
  bio?: string | null;
  expertise?: string | null;
  courses_count?: number;
  teacher_profile?: {
    designation?: string;
    institution?: string;
    photo_url?: string | null;
    bio?: string | null;
  };
}

export interface Course {
  id: number;
  title: string;
  slug: string;
  short_description?: string | null;
  description?: string | null;
  thumbnail?: string | null;
  price: number;
  sale_price?: number | null;
  effective_price?: number;
  status?: string;
  lessons_count?: number;
  enrollments_count?: number;
  fake_enrollment_count?: number;
  is_enrolled?: boolean;
  instructor?: Instructor | null;
  instructors?: Instructor[];
  categories?: Category[];
  sections?: CourseSection[];
  nexpilot?: {
    id: number;
    title: string;
    price: number;
    is_active: boolean;
  } | null;
}

export interface CourseBundle {
  id: number;
  title: string;
  slug: string;
  thumbnail?: string | null;
  short_description?: string | null;
  regular_price: number;
  sale_price: number;
  courses_count?: number;
  courses?: { id: number; title: string; thumbnail?: string | null }[];
}

export interface LessonAttachment {
  id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  file_path: string;
  is_private?: boolean;
}

export interface Lesson {
  id: number;
  course_id: number;
  section_id: number;
  title: string;
  slug?: string;
  description?: string | null;
  video_provider?: string | null;
  video_url?: string | null;
  duration_minutes?: number | null;
  duration_seconds?: number | null;
  is_preview?: boolean;
  sort_order?: number;
  attachments?: LessonAttachment[];
  section?: { id: number; title: string };
}

export interface CourseSection {
  id: number;
  course_id: number;
  title: string;
  description?: string | null;
  sort_order?: number;
  lessons?: Lesson[];
}

export interface EnrolledCourseItem {
  course: Course;
  access_key?: string | null;
  enrolled_at?: string | null;
  expires_at?: string | null;
  is_expired?: boolean;
  total_lessons: number;
  completed_lessons: number;
  progress_percentage: number;
  last_lesson_id?: number | null;
  has_nexpilot?: boolean;
  nexpilot_id?: number | null;
  has_active_pilot?: boolean;
  pilot_price?: number;
  pilot_title?: string | null;
}

export interface LessonComment {
  id: number;
  content: string;
  created_at: string;
  attachment_url?: string | null;
  attachment_name?: string | null;
  user?: { id: number; name: string; role: string };
  replies?: LessonComment[];
}

export interface OrderRecord {
  id: number;
  order_number: string;
  final_amount: number;
  original_price: number;
  discount_amount?: number;
  coupon_code?: string | null;
  coupon_discount?: number;
  points_redeemed?: number;
  points_discount?: number;
  payment_status: 'paid' | 'pending' | 'failed' | 'cancelled' | 'refunded';
  order_status?: string;
  payment_method: string;
  created_at: string;
  course?: { id: number; title: string; slug: string; thumbnail?: string | null };
  items?: { id: number; course_id: number; price: number; course?: { id: number; title: string } }[];
}

export interface PageBlock {
  id: string;
  type: string;
  title: string;
  settings: Record<string, any>;
}

export interface WebsiteSettings {
  site_name?: string;
  site_tagline?: string;
  logo_url?: string | null;
  primary_color?: string;
  contact_phone?: string;
  contact_email?: string;
  manual_payment_settings?: {
    enabled?: boolean;
    instructions?: string;
    methods?: Array<{
      id?: string;
      name: string;
      number: string;
      type?: string;
      instruction?: string;
      enabled?: boolean;
    }>;
  };
  shurjopay_enabled?: boolean;
  [key: string]: any;
}

export interface ExamItem {
  id: number;
  title: string;
  description?: string | null;
  course_id?: number | null;
  course?: { id: number; title: string; slug?: string } | null;
  duration_minutes: number;
  total_marks: number;
  pass_marks: number;
  exam_type?: string;
  has_negative_marking?: boolean;
  negative_marks?: number;
  start_time?: string | null;
  end_time?: string | null;
  questions_count?: number;
  my_submission?: {
    id: number;
    obtained_marks: number;
    total_marks: number;
    status: string;
    submitted_at?: string;
  } | null;
}

export interface RoutineEvent {
  id: number;
  type: string;
  type_label: string;
  title: string;
  description?: string | null;
  start_time?: string | null;
  date?: string | null;
  time_display?: string;
  course_id?: number;
  course_title?: string;
  instructor_name?: string;
  is_live?: boolean;
  is_upcoming?: boolean;
  is_completed?: boolean;
  action_text?: string;
}

export interface NotificationItem {
  id: string;
  type?: string;
  data: {
    title?: string;
    message?: string;
    body?: string;
    url?: string;
    [key: string]: any;
  };
  read_at: string | null;
  created_at: string;
}

export interface DeviceSession {
  id: number;
  name: string;
  ip_address?: string | null;
  user_agent?: string | null;
  last_used_at?: string | null;
  created_at?: string | null;
  is_current?: boolean;
}
