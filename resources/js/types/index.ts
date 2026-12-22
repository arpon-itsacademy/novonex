export type UserRole = 'admin' | 'teacher' | 'student' | 'custom' | string;
export type UserStatus = 'active' | 'inactive';

export interface Role {
    id: number;
    name: string;
    slug: string;
    description?: string | null;
    permissions: string[];
    is_system?: boolean;
    users_count?: number;
    created_at?: string;
    updated_at?: string;
}

export interface PermissionCatalogModule {
    module: string;
    name: string;
    icon: string;
    permissions: {
        key: string;
        label: string;
    }[];
}

export interface User {
    id: number;
    name: string;
    phone: string;
    email: string;
    registration_number?: string | null;
    role: UserRole;
    custom_role_id?: number | null;
    custom_role?: Role | null;
    status: UserStatus;
    points?: number;
    enrolled_courses_count?: number;
    unread_notifications_count?: number;
    enrolled_courses?: Course[];
    instructed_courses?: Course[];
    photo_url?: string | null;
    designation?: string | null;
    institution?: string | null;
    teacher_profile?: {
        photo_url?: string | null;
        designation?: string | null;
        institution?: string | null;
        bio?: string | null;
    } | null;
    created_at?: string;
}

export interface Category {
    id: number;
    name: string;
    slug: string;
    description?: string;
    courses_count?: number;
}

export interface Course {
    id: number;
    title: string;
    slug: string;
    short_description?: string;
    description?: string;
    price: number;
    sale_price?: number | null;
    effective_price?: number;
    discount_percent?: number;
    thumbnail?: string | null;
    is_featured: boolean;
    enable_manual_payment?: boolean;
    enable_shurjopay?: boolean;
    status: 'draft' | 'published' | 'archived';
    features?: string[] | null;
    fake_enrollment_count?: number;
    class_starts_at?: string | null;
    access_duration_days?: number | null;
    access_expires_at?: string | null;
    is_enrolled?: boolean;
    action_buttons?: {
        id: string;
        label: string;
        type: 'upload' | 'link' | 'file';
        url: string;
        file_name?: string;
    }[] | null;
    enrolled_action_buttons?: {
        id: string;
        label: string;
        url: string;
        requires_access_key?: boolean;
    }[] | null;
    coupon_code?: string | null;
    coupon_discount_text?: string | null;
    discount_deadline?: string | null;
    how_to_buy_url?: string | null;
    instructors?: User[];
    instructor?: User;
    categories?: Category[];
    sections?: CourseSection[];
    lessons?: Lesson[];
    lessons_count?: number;
    enrollments_count?: number;
    nexpilot?: any;
    created_at?: string;
}

export interface CourseSection {
    id: number;
    course_id: number;
    title: string;
    description?: string | null;
    sort_order: number;
    lessons: Lesson[];
}

export interface LessonAttachment {
    id: number;
    lesson_id: number;
    file_name: string;
    file_type: string;
    file_size: number;
    formatted_size?: string;
    is_private: boolean;
    created_at?: string;
}

export interface Lesson {
    id: number;
    course_id: number;
    section_id: number;
    title: string;
    slug?: string;
    content?: string | null;
    video_provider?: 'youtube' | 'vdocipher' | null;
    video_url?: string | null;
    duration_minutes: number;
    duration_seconds?: number | null;
    is_preview: boolean;
    status: 'draft' | 'published';
    sort_order: number;
    attachments?: LessonAttachment[];
    section?: CourseSection;
    is_completed?: boolean;
}

export interface LessonComment {
    id: number;
    lesson_id: number;
    user_id: number;
    parent_id?: number | null;
    content: string;
    attachment_url?: string | null;
    attachment_name?: string | null;
    attachment_type?: 'image' | 'file' | null;
    created_at: string;
    user: {
        id: number;
        name: string;
        role: UserRole;
    };
    replies?: LessonComment[];
}

export interface OrderItem {
    id: number;
    order_id: number;
    course_id: number;
    price: number;
    allocated_net_price?: number;
    allocated_discount?: number;
    allocation_ratio?: number;
    course?: Course;
}

export interface Order {
    id: number;
    order_number: string;
    user_id: number;
    course_id: number;
    original_price: number;
    discount_amount: number;
    coupon_id?: number | null;
    coupon_code?: string | null;
    coupon_discount?: number;
    points_redeemed?: number;
    points_discount?: number;
    affiliate_id?: number | null;
    affiliate_code?: string | null;
    affiliate_discount?: number;
    dynamic_offer_id?: number | null;
    dynamic_offer_title?: string | null;
    dynamic_offer_discount?: number;
    has_nexpilot?: boolean;
    nexpilot_price?: number;
    final_amount: number;
    payment_status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';
    order_status: 'pending' | 'processing' | 'completed' | 'cancelled';
    payment_method: string;
    notes?: string | null;
    created_at: string;
    user?: User;
    course?: Course;
    items?: OrderItem[];
    latest_payment?: Payment;
}

export interface Payment {
    id: number;
    order_id: number;
    transaction_ref?: string;
    sender_phone?: string;
    amount: number;
    payment_method: string;
    status: 'pending' | 'approved' | 'rejected';
    verified_at?: string;
    notes?: string | null;
}

export interface LegacyWooOrderItem {
    product_id?: number | null;
    name: string;
    quantity: number;
    subtotal: number;
    total: number;
}

export interface LegacyWooOrder {
    id: number;
    source_site: string;
    wc_order_id: number;
    order_number: string;
    status: string;
    payment_status: 'paid' | 'pending' | 'cancelled' | 'refunded' | 'failed' | string;
    customer_id?: number | null;
    customer_name?: string | null;
    customer_email?: string | null;
    customer_phone?: string | null;
    sender_phone?: string | null;
    currency: string;
    subtotal: number;
    discount_total: number;
    total: number;
    payment_method?: string | null;
    payment_method_title?: string | null;
    transaction_id?: string | null;
    coupon_codes?: string | null;
    items_count: number;
    items_summary?: string | null;
    items?: LegacyWooOrderItem[] | null;
    customer_note?: string | null;
    ordered_at?: string | null;
    paid_at?: string | null;
    completed_at?: string | null;
    created_at?: string;
}

export interface LegacyWooOrderSummary {
    total_orders: number;
    completed_orders: number;
    paid_completed_orders: number;
    free_completed_orders: number;
    completed_revenue: number;
    on_hold_orders: number;
    on_hold_total: number;
    processing_orders: number;
    cancelled_orders: number;
    cancelled_total: number;
    filtered_count?: number;
    filtered_completed_revenue?: number;
    earliest_order_at?: string | null;
    latest_order_at?: string | null;
    payment_methods?: Array<{
        method: string;
        orders_count: number;
        revenue: number;
    }>;
}

export interface HeaderSubMenuItem {
    id: string;
    label: string;
    label_en?: string;
    url: string;
    is_external?: boolean;
    description?: string;
}

export interface HeaderMenuItem {
    id: string;
    label: string;
    label_en?: string;
    url: string;
    is_external?: boolean;
    highlight?: boolean;
    children?: HeaderSubMenuItem[];
}

export interface HeaderSettings {
    sticky?: boolean;
    show_theme_toggle?: boolean;
    show_auth_buttons?: boolean;
    logo_url?: string | null;
    logo_height?: number;
    brand_title?: string;
    brand_title_en?: string;
    brand_subtitle?: string;
    brand_subtitle_en?: string;
    announcement_enabled?: boolean;
    announcement_text?: string;
    announcement_text_en?: string;
    announcement_link?: string;
    announcement_bg?: string;
    cta_button_enabled?: boolean;
    cta_button_text?: string;
    cta_button_text_en?: string;
    cta_button_link?: string;
    menu_items?: HeaderMenuItem[];

    // 10 Minute School Style Sub-Header Banner
    banner_enabled?: boolean;
    banner_mode?: 'image' | 'text';
    banner_image_url?: string | null;
    banner_link?: string;
    banner_link_open_new_tab?: boolean;
    banner_bg_color?: string;
    banner_text_color?: string;
    banner_title?: string;
    banner_subtitle?: string;
    banner_btn_text?: string;
    banner_btn_link?: string;
    banner_btn_bg?: string;
    banner_btn_text_color?: string;
    banner_secondary_text?: string;
    banner_secondary_link?: string;
    banner_closeable?: boolean;
    banner_show_on?: 'all' | 'home';
}

export interface FooterLink {
    id: string;
    label: string;
    label_en?: string;
    url: string;
}

export interface FooterSocialLink {
    id: string;
    platform: string;
    url: string;
}

export interface FooterSettings {
    bg_color?: string;
    brand_title?: string;
    brand_title_en?: string;
    brand_subtitle?: string;
    brand_subtitle_en?: string;
    description?: string;
    description_en?: string;
    badge_text?: string;
    badge_text_en?: string;
    show_badge?: boolean;
    column_2_title?: string;
    column_2_title_en?: string;
    column_2_links?: FooterLink[];
    column_3_title?: string;
    column_3_title_en?: string;
    column_3_links?: FooterLink[];
    column_4_title?: string;
    column_4_title_en?: string;
    phone?: string;
    phone_hours?: string;
    phone_hours_en?: string;
    email?: string;
    address?: string;
    address_en?: string;
    social_links?: FooterSocialLink[];
    copyright_text?: string;
    copyright_text_en?: string;
    bottom_credit?: string;
    bottom_credit_en?: string;
}

export type ManualPaymentType = 'send_money' | 'payment' | 'cash_out';

export interface ManualPaymentGatewayConfig {
    enabled: boolean;
    name: string;
    account_number: string;
    type: ManualPaymentType;
    instructions?: string;
    instructions_en?: string;
}

export interface ManualPaymentSettings {
    bkash: ManualPaymentGatewayConfig;
    nagad: ManualPaymentGatewayConfig;
    rocket: ManualPaymentGatewayConfig;
}

export interface ShurjopaySettings {
    enabled: boolean;
    environment: 'sandbox' | 'live';
    live_api_url: string;
    live_username: string;
    live_password?: string;
    live_prefix: string;
    sandbox_api_url: string;
    sandbox_username: string;
    sandbox_password?: string;
    sandbox_prefix: string;
    display_name?: string;
    description?: string;
}

export interface VdocipherSettings {
    enabled: boolean;
    api_secret_key: string;
    folder_id?: string;
    watermark_enabled?: boolean;
}

export interface WebsiteSetting {
    id?: number;
    site_name: string;
    site_name_en?: string;
    site_tagline?: string;
    site_tagline_en?: string;
    default_language?: 'en' | 'bn';
    logo_url?: string | null;
    favicon_url?: string | null;
    contact_email?: string;
    contact_phone?: string;
    primary_color: string;
    secondary_color: string;
    copyright_text?: string;
    copyright_text_en?: string;
    header_settings?: HeaderSettings;
    footer_settings?: FooterSettings;
    manual_payment_settings?: ManualPaymentSettings;
    shurjopay_settings?: ShurjopaySettings;
    vdocipher_settings?: VdocipherSettings;
    point_settings?: {
        is_active: boolean;
        purchase_points_enabled?: boolean;
        redemption_enabled?: boolean;
        redemption_points?: number;
        redemption_amount?: number;
        max_redemption_percentage?: number;
        lesson_review_points_enabled?: boolean;
        points_per_lesson_review?: number;
    };
}

export interface SmsSetting {
    provider: string;
    api_token_masked?: string;
    has_token: boolean;
    sender_id?: string;
    sms_enabled: boolean;
    otp_enabled: boolean;
    otp_expiration_minutes: number;
    otp_resend_cooldown_seconds: number;
    recent_logs?: Array<{
        id: number;
        phone: string;
        message: string;
        status: string;
        created_at: string;
    }>;
}

export interface AppNotification {
    id: string;
    data: {
        type?: string;
        title: string;
        message: string;
        link?: string;
        [key: string]: any;
    };
    read_at?: string | null;
    created_at: string;
}

export interface MediaItem {
    id: number;
    user_id?: number | null;
    file_name: string;
    file_path: string;
    file_type: 'image' | 'document' | 'video' | 'audio' | 'other' | string;
    mime_type?: string | null;
    file_size: number;
    formatted_size?: string;
    url: string;
    created_at: string;
    user?: {
        id: number;
        name: string;
        email?: string;
    };
}

export interface SmsCampaign {
    id: number;
    user_id?: number | null;
    title: string;
    target_type: 'all' | 'students' | 'teachers' | 'course' | 'custom' | string;
    course_id?: number | null;
    message: string;
    total_recipients: number;
    sent_count: number;
    failed_count: number;
    status: 'completed' | 'processing' | 'failed' | string;
    created_at: string;
    course?: {
        id: number;
        title: string;
    };
    user?: {
        id: number;
        name: string;
    };
}

export * from './page';

export interface Exam {
    id: number;
    course_id?: number | null;
    created_by: number;
    title: string;
    slug: string;
    description?: string | null;
    total_marks: number;
    pass_marks?: number | null;
    has_negative_marking: boolean;
    negative_marks: number;
    duration_minutes: number;
    status: 'draft' | 'published' | 'archived';
    start_time?: string | null;
    end_time?: string | null;
    questions_count?: number;
    submissions_count?: number;
    course?: {
        id: number;
        title: string;
        slug: string;
    } | null;
    courses?: {
        id: number;
        title: string;
        slug: string;
    }[];
    creator?: {
        id: number;
        name: string;
        email: string;
    } | null;
    created_at: string;
    updated_at: string;
}

export interface ExamQuestion {
    id: number;
    exam_id: number;
    question_text: string;
    question_type: 'single_choice' | 'multiple_choice' | 'written_paper' | 'fill_in_the_blank';
    marks: number;
    negative_marks?: number | null;
    attachment_url?: string | null;
    explanation?: string | null;
    order: number;
    options?: { id: string; text: string }[] | null;
    correct_answers?: string[] | null;
    created_at?: string;
    updated_at?: string;
}

export interface ExamSubmissionAnswer {
    id: number;
    submission_id: number;
    question_id: number;
    student_answer?: string[] | null;
    is_correct?: boolean | null;
    marks_obtained: number;
    attachments?: { url: string; file_name?: string; file_type?: string }[] | null;
    teacher_feedback?: string | null;
    question?: ExamQuestion;
}

export interface ExamSubmission {
    id: number;
    exam_id: number;
    user_id: number;
    started_at: string;
    submitted_at?: string | null;
    total_marks: number;
    obtained_marks: number;
    total_questions: number;
    total_answered: number;
    total_skipped: number;
    total_correct: number;
    total_wrong: number;
    negative_marks_deducted: number;
    status: 'in_progress' | 'submitted' | 'evaluated';
    merit_position?: number;
    evaluated_by?: number | null;
    evaluation_notes?: string | null;
    evaluated_at?: string | null;
    created_at: string;
    user?: {
        id: number;
        name: string;
        email: string;
        phone?: string;
    };
    evaluator?: {
        id: number;
        name: string;
    };
    answers?: ExamSubmissionAnswer[];
    exam?: Exam;
}

export interface CourseBundle {
    id: number;
    title: string;
    slug: string;
    thumbnail?: string | null;
    short_description?: string | null;
    description?: string | null;
    regular_price: number | string;
    sale_price: number | string;
    status: 'draft' | 'published';
    courses_count?: number;
    total_regular_value?: number;
    discount_percentage?: number;
    courses?: Course[];
    created_at?: string;
    updated_at?: string;
}

export interface CoursePurchaseSmsSetting {
    id: number;
    enabled: boolean;
    general_template: string;
    created_at?: string;
    updated_at?: string;
}

export interface CourseSmsTemplate {
    id: number;
    type?: 'course' | 'bundle';
    course_id?: number | null;
    bundle_id?: number | null;
    template: string;
    is_active: boolean;
    course?: {
        id: number;
        title: string;
        price: number;
        slug: string;
    };
    bundle?: {
        id: number;
        title: string;
        regular_price: number | string;
        sale_price: number | string;
        slug: string;
    };
    created_at?: string;
    updated_at?: string;
}

