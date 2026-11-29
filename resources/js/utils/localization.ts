const BN_TO_EN_DICTIONARY: Record<string, string> = {
    'হোম': 'Home',
    'সকল কোর্স': 'All Courses',
    'কোর্স': 'Courses',
    'কোর্সসমূহ': 'Courses',
    'কোর্স বিবরণী': 'Course Details',
    'পদার্থবিজ্ঞান': 'Physics',
    'পদার্থবিজ্ঞান কোর্সসমূহ': 'Physics Courses',
    'রসায়ন': 'Chemistry',
    'উচ্চতর গণিত': 'Higher Mathematics',
    'গণিত': 'Mathematics',
    'জীববিজ্ঞান': 'Biology',
    'ভর্তি প্রস্তুতি': 'Admission Preparation',
    'ভর্তি প্রস্তুতি কোর্সসমূহ': 'Admission Prep Courses',
    'ভার্সিটি': 'Varsity',
    'মেডিকেল': 'Medical',
    'ইঞ্জিনিয়ারিং': 'Engineering',
    'দ্রুত লিঙ্কসমূহ': 'Quick Links',
    'জনপ্রিয় বিষয়সমূহ': 'Popular Subjects',
    'যোগাযোগ': 'Contact Us',
    'ফ্রি ক্লাস দেখুন': 'Free Classes',
    'ফ্রি ক্লাস': 'Free Classes',
    '১০০% বিশ্বস্ত লার্নিং প্ল্যাটফর্ম': '100% Trusted Learning Platform',
    'বাংলাদেশের অন্যতম শীর্ষস্থানীয় অনলাইন লার্নিং প্ল্যাটফর্ম। ঘরে বসেই দেশের সেরা শিক্ষকদের সাথে নাও সম্পূর্ণ প্রস্তুতি।': 'One of Bangladesh\'s leading online learning platforms. Take complete preparation with the nation\'s top educators from home.',
    'নতুন ব্যাচে ভর্তি চলছে! ২০% ছাড়ে এখনই এনরোল করুন।': 'New batch admission is open! Enroll now with a 20% discount.',
    '🎉 নতুন ব্যাচে ভর্তি চলছে! ২০% ছাড়ে এখনই এনরোল করুন।': '🎉 New batch admission is open! Enroll now with a 20% discount.',
    'সকাল ১০টা - রাত ১০টা (শনি - বৃহস্পতি)': '10:00 AM - 10:00 PM (Sat - Thu)',
    'হেল্পলাইন': 'Helpline',
    'লগইন': 'Login',
    'রেজিস্ট্রেশন': 'Register',
    'কার্ট': 'Cart',
    'বিস্তারিত দেখুন': 'View Details',
    'কোর্সটি কিনুন': 'Enroll Now',
    'এনরোল করুন': 'Enroll Now',
    'শুরু করুন': 'Start Learning',
    'ক্লাস শুরু': 'Start Class',
    'ফ্রি কোর্স': 'Free Course',
    'অনলাইন পরীক্ষা': 'Online Exams',
    'মডেল টেস্ট': 'Model Tests',
    'সাকসেস স্টোরি': 'Success Stories',
    'বুটক্যাম্প': 'Bootcamps',
    'ইভেন্ট': 'Events',
    'লাইভ এক্সাম': 'Live Exams',
    'ক্লাস রুটিন': 'Class Routine',
    'আমার অ্যাকাউন্ট': 'My Account',
    'ড্যাশবোর্ড': 'Dashboard',
    'প্রোফাইল': 'Profile',
    'পাসওয়ার্ড পরিবর্তন': 'Change Password',
    'লগআউট': 'Logout',
    'বিজ্ঞপ্তি': 'Notifications',
    'পয়েন্ট': 'Points',
    'এইচএসসি': 'HSC',
    'এসএসসি': 'SSC',
    'বিজ্ঞান': 'Science',
    'মানবিক': 'Humanities',
    'ব্যবসায় শিক্ষা': 'Business Studies',
    'পরীক্ষা': 'Exam',
    'পরীক্ষাসমূহ': 'Exams',
    'স্টোর': 'Store',
    'আমাদের সম্পর্কে': 'About Us',
    'সকল অধিকার সংরক্ষিত': 'All Rights Reserved',
    'কপিরাইট': 'Copyright',
    'শেয়ার': 'Share',
    'সার্টিফিকেট': 'Certificate',
    'লাইভ ক্লাস': 'Live Classes',
    'রেকর্ডেড ক্লাস': 'Recorded Classes',
    'লেকচার শিট': 'Lecture Sheets',
    'প্র্যাকটিস এক্সাম': 'Practice Exam',
    'মোট শিক্ষার্থী': 'Total Students',
    'রেটিং': 'Rating',
    'রিভিউ': 'Reviews',
    'শিক্ষার্থী': 'Students',
    'শিক্ষক': 'Teachers',
    'ইন্সট্রাক্টর': 'Instructors',
    'অর্ডার': 'Order',
    'পেমেন্ট': 'Payment',
    'অ্যান্ড্রয়েড অ্যাপ ডাউনলোড': 'Download Android App',
    '১ কোর্সেই SSC এর শতভাগ প্রস্তুতি': '100% Comprehensive SSC Preparation in 1 Course',
    '১ কোর্সেই HSC এর শতভাগ প্রস্তুতি': '100% Comprehensive HSC Preparation in 1 Course',
    'মাস্টার কোর্স': 'Master Course',
    'সকল কোর্স দেখুন': 'Browse All Courses',
    'কার্টে যুক্ত': 'In Cart',
    'ভর্তি চলছে': 'Admission Going On',
    'সম্পূর্ণ প্রস্তুতি': 'Complete Preparation',
    'দেশসেরা শিক্ষক': 'Nation\'s Best Teachers',
    'সেরা শিক্ষক': 'Top Educators',
    'লাইভ লেকচার': 'Live Lectures',
    'প্রশ্নব্যাংক সমাধান': 'Question Bank Solution',
    'মডেল টেস্ট ও অনুশীলন': 'Model Test & Practice',
    'অনলাইন ব্যাচ': 'Online Batch',
    'অ্যাকাডেমিক': 'Academic',
    'এডমিশন': 'Admission',
    'সাপোর্ট': 'Support',
    'লাইভ সাপোর্ট': 'Live Support',
    'কল করুন': 'Call Now',
    'সরাসরি কথা বলুন': 'Call Directly',
    'হোয়াটসঅ্যাপ সাপোর্ট': 'WhatsApp Support',
    'তাৎক্ষণিক চ্যাট করুন': 'Chat Instantly',
    'ইমেইল সাপোর্ট': 'Email Support',
    'যেকোনো জিজ্ঞাসায় মেইল করুন': 'Email us for any query',
};

export function translateBnToEn(text: string): string {
    if (!text) return '';
    const trimmed = text.trim();
    if (BN_TO_EN_DICTIONARY[trimmed]) {
        return BN_TO_EN_DICTIONARY[trimmed];
    }
    let result = trimmed;
    for (const [bn, en] of Object.entries(BN_TO_EN_DICTIONARY)) {
        if (result.includes(bn)) {
            result = result.replaceAll(bn, en);
        }
    }
    return result;
}

/**
 * Resolves localized text. Prefers enText when available, otherwise falls back to mainText translated to English.
 */
export function getLocalizedText(
    mainText?: string | null,
    enText?: string | null,
    language: 'en' | 'bn' = 'en'
): string {
    if (enText && enText.trim()) {
        return enText.trim();
    }
    if (mainText && mainText.trim()) {
        return translateBnToEn(mainText.trim());
    }
    return '';
}
