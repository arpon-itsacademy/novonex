import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../api/client';
import { SmsSetting, SmsCampaign } from '../../types';
import {
    Send,
    Users,
    BookOpen,
    UserCheck,
    PhoneCall,
    Sliders,
    MessageSquareText,
    CheckCircle2,
    AlertCircle,
    Info,
    RefreshCw,
    Loader2,
    Sparkles,
    GraduationCap,
    UserCheck2,
    Smartphone,
    HelpCircle,
    Copy,
    Check
} from 'lucide-react';

interface CourseOption {
    id: number;
    title: string;
    thumbnail?: string | null;
    enrollments_count: number;
}

interface SampleRecipient {
    name: string;
    phone: string;
    raw_phone?: string;
    email?: string;
    course_title?: string;
    rendered_preview?: string;
}

interface PreviewData {
    total_recipients: number;
    sample_recipients: SampleRecipient[];
    course?: { id: number; title: string; thumbnail?: string } | null;
    site_name?: string;
}

export const AdminSmsMarketingPage: React.FC = () => {
    // Gateway settings
    const [settings, setSettings] = useState<SmsSetting | null>(null);
    const [loadingSettings, setLoadingSettings] = useState(true);

    // Form states
    const [targetType, setTargetType] = useState<'students' | 'course' | 'active_students' | 'all' | 'teachers' | 'custom'>('students');
    const [selectedCourseId, setSelectedCourseId] = useState<number | ''>('');
    const [customNumbers, setCustomNumbers] = useState('');
    const [campaignTitle, setCampaignTitle] = useState('');
    const [message, setMessage] = useState('');

    // Auxiliary data
    const [courses, setCourses] = useState<CourseOption[]>([]);
    const [preview, setPreview] = useState<PreviewData | null>(null);
    const [loadingPreview, setLoadingPreview] = useState(false);
    const [campaigns, setCampaigns] = useState<SmsCampaign[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    // Execution states
    const [sending, setSending] = useState(false);
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [sendSuccessMessage, setSendSuccessMessage] = useState<string | null>(null);
    const [sendErrorMessage, setSendErrorMessage] = useState<string | null>(null);
    const [copiedTag, setCopiedTag] = useState<string | null>(null);

    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        fetchGatewaySettings();
        fetchCourses();
        fetchHistory();
    }, []);

    // Update preview when audience selection or course changes
    useEffect(() => {
        const timer = setTimeout(() => {
            fetchPreview();
        }, 300);
        return () => clearTimeout(timer);
    }, [targetType, selectedCourseId, customNumbers]);

    const fetchGatewaySettings = async () => {
        try {
            const { data } = await apiClient.get('/admin/sms-settings');
            setSettings(data);
        } catch {
            // silent fail
        } finally {
            setLoadingSettings(false);
        }
    };

    const fetchCourses = async () => {
        try {
            const { data } = await apiClient.get('/admin/sms-marketing/courses');
            setCourses(data || []);
            if (data && data.length > 0 && !selectedCourseId) {
                setSelectedCourseId(data[0].id);
            }
        } catch {
            // handle
        }
    };

    const fetchPreview = async () => {
        if (targetType === 'course' && !selectedCourseId) {
            setPreview({ total_recipients: 0, sample_recipients: [] });
            return;
        }

        setLoadingPreview(true);
        try {
            const { data } = await apiClient.post('/admin/sms-marketing/preview', {
                target_type: targetType,
                course_id: targetType === 'course' ? selectedCourseId : undefined,
                custom_numbers: targetType === 'custom' ? customNumbers : undefined,
                message: message,
            });
            setPreview(data);
        } catch {
            setPreview({ total_recipients: 0, sample_recipients: [] });
        } finally {
            setLoadingPreview(false);
        }
    };

    const fetchHistory = async () => {
        setLoadingHistory(true);
        try {
            const { data } = await apiClient.get('/admin/sms-marketing/history');
            setCampaigns(data.data || []);
        } catch {
            // handle
        } finally {
            setLoadingHistory(false);
        }
    };

    // Calculate SMS parts and characters
    const isUnicode = /[^\u0000-\u007F]/.test(message);
    const charCount = message.length;
    let smsParts = 1;
    if (charCount > 0) {
        if (isUnicode) {
            smsParts = charCount <= 70 ? 1 : Math.ceil(charCount / 67);
        } else {
            smsParts = charCount <= 160 ? 1 : Math.ceil(charCount / 153);
        }
    }
    const estimatedTotalSms = (preview?.total_recipients || 0) * smsParts;

    // Insert variable tag at cursor position
    const insertVariable = (variable: string) => {
        if (textareaRef.current) {
            const textarea = textareaRef.current;
            const start = textarea.selectionStart;
            const end = textarea.selectionEnd;
            const text = textarea.value;
            const before = text.substring(0, start);
            const after = text.substring(end, text.length);
            const newText = before + variable + after;
            setMessage(newText);
            setTimeout(() => {
                textarea.focus();
                textarea.setSelectionRange(start + variable.length, start + variable.length);
            }, 50);
        } else {
            setMessage(prev => prev + variable);
        }

        setCopiedTag(variable);
        setTimeout(() => setCopiedTag(null), 1500);
    };

    // Generate real-time live preview of message with replaced variables
    const getRenderedPreviewMessage = () => {
        if (!message.trim()) return '';

        const sample = preview?.sample_recipients?.[0];
        const sampleName = sample?.name || 'রাহিম আহমেদ (Rahim Ahmed)';
        const samplePhone = sample?.raw_phone || sample?.phone || '01712345678';
        const sampleEmail = sample?.email || 'student@gmail.com';
        const sampleCourse = preview?.course?.title || sample?.course_title || 'Physics 1st Paper';
        const siteName = preview?.site_name || 'Novonex Academy';
        const todayDate = new Date().toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });

        return message
            .replace(/\{name\}|\{student_name\}/g, sampleName)
            .replace(/\{phone\}|\{number\}/g, samplePhone)
            .replace(/\{email\}/g, sampleEmail)
            .replace(/\{course_title\}|\{course_name\}/g, sampleCourse)
            .replace(/\{site_name\}/g, siteName)
            .replace(/\{date\}/g, todayDate);
    };

    const handleSendCampaign = async () => {
        setShowConfirmModal(false);
        setSending(true);
        setSendSuccessMessage(null);
        setSendErrorMessage(null);

        try {
            const { data } = await apiClient.post('/admin/sms-marketing/send', {
                target_type: targetType,
                course_id: targetType === 'course' ? selectedCourseId : undefined,
                custom_numbers: targetType === 'custom' ? customNumbers : undefined,
                message,
                title: campaignTitle || undefined,
            });

            setSendSuccessMessage(data.message);
            setMessage('');
            setCampaignTitle('');
            fetchHistory();
        } catch (err: any) {
            setSendErrorMessage(err.response?.data?.message || 'Failed to send SMS. Please verify your gateway settings.');
        } finally {
            setSending(false);
        }
    };

    const dynamicTags = [
        { tag: '{name}', label: 'নাম (Name)', desc: 'শিক্ষার্থীর পুরো নাম', example: 'Rahim' },
        { tag: '{phone}', label: 'মোবাইল নম্বর (Phone)', desc: 'শিক্ষার্থীর ফোন নম্বর', example: '017XXXXXXXX' },
        { tag: '{course_title}', label: 'কোর্সের নাম (Course)', desc: 'এনরোল্ড কোর্সের নাম', example: 'Physics 1st Paper' },
        { tag: '{email}', label: 'ইমেইল (Email)', desc: 'শিক্ষার্থীর ইমেইল', example: 'student@gmail.com' },
        { tag: '{site_name}', label: 'ওয়েবসাইটের নাম (Site)', desc: 'একাডেমির নাম', example: 'Novonex Academy' },
        { tag: '{date}', label: 'আজকের তারিখ (Date)', desc: 'বর্তমান তারিখ', example: new Date().toLocaleDateString('en-GB') },
    ];

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-16">

            {/* Top Navigation Tabs */}
            <div className="bg-white p-2 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center gap-2">
                <Link
                    to="/admin/sms"
                    className="flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center gap-2 transition"
                >
                    <Sliders className="w-4 h-4 text-slate-500" />
                    <span>SMS Configuration</span>
                </Link>
                <div className="flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold bg-sky-600 text-white shadow-sm flex items-center justify-center gap-2">
                    <Send className="w-4 h-4 text-white" />
                    <span>SMS Marketing & Broadcast</span>
                </div>
                <Link
                    to="/admin/sms/auto-push"
                    className="flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center gap-2 transition"
                >
                    <Smartphone className="w-4 h-4 text-slate-500" />
                    <span>Auto SMS Push</span>
                </Link>
            </div>

            {/* Header & Gateway Banner */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shadow-inner">
                            <MessageSquareText className="w-6 h-6" />
                        </div>
                        <div>
                            <h1 className="text-xl font-black text-slate-900 tracking-tight">SMS Marketing & Announcement Hub</h1>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Send targeted or bulk SMS to all users, specific course students, or custom numbers using dynamic tags
                            </p>
                        </div>
                    </div>

                    {/* Gateway Status Badge */}
                    <div className="flex items-center gap-2">
                        {settings?.sms_enabled ? (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>GreenWeb Gateway Active</span>
                            </div>
                        ) : (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <Info className="w-3.5 h-3.5 text-amber-600" />
                                <span>Simulation Mode (Sandbox)</span>
                            </div>
                        )}
                    </div>
                </div>

                {!settings?.sms_enabled && (
                    <div className="mt-4 p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2">
                        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                            SMS gateway is currently in simulation/sandbox mode. Messages will be recorded in logs without deducting real mobile credit balance. Configure an API token in SMS Configuration to send live messages.
                        </span>
                    </div>
                )}
            </div>

            {/* Notification Alerts */}
            {sendSuccessMessage && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-sm flex items-center justify-between animate-in fade-in">
                    <div className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span className="font-bold">{sendSuccessMessage}</span>
                    </div>
                    <button
                        onClick={() => setSendSuccessMessage(null)}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {sendErrorMessage && (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-sm flex items-center justify-between animate-in fade-in">
                    <div className="flex items-center gap-2.5">
                        <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                        <span className="font-bold">{sendErrorMessage}</span>
                    </div>
                    <button
                        onClick={() => setSendErrorMessage(null)}
                        className="text-xs font-bold text-rose-700 hover:text-rose-900 underline cursor-pointer"
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {/* Main Form Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* Left 2 Cols: Form Inputs */}
                <div className="lg:col-span-2 space-y-6">

                    {/* Step 1: Target Audience Selection */}
                    <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-2xs space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <span className="w-6 h-6 rounded-full bg-sky-100 text-sky-700 font-black text-xs flex items-center justify-center">1</span>
                                <span>Select Target Audience (কারা এসএমএস পাবে)</span>
                            </h3>
                            {loadingPreview && (
                                <span className="inline-flex items-center gap-1.5 text-xs text-sky-600 font-semibold">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Calculating Recipients...</span>
                                </span>
                            )}
                        </div>

                        {/* Audience Type Cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {[
                                { id: 'students', label: 'All Students', icon: Users, desc: 'সকল রেজিস্টার্ড শিক্ষার্থী' },
                                { id: 'course', label: 'Specific Course', icon: BookOpen, desc: 'নির্দিষ্ট কোর্সে এনরোল্ড' },
                                { id: 'active_students', label: 'Active Enrolled', icon: GraduationCap, desc: 'সক্রিয় কোর্সে যুক্ত' },
                                { id: 'all', label: 'All Users', icon: UserCheck, desc: 'ওয়েবসাইটের সকল ইউজার' },
                                { id: 'teachers', label: 'Instructors', icon: UserCheck2, desc: 'সকল শিক্ষক ও ইন্সট্রাক্টর' },
                                { id: 'custom', label: 'Custom Numbers', icon: PhoneCall, desc: 'নির্দিষ্ট ফোন নম্বর ইনপুট' },
                            ].map((opt) => {
                                const Icon = opt.icon;
                                const isSelected = targetType === opt.id;
                                return (
                                    <button
                                        type="button"
                                        key={opt.id}
                                        onClick={() => setTargetType(opt.id as any)}
                                        className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                                            isSelected
                                                ? 'bg-sky-50/70 border-sky-500 ring-2 ring-sky-500/20 shadow-xs'
                                                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                        }`}
                                    >
                                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center mb-2.5 ${
                                            isSelected ? 'bg-sky-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            <Icon className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <p className={`text-xs font-bold leading-tight ${isSelected ? 'text-sky-950' : 'text-slate-800'}`}>
                                                {opt.label}
                                            </p>
                                            <p className="text-[10px] text-slate-400 mt-0.5">{opt.desc}</p>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Dynamic Course Selection */}
                        {targetType === 'course' && (
                            <div className="pt-2 animate-in fade-in space-y-1.5">
                                <label className="block text-xs font-bold text-slate-800">
                                    Select Course (কোর্স নির্বাচন করুন):
                                </label>
                                <select
                                    value={selectedCourseId}
                                    onChange={(e) => setSelectedCourseId(Number(e.target.value))}
                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-sky-500 focus:bg-white cursor-pointer"
                                >
                                    {courses.map((course) => (
                                        <option key={course.id} value={course.id}>
                                            {course.title} ({course.enrollments_count} enrolled students)
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {/* Custom Phone Numbers Input */}
                        {targetType === 'custom' && (
                            <div className="pt-2 animate-in fade-in space-y-1.5">
                                <label className="block text-xs font-bold text-slate-800">
                                    Mobile Numbers (কমা বা নতুন লাইনে ফোন নম্বর দিন):
                                </label>
                                <textarea
                                    rows={3}
                                    value={customNumbers}
                                    onChange={(e) => setCustomNumbers(e.target.value)}
                                    placeholder="017XXXXXXXX, 018XXXXXXXX, 019XXXXXXXX..."
                                    className="w-full px-3.5 py-2.5 font-mono bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-sky-500 focus:bg-white"
                                />
                                <p className="text-[11px] text-slate-400">
                                    Enter 11-digit valid Bangladeshi phone numbers. Duplicates and invalid numbers will be removed automatically.
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Step 2: Message Composer with Dynamic Tags */}
                    <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-2xs space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <span className="w-6 h-6 rounded-full bg-sky-100 text-sky-700 font-black text-xs flex items-center justify-center">2</span>
                                <span>Compose SMS & Insert Dynamic Tags (এসএমএস লিখুন)</span>
                            </h3>
                        </div>

                        {/* Campaign Title (Optional) */}
                        <div>
                            <input
                                type="text"
                                placeholder="Campaign Title (ঐচ্ছিক নাম, e.g. Physics 1st Paper Live Class Notice)"
                                value={campaignTitle}
                                onChange={(e) => setCampaignTitle(e.target.value)}
                                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-sky-500 focus:bg-white"
                            />
                        </div>

                        {/* Clickable Dynamic Tags Bar */}
                        <div className="p-3 bg-sky-50/60 rounded-2xl border border-sky-100 space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-sky-950 flex items-center gap-1">
                                    <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                                    <span>Available Dynamic Tags (ক্লিক করলেই মেসেজে যুক্ত হবে):</span>
                                </span>
                                {copiedTag && (
                                    <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                                        <Check className="w-3 h-3" />
                                        <span>Inserted {copiedTag}</span>
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {dynamicTags.map((dt) => (
                                    <button
                                        type="button"
                                        key={dt.tag}
                                        onClick={() => insertVariable(dt.tag)}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-sky-100 text-slate-800 hover:text-sky-900 font-mono text-xs font-semibold rounded-xl border border-sky-200/80 shadow-2xs transition-all hover:scale-105 cursor-pointer"
                                        title={`${dt.desc} - Example: ${dt.example}`}
                                    >
                                        <span className="text-sky-600 font-bold">+</span>
                                        <span>{dt.tag}</span>
                                        <span className="text-[10px] text-slate-400 font-sans font-normal">({dt.label})</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Message Textarea */}
                        <div>
                            <textarea
                                ref={textareaRef}
                                rows={5}
                                required
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                                placeholder="Dear {name}, your live class on {course_title} will begin at 8:00 PM tonight. Please join on time. - {site_name}"
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm leading-relaxed focus:outline-hidden focus:ring-2 focus:ring-sky-500 focus:bg-white"
                            />
                        </div>

                        {/* Character and SMS calculation indicator */}
                        <div className="flex flex-wrap items-center justify-between text-xs bg-slate-50 p-3.5 rounded-2xl border border-slate-100 gap-3">
                            <div className="flex items-center gap-3 flex-wrap">
                                <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                                    isUnicode ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-700'
                                }`}>
                                    {isUnicode ? 'Unicode (বাংলা / ইমোজি)' : 'GSM / ASCII (English)'}
                                </span>
                                <span className="text-slate-600 font-medium">
                                    Characters: <strong className="text-slate-900">{charCount}</strong>
                                </span>
                                <span className="text-slate-600 font-medium">
                                    Per Recipient: <strong className="text-sky-700">{smsParts}</strong> SMS
                                </span>
                            </div>

                            <div className="text-slate-600 font-medium text-[11px]">
                                Estimated Credits: <strong className="text-slate-900 font-bold">{estimatedTotalSms}</strong> Credits
                            </div>
                        </div>

                        {/* Live Message Preview (Real Render) */}
                        {message.trim() && (
                            <div className="p-4 bg-slate-900 text-white rounded-2xl space-y-2 border border-slate-800 shadow-md animate-in fade-in">
                                <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800 pb-2">
                                    <span className="flex items-center gap-1.5 font-bold text-sky-400">
                                        <Smartphone className="w-3.5 h-3.5" />
                                        <span>Live Recipient SMS Preview (শিক্ষার্থীর ফোনে যেভাবে পৌঁছাবে):</span>
                                    </span>
                                    <span className="text-[10px] text-slate-500 font-mono">
                                        {preview?.sample_recipients?.[0]?.name ? `Sample: ${preview.sample_recipients[0].name}` : 'Sample Student'}
                                    </span>
                                </div>
                                <div className="p-3 bg-slate-800/90 rounded-xl text-xs font-mono text-slate-200 leading-relaxed whitespace-pre-wrap border border-slate-700/60">
                                    {getRenderedPreviewMessage()}
                                </div>
                            </div>
                        )}

                        {/* Action buttons */}
                        <div className="pt-2 flex items-center justify-end gap-3">
                            <button
                                type="button"
                                disabled={sending || !message.trim() || (preview?.total_recipients || 0) === 0}
                                onClick={() => setShowConfirmModal(true)}
                                className="w-full sm:w-auto px-8 py-3 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-sm font-bold shadow-lg shadow-sky-600/30 flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
                            >
                                {sending ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Sending SMS Broadcast...</span>
                                    </>
                                ) : (
                                    <>
                                        <Send className="w-4 h-4" />
                                        <span>Send to {preview?.total_recipients || 0} Recipients</span>
                                    </>
                                )}
                            </button>
                        </div>

                    </div>
                </div>

                {/* Right 1 Col: Summary & Audience Preview */}
                <div className="space-y-6">

                    {/* Live Audience Card */}
                    <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                Audience Summary
                            </h4>
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 font-mono">
                                {preview?.total_recipients || 0}
                            </span>
                        </div>

                        <div className="space-y-3">
                            <div className="text-xs">
                                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Target Audience</span>
                                <span className="font-bold text-slate-800 capitalize">
                                    {targetType === 'students' && 'All Registered Students (সকল শিক্ষার্থী)'}
                                    {targetType === 'course' && 'Specific Course Enrolled Students'}
                                    {targetType === 'active_students' && 'Enrolled Active Students (সক্রিয় শিক্ষার্থী)'}
                                    {targetType === 'all' && 'All Registered Users (সকল ইউজার)'}
                                    {targetType === 'teachers' && 'Instructors & Staff (শিক্ষক)'}
                                    {targetType === 'custom' && 'Custom Mobile Numbers'}
                                </span>
                            </div>

                            {preview?.course && (
                                <div className="text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex items-center gap-2.5">
                                    {preview.course.thumbnail && (
                                        <img
                                            src={preview.course.thumbnail}
                                            alt=""
                                            className="w-10 h-10 rounded-lg object-cover"
                                        />
                                    )}
                                    <div className="truncate">
                                        <p className="font-bold text-slate-800 truncate text-xs">{preview.course.title}</p>
                                        <p className="text-[10px] text-slate-400">Selected Course</p>
                                    </div>
                                </div>
                            )}

                            {/* Sample Recipients */}
                            <div>
                                <span className="text-slate-400 block text-[10px] uppercase font-semibold mb-1.5">
                                    Sample Recipients ({preview?.sample_recipients?.length || 0})
                                </span>
                                {preview?.sample_recipients && preview.sample_recipients.length > 0 ? (
                                    <div className="space-y-1.5">
                                        {preview.sample_recipients.map((item, idx) => (
                                            <div
                                                key={idx}
                                                className="text-xs px-3 py-2 bg-slate-50 rounded-xl border border-slate-100 space-y-0.5"
                                            >
                                                <div className="flex items-center justify-between">
                                                    <span className="font-bold text-slate-800 truncate max-w-[130px]">
                                                        {item.name}
                                                    </span>
                                                    <span className="font-mono text-[11px] text-slate-500 font-semibold">
                                                        {item.phone}
                                                    </span>
                                                </div>
                                                {item.course_title && (
                                                    <div className="text-[10px] text-sky-700 font-medium truncate">
                                                        Course: {item.course_title}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-xs text-slate-400 italic">No recipients found</p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Quick Pre-built SMS Templates Box */}
                    <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                            <span>Pre-built Templates (তৈরি টেমপ্লেট)</span>
                        </h4>
                        <div className="space-y-2">
                            {[
                                {
                                    title: 'Live Class Notice (লাইভ ক্লাস নোটিশ)',
                                    text: 'Dear {name}, your live lecture for {course_title} will begin tonight at 8:00 PM. Please join on time. - {site_name}'
                                },
                                {
                                    title: 'Exam / Quiz Alert (পরীক্ষার নোটিশ)',
                                    text: 'Hello {name}, your scheduled exam for {course_title} is now active. Please log in to complete it. - {site_name}'
                                },
                                {
                                    title: 'Course Welcome (এনরোলমেন্ট শুভেচ্ছা)',
                                    text: 'Welcome {name}! Your enrollment in {course_title} has been confirmed. Happy learning! - {site_name}'
                                },
                                {
                                    title: 'Discount Offer (অফার বিজ্ঞপ্তি)',
                                    text: 'Dear {name}, special discount offer is live on all courses at {site_name}! Visit today to enroll.'
                                },
                                {
                                    title: 'Urgent Reschedule Notice (জরুরি বিজ্ঞপ্তি)',
                                    text: 'Important Notice: Today\'s class for {course_title} has been rescheduled. We will inform you soon. - {site_name}'
                                },
                            ].map((tpl, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    onClick={() => setMessage(tpl.text)}
                                    className="w-full text-left p-2.5 bg-slate-50 hover:bg-sky-50 rounded-xl border border-slate-100 hover:border-sky-200 transition text-xs cursor-pointer group"
                                >
                                    <span className="font-bold text-slate-800 group-hover:text-sky-900 block">{tpl.title}</span>
                                    <span className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{tpl.text}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                </div>
            </div>

            {/* Campaign History Table */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                    <div>
                        <h3 className="text-base font-bold text-slate-900">Previous SMS Campaign History</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Details and delivery report of recently broadcast campaigns</p>
                    </div>
                    <button
                        onClick={fetchHistory}
                        className="p-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                        title="Refresh"
                    >
                        <RefreshCw className={`w-4 h-4 ${loadingHistory ? 'animate-spin' : ''}`} />
                    </button>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                                <th className="py-3.5 px-6">Campaign Title</th>
                                <th className="py-3.5 px-6">Target Audience</th>
                                <th className="py-3.5 px-6">Message Summary</th>
                                <th className="py-3.5 px-6 text-center">Delivery (Sent/Failed)</th>
                                <th className="py-3.5 px-6 text-right">Date & Time</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                            {campaigns.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-12 text-center text-slate-400">
                                        No SMS campaigns broadcasted yet.
                                    </td>
                                </tr>
                            ) : (
                                campaigns.map((c) => (
                                    <tr key={c.id} className="hover:bg-slate-50/50 transition">
                                        <td className="py-4 px-6 font-bold text-slate-900">
                                            {c.title}
                                        </td>
                                        <td className="py-4 px-6">
                                            {c.course ? (
                                                <span className="font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-md border border-sky-100">
                                                    {c.course.title}
                                                </span>
                                            ) : (
                                                <span className="font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md capitalize">
                                                    {c.target_type === 'students' ? 'All Students' : c.target_type === 'all' ? 'All Users' : c.target_type.replace('_', ' ')}
                                                </span>
                                            )}
                                        </td>
                                        <td className="py-4 px-6 max-w-xs truncate text-slate-600 font-sans" title={c.message}>
                                            {c.message}
                                        </td>
                                        <td className="py-4 px-6 text-center">
                                            <span className="font-bold text-emerald-600">{c.sent_count} Sent</span>
                                            {c.failed_count > 0 && (
                                                <span className="text-rose-600 font-bold ml-1.5">({c.failed_count} Failed)</span>
                                            )}
                                        </td>
                                        <td className="py-4 px-6 text-right font-medium text-slate-400 text-[11px]">
                                            {new Date(c.created_at).toLocaleString('en-US', {
                                                dateStyle: 'medium',
                                                timeStyle: 'short'
                                            })}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Confirmation Modal */}
            {showConfirmModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-md p-6 animate-in fade-in zoom-in-95 space-y-4">
                        <div className="w-12 h-12 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center mx-auto">
                            <Send className="w-6 h-6" />
                        </div>
                        <div className="text-center">
                            <h3 className="text-base font-bold text-slate-900">
                                Confirm SMS Broadcast
                            </h3>
                            <p className="text-xs text-slate-500 mt-1">
                                Are you sure you want to broadcast this message to the selected audience?
                            </p>
                        </div>

                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 text-xs">
                            <div className="flex justify-between">
                                <span className="text-slate-500">Target Group:</span>
                                <strong className="text-slate-900 capitalize">{preview?.course?.title || targetType.replace('_', ' ')}</strong>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Total Recipients:</span>
                                <strong className="text-slate-900 font-mono">{preview?.total_recipients}</strong>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">SMS Parts per recipient:</span>
                                <strong className="text-slate-900 font-mono">{smsParts}</strong>
                            </div>
                            <div className="flex justify-between pt-1 border-t border-slate-200">
                                <span className="text-slate-500">Estimated Total Credits:</span>
                                <strong className="text-sky-700 font-bold font-mono">{estimatedTotalSms}</strong>
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => setShowConfirmModal(false)}
                                className="px-4 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-50 cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleSendCampaign}
                                className="px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold shadow-md shadow-sky-600/20 cursor-pointer"
                            >
                                Yes, Send Broadcast Now
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
};
