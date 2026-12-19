import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Lesson, CourseSection, LessonAttachment, LessonComment } from '../../types';
import { 
    PlayCircle, 
    CheckCircle2, 
    Circle, 
    Download, 
    ChevronLeft, 
    ChevronRight, 
    Menu, 
    X, 
    BookOpen, 
    Paperclip, 
    MessageSquare, 
    Send, 
    Sparkles, 
    ArrowLeft,
    Check,
    ExternalLink,
    Loader2,
    AlertCircle,
    ShieldCheck,
    Eye,
    Star,
    Edit3,
    Gem,
    FileText,
    Trash2
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useSettings } from '../../context/SettingsContext';
import { usePointReward } from '../../context/PointRewardContext';
import { PlyrVideoPlayer } from '../../components/shared/PlyrVideoPlayer';
import { formatLessonDuration } from '../../utils/duration';

export const LessonPlayerPage: React.FC = () => {
    const { courseId, lessonId } = useParams<{ courseId: string; lessonId?: string }>();
    const navigate = useNavigate();
    const { user, updateUser } = useAuth();
    const { settings } = useSettings();
    const { triggerPointReward } = usePointReward();
    const { t, language } = useLanguage();

    const [lesson, setLesson] = useState<Lesson | null>(null);
    const [sections, setSections] = useState<CourseSection[]>([]);
    const [completedLessonIds, setCompletedLessonIds] = useState<number[]>([]);
    const [isCompleted, setIsCompleted] = useState(false);
    const [comments, setComments] = useState<LessonComment[]>([]);
    const [commentText, setCommentText] = useState('');
    const [commentAttachment, setCommentAttachment] = useState<File | null>(null);
    const [commentAttachmentPreview, setCommentAttachmentPreview] = useState<string | null>(null);
    const commentFileInputRef = React.useRef<HTMLInputElement | null>(null);

    const [replyText, setReplyText] = useState<Record<number, string>>({});
    const [replyAttachment, setReplyAttachment] = useState<Record<number, File | null>>({});
    const [replyAttachmentPreview, setReplyAttachmentPreview] = useState<Record<number, string | null>>({});
    const replyFileInputRefs = React.useRef<Record<number, HTMLInputElement | null>>({});
    const [activeReplyId, setActiveReplyId] = useState<number | null>(null);
    const [submittingReply, setSubmittingReply] = useState<Record<number, boolean>>({});

    // Lightbox modal for full-size image attachment preview
    const [previewModalImage, setPreviewModalImage] = useState<string | null>(null);

    // Edit Comment / Reply State
    const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
    const [editCommentText, setEditCommentText] = useState<string>('');
    const [editCommentAttachment, setEditCommentAttachment] = useState<File | null>(null);
    const [editCommentAttachmentPreview, setEditCommentAttachmentPreview] = useState<string | null>(null);
    const [editCommentExistingAttachmentUrl, setEditCommentExistingAttachmentUrl] = useState<string | null>(null);
    const [editCommentExistingAttachmentName, setEditCommentExistingAttachmentName] = useState<string | null>(null);
    const [editCommentExistingAttachmentType, setEditCommentExistingAttachmentType] = useState<string | null>(null);
    const [editCommentRemoveExistingAttachment, setEditCommentRemoveExistingAttachment] = useState<boolean>(false);
    const editFileInputRef = React.useRef<HTMLInputElement | null>(null);
    const [submittingEdit, setSubmittingEdit] = useState<boolean>(false);

    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [togglingProgress, setTogglingProgress] = useState(false);
    const [submittingComment, setSubmittingComment] = useState(false);
    const [canManageBuilder, setCanManageBuilder] = useState(false);

    // Class Rating & Reviews State
    const [reviewStats, setReviewStats] = useState<{ total_reviews: number; average_rating: number; distribution?: Record<number, number> } | null>(null);
    const [myReview, setMyReview] = useState<{ id?: number; rating: number; review: string | null; updated_at?: string; points_awarded?: number } | null>(null);
    const [studentReviews, setStudentReviews] = useState<any[]>([]);
    const [ratingValue, setRatingValue] = useState<number>(5);
    const [ratingHover, setRatingHover] = useState<number>(0);
    const [reviewText, setReviewText] = useState<string>('');
    const [isEditingReview, setIsEditingReview] = useState<boolean>(false);
    const [submittingReview, setSubmittingReview] = useState<boolean>(false);
    const [reviewSuccessMessage, setReviewSuccessMessage] = useState<string | null>(null);

    // VdoCipher DRM playback state
    const [vdoOtpData, setVdoOtpData] = useState<{ otp: string; playbackInfo: string; embedUrl?: string } | null>(null);
    const [vdoLoading, setVdoLoading] = useState(false);
    const [vdoError, setVdoError] = useState<string | null>(null);

    const isVdoCipher = Boolean(
        lesson?.video_provider === 'vdocipher' ||
        (lesson?.video_url && (
            lesson.video_url.includes('vdocipher') ||
            lesson.video_url.includes('[vdo') ||
            /^[a-f0-9]{32}$/i.test(lesson.video_url.trim())
        ))
    );

    useEffect(() => {
        if (!lesson || !isVdoCipher) {
            setVdoOtpData(null);
            setVdoError(null);
            return;
        }

        const rawUrl = lesson.video_url?.trim() || '';
        if (rawUrl.startsWith('<iframe') || rawUrl.includes('player.vdocipher.com/v2/?otp=')) {
            setVdoOtpData({ otp: '', playbackInfo: '', embedUrl: rawUrl });
            return;
        }

        let isMounted = true;
        setVdoLoading(true);
        setVdoError(null);

        apiClient.get(`/learning/lessons/${lesson.id}/vdocipher-otp`)
            .then(({ data }) => {
                if (isMounted) {
                    setVdoOtpData({
                        otp: data.otp,
                        playbackInfo: data.playbackInfo,
                        embedUrl: data.embedUrl,
                    });
                }
            })
            .catch((err: any) => {
                if (isMounted) {
                    console.error('Failed to get VdoCipher OTP:', err);
                    setVdoError(err.response?.data?.message || 'Failed to authenticate secure DRM video playback.');
                }
            })
            .finally(() => {
                if (isMounted) setVdoLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, [lesson?.id, lesson?.video_url, isVdoCipher]);

    useEffect(() => {
        if (!lessonId) {
            setLoading(true);
            apiClient.get(`/learning/${courseId}/first-lesson`)
                .then(({ data }) => {
                    if (data?.lesson_id) {
                        navigate(`/learning/${courseId}/lessons/${data.lesson_id}`, { replace: true });
                    } else if (data?.course_slug) {
                        navigate(`/courses/${data.course_slug}`, { replace: true });
                    } else {
                        navigate('/courses');
                    }
                })
                .catch((err: any) => {
                    if (err.response?.data?.is_expired) {
                        alert(err.response?.data?.message || 'Your access to this course has expired.');
                        navigate('/student/my-courses', { replace: true });
                        return;
                    }
                    const slug = err.response?.data?.course_slug;
                    if (slug) {
                        navigate(`/courses/${slug}`, { replace: true });
                    } else {
                        navigate('/courses');
                    }
                })
                .finally(() => {
                    setLoading(false);
                });
            return;
        }

        fetchLessonData();
        fetchComments();
        fetchLessonReviews();
    }, [courseId, lessonId]);

    const fetchLessonData = async () => {
        setLoading(true);
        try {
            const { data } = await apiClient.get(`/learning/${courseId}/lessons/${lessonId}`);
            setLesson(data.lesson);
            setSections(data.sections || []);
            setCompletedLessonIds(data.completed_lesson_ids || []);
            setIsCompleted(data.is_completed || false);
            setCanManageBuilder(Boolean(data.can_manage_builder));
        } catch (err: any) {
            alert(err.response?.data?.message || 'Failed to access lesson.');
            navigate(`/courses`);
        } finally {
            setLoading(false);
        }
    };

    const fetchComments = async () => {
        try {
            const { data } = await apiClient.get(`/learning/lessons/${lessonId}/comments`);
            setComments(data || []);
        } catch {}
    };

    const fetchLessonReviews = async () => {
        if (!lessonId) return;
        try {
            const { data } = await apiClient.get(`/learning/lessons/${lessonId}/reviews`);
            setReviewStats(data.stats || null);
            setMyReview(data.my_review || null);
            setStudentReviews(data.reviews || []);
            if (data.my_review) {
                setRatingValue(data.my_review.rating || 5);
                setReviewText(data.my_review.review || '');
            } else {
                setRatingValue(5);
                setReviewText('');
                setIsEditingReview(false);
            }
        } catch (err) {
            console.error('Failed to load lesson reviews', err);
        }
    };

    const handleSubmitReview = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!lesson) return;
        setSubmittingReview(true);
        setReviewSuccessMessage(null);
        try {
            const { data } = await apiClient.post(`/learning/lessons/${lesson.id}/reviews`, {
                rating: ratingValue,
                review: reviewText.trim() || null,
            });
            setMyReview(data.review);
            if (data.stats) {
                setReviewStats(prev => ({
                    total_reviews: data.stats.total_reviews,
                    average_rating: data.stats.average_rating,
                    distribution: prev?.distribution,
                }));
            }
            setIsEditingReview(false);
            setReviewSuccessMessage(data.message || 'Review submitted successfully!');

            // Trigger points reward sound and flying animation if points were awarded
            if (data.points_awarded && data.points_awarded > 0) {
                triggerPointReward({
                    amount: data.points_awarded,
                    title: `+${data.points_awarded} Class Review Reward!`,
                });
                if (data.user_points !== undefined && user) {
                    updateUser({ ...user, points: data.user_points });
                }
            }

            fetchLessonReviews();
        } catch (err: any) {
            alert(err.response?.data?.message || 'Failed to submit class review.');
        } finally {
            setSubmittingReview(false);
        }
    };

    const handleToggleComplete = async () => {
        if (!lesson) return;
        setTogglingProgress(true);
        try {
            const { data } = await apiClient.post(`/learning/lessons/${lesson.id}/progress`);
            setIsCompleted(data.is_completed);
            if (data.is_completed) {
                setCompletedLessonIds(prev => [...prev, lesson.id]);
            } else {
                setCompletedLessonIds(prev => prev.filter(id => id !== lesson.id));
            }
        } catch {}
        finally {
            setTogglingProgress(false);
        }
    };

    const handleCommentFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 20 * 1024 * 1024) {
            alert('File size must be under 20MB');
            return;
        }

        setCommentAttachment(file);
        if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = () => setCommentAttachmentPreview(reader.result as string);
            reader.readAsDataURL(file);
        } else {
            setCommentAttachmentPreview(null);
        }
    };

    const handleRemoveCommentFile = () => {
        setCommentAttachment(null);
        setCommentAttachmentPreview(null);
        if (commentFileInputRef.current) {
            commentFileInputRef.current.value = '';
        }
    };

    const handleReplyFileChange = (commentId: number, e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 20 * 1024 * 1024) {
            alert('File size must be under 20MB');
            return;
        }

        setReplyAttachment(prev => ({ ...prev, [commentId]: file }));
        if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = () => setReplyAttachmentPreview(prev => ({ ...prev, [commentId]: reader.result as string }));
            reader.readAsDataURL(file);
        } else {
            setReplyAttachmentPreview(prev => ({ ...prev, [commentId]: null }));
        }
    };

    const handleRemoveReplyFile = (commentId: number) => {
        setReplyAttachment(prev => ({ ...prev, [commentId]: null }));
        setReplyAttachmentPreview(prev => ({ ...prev, [commentId]: null }));
        if (replyFileInputRefs.current[commentId]) {
            replyFileInputRefs.current[commentId]!.value = '';
        }
    };

    const handlePostComment = async (e: React.FormEvent) => {
        e.preventDefault();
        if ((!commentText.trim() && !commentAttachment) || !lesson) return;

        setSubmittingComment(true);
        try {
            const formData = new FormData();
            if (commentText.trim()) {
                formData.append('content', commentText.trim());
            }
            if (commentAttachment) {
                formData.append('attachment', commentAttachment);
            }

            const { data } = await apiClient.post(`/learning/lessons/${lesson.id}/comments`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setComments(prev => [data.comment, ...prev]);
            setCommentText('');
            handleRemoveCommentFile();
            alert('Your question has been posted. A notification was sent to the course instructor.');
        } catch (err: any) {
            alert(err.response?.data?.message || 'Failed to submit comment.');
        } finally {
            setSubmittingComment(false);
        }
    };

    const handlePostReply = async (commentId: number) => {
        const text = replyText[commentId] || '';
        const file = replyAttachment[commentId];
        if (!text.trim() && !file) return;

        setSubmittingReply(prev => ({ ...prev, [commentId]: true }));
        try {
            const formData = new FormData();
            if (text.trim()) {
                formData.append('content', text.trim());
            }
            if (file) {
                formData.append('attachment', file);
            }

            const { data } = await apiClient.post(`/learning/comments/${commentId}/reply`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setComments(prev => prev.map(c => {
                if (c.id === commentId) {
                    return {
                        ...c,
                        replies: [...(c.replies || []), data.reply],
                    };
                }
                return c;
            }));
            setReplyText(prev => ({ ...prev, [commentId]: '' }));
            handleRemoveReplyFile(commentId);
            setActiveReplyId(null);
        } catch (err: any) {
            alert(err.response?.data?.message || 'Failed to submit reply.');
        } finally {
            setSubmittingReply(prev => ({ ...prev, [commentId]: false }));
        }
    };

    const handleStartEdit = (targetComment: LessonComment) => {
        setEditingCommentId(targetComment.id);
        setEditCommentText(targetComment.content || '');
        setEditCommentAttachment(null);
        setEditCommentAttachmentPreview(null);
        setEditCommentExistingAttachmentUrl(targetComment.attachment_url || null);
        setEditCommentExistingAttachmentName(targetComment.attachment_name || null);
        setEditCommentExistingAttachmentType(targetComment.attachment_type || null);
        setEditCommentRemoveExistingAttachment(false);
    };

    const handleCancelEdit = () => {
        setEditingCommentId(null);
        setEditCommentText('');
        setEditCommentAttachment(null);
        setEditCommentAttachmentPreview(null);
        setEditCommentExistingAttachmentUrl(null);
        setEditCommentExistingAttachmentName(null);
        setEditCommentExistingAttachmentType(null);
        setEditCommentRemoveExistingAttachment(false);
    };

    const handleEditFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 20 * 1024 * 1024) {
            alert('File size must be under 20MB');
            return;
        }

        setEditCommentAttachment(file);
        setEditCommentRemoveExistingAttachment(true);
        if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = () => setEditCommentAttachmentPreview(reader.result as string);
            reader.readAsDataURL(file);
        } else {
            setEditCommentAttachmentPreview(null);
        }
    };

    const handleRemoveEditNewFile = () => {
        setEditCommentAttachment(null);
        setEditCommentAttachmentPreview(null);
        if (editFileInputRef.current) {
            editFileInputRef.current.value = '';
        }
    };

    const handleSaveEdit = async (commentId: number, isReply: boolean, parentId?: number | null) => {
        const hasExistingAttachment = !editCommentRemoveExistingAttachment && !!editCommentExistingAttachmentUrl;
        if (!editCommentText.trim() && !editCommentAttachment && !hasExistingAttachment) {
            alert('Comment cannot be completely empty.');
            return;
        }

        setSubmittingEdit(true);
        try {
            const formData = new FormData();
            formData.append('content', editCommentText.trim());
            if (editCommentRemoveExistingAttachment) {
                formData.append('remove_attachment', 'true');
            }
            if (editCommentAttachment) {
                formData.append('attachment', editCommentAttachment);
            }

            const { data } = await apiClient.post(`/learning/comments/${commentId}`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });

            if (isReply && parentId) {
                setComments(prev => prev.map(c => {
                    if (c.id === parentId) {
                        return {
                            ...c,
                            replies: (c.replies || []).map(r => r.id === commentId ? { ...r, ...data.comment } : r)
                        };
                    }
                    return c;
                }));
            } else {
                setComments(prev => prev.map(c => c.id === commentId ? { ...c, ...data.comment } : c));
            }

            handleCancelEdit();
        } catch (err: any) {
            alert(err.response?.data?.message || 'Failed to update comment.');
        } finally {
            setSubmittingEdit(false);
        }
    };

    const handleDeleteComment = async (commentId: number, isReply: boolean, parentId?: number | null) => {
        const confirmMsg = isReply 
            ? 'Are you sure you want to delete this reply?' 
            : 'Are you sure you want to delete this question? Any replies under it will also be deleted.';
        if (!window.confirm(confirmMsg)) return;

        try {
            await apiClient.delete(`/learning/comments/${commentId}`);
            if (isReply && parentId) {
                setComments(prev => prev.map(c => {
                    if (c.id === parentId) {
                        return {
                            ...c,
                            replies: (c.replies || []).filter(r => r.id !== commentId)
                        };
                    }
                    return c;
                }));
            } else {
                setComments(prev => prev.filter(c => c.id !== commentId));
            }
        } catch (err: any) {
            alert(err.response?.data?.message || 'Failed to delete comment.');
        }
    };

    // Calculate Previous & Next lesson navigation
    const allLessons = sections.flatMap(s => s.lessons || []);
    const currentIndex = allLessons.findIndex(l => String(l.id) === String(lessonId));
    const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
    const nextLesson = currentIndex >= 0 && currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;

    if (loading || !lesson) {
        return (
            <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
                <div className="flex items-center gap-3">
                    <PlayCircle className="w-8 h-8 text-sky-400 animate-spin" />
                    <span className="text-sm font-bold">Loading lesson...</span>
                </div>
            </div>
        );
    }

    // Video Embed helper
    const getEmbedUrl = (url?: string | null) => {
        if (!url) return null;
        if (url.includes('youtube.com/watch?v=')) {
            const videoId = url.split('v=')[1]?.split('&')[0];
            return `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`;
        }
        if (url.includes('youtu.be/')) {
            const videoId = url.split('youtu.be/')[1]?.split('?')[0];
            return `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`;
        }
        if (url.includes('vimeo.com/')) {
            const videoId = url.split('vimeo.com/')[1]?.split('?')[0];
            return `https://player.vimeo.com/video/${videoId}?autoplay=1`;
        }
        return url;
    };

    const embedUrl = getEmbedUrl(lesson.video_url);

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
            {/* Top Learning Header */}
            <header className="h-16 bg-slate-900 border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between shrink-0 z-20">
                <div className="flex items-center gap-3 truncate mr-4">
                    <Link
                        to={
                            canManageBuilder
                                ? (user?.role === 'admin'
                                    ? `/admin/courses/${courseId}/builder`
                                    : `/teacher/courses/${courseId}/builder`)
                                : (user?.role === 'teacher'
                                    ? '/teacher/courses'
                                    : '/student/my-courses')
                        }
                        className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors shrink-0"
                        title={canManageBuilder ? "Back to Course Builder" : "Back to Course List"}
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </Link>
                    <div className="truncate">
                        <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wider block">
                            {lesson.section?.title || 'Classroom'}
                        </span>
                        <h2 className="text-sm sm:text-base font-bold text-white truncate">
                            {lesson.title}
                        </h2>
                    </div>
                </div>

                {/* Admin / Teacher Preview Indicator */}
                {canManageBuilder && (
                    <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-amber-500/10 border border-amber-500/30 rounded-xl shrink-0 mx-2">
                        <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                        <span className="text-xs font-bold text-amber-300">
                            {user?.role === 'teacher' ? 'Student Preview Mode (Teacher)' : 'Student Preview Mode (Admin)'}
                        </span>
                        <Link
                            to={user?.role === 'teacher' ? `/teacher/courses/${courseId}/builder` : `/admin/courses/${courseId}/builder`}
                            className="ml-2 px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10px] uppercase rounded-lg transition-colors inline-flex items-center gap-1 shadow-xs"
                        >
                            <span>Back to Builder</span>
                        </Link>
                    </div>
                )}

                <div className="flex items-center gap-3 shrink-0">
                    {/* Mark as Complete Button */}
                    <button
                        onClick={handleToggleComplete}
                        disabled={togglingProgress}
                        className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                            isCompleted
                                ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600/30'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                    >
                        {isCompleted ? <Check className="w-4 h-4 text-emerald-400" /> : <Circle className="w-4 h-4" />}
                        <span className="hidden sm:inline">
                            {isCompleted ? 'Completed' : 'Mark as Complete'}
                        </span>
                    </button>

                    {/* Sidebar Toggle for Mobile & Desktop */}
                    <button
                        onClick={() => setSidebarOpen(!sidebarOpen)}
                        className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
                        title="Syllabus & Lesson List"
                    >
                        <BookOpen className="w-5 h-5" />
                    </button>
                </div>
            </header>

            {/* Main Player Area + Sidebar */}
            <div className="flex-1 flex overflow-hidden relative">
                {/* Center Content Scroll Area */}
                <div className="flex-1 overflow-y-auto">
                    {/* Video Player Box */}
                    <div className="w-full bg-black aspect-video max-h-[65vh] flex items-center justify-center relative">
                        {isVdoCipher ? (
                            <div className="w-full h-full relative bg-black flex items-center justify-center">
                                {vdoLoading ? (
                                    <div className="flex flex-col items-center gap-3 text-slate-400 p-8">
                                        <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
                                        <p className="text-xs font-semibold">Loading DRM Protected Video Player...</p>
                                    </div>
                                ) : vdoError ? (
                                    <div className="p-6 text-center max-w-md space-y-2 text-rose-400">
                                        <AlertCircle className="w-10 h-10 mx-auto text-rose-500" />
                                        <p className="text-sm font-bold">Playback Authorization Notice</p>
                                        <p className="text-xs text-slate-400">{vdoError}</p>
                                    </div>
                                ) : vdoOtpData ? (
                                    vdoOtpData.embedUrl && vdoOtpData.embedUrl.startsWith('<iframe') ? (
                                        <div 
                                            className="w-full h-full [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:border-0"
                                            dangerouslySetInnerHTML={{ __html: vdoOtpData.embedUrl }}
                                        />
                                    ) : (
                                        <iframe
                                            src={vdoOtpData.embedUrl || `https://player.vdocipher.com/v2/?otp=${vdoOtpData.otp}&playbackInfo=${vdoOtpData.playbackInfo}`}
                                            style={{ border: 0, width: '100%', height: '100%' }}
                                            allow="encrypted-media; fullscreen"
                                            allowFullScreen
                                            title={lesson.title}
                                            className="w-full h-full"
                                        />
                                    )
                                ) : (
                                    <div className="text-center p-8 text-slate-500 space-y-2">
                                        <PlayCircle className="w-12 h-12 mx-auto text-slate-600" />
                                        <p className="text-xs">No video is ready for this lesson.</p>
                                    </div>
                                )}
                            </div>
                        ) : lesson.video_url ? (
                            <PlyrVideoPlayer
                                url={lesson.video_url}
                                title={lesson.title}
                                onEnded={handleToggleComplete}
                                className="w-full h-full"
                            />
                        ) : (
                            <div className="text-center p-8 text-slate-500 space-y-2">
                                <PlayCircle className="w-12 h-12 mx-auto text-slate-600" />
                                <p className="text-xs">
                                    No video is attached to this lesson. Please read the notes below.
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Navigation Bar (Prev / Next) */}
                    <div className="bg-slate-900 border-b border-slate-800 px-6 py-3 flex items-center justify-between">
                        <div>
                            {prevLesson ? (
                                <button
                                    onClick={() => navigate(`/learning/${courseId}/lessons/${prevLesson.id}`)}
                                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                    <span className="hidden sm:inline">Previous Lesson:</span>
                                    <span className="max-w-[120px] truncate">{prevLesson.title}</span>
                                </button>
                            ) : <div />}
                        </div>

                        <div>
                            {nextLesson ? (
                                <button
                                    onClick={() => navigate(`/learning/${courseId}/lessons/${nextLesson.id}`)}
                                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors shadow-md"
                                >
                                    <span className="hidden sm:inline">Next Lesson:</span>
                                    <span className="max-w-[120px] truncate">{nextLesson.title}</span>
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            ) : (
                                <span className="text-xs text-emerald-400 font-bold flex items-center gap-1">
                                    <Sparkles className="w-4 h-4" />
                                    Last lesson of the course!
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Lesson Notes & Discussion Container */}
                    <div className="max-w-4xl mx-auto p-6 sm:p-10 space-y-12">
                        {/* Title & Notes */}
                        <div className="space-y-4">
                            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                                {lesson.title}
                            </h1>
                            {lesson.content && (
                                <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                                    {lesson.content}
                                </div>
                            )}
                        </div>

                        {/* Downloadable Materials Section */}
                        {lesson.attachments && lesson.attachments.length > 0 && (
                            <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-4">
                                <h3 className="text-base font-bold text-white flex items-center gap-2">
                                    <Paperclip className="w-4 h-4 text-sky-400" />
                                    <span>Study Materials & Resources ({lesson.attachments.length})</span>
                                </h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {lesson.attachments.map((att) => {
                                        const isLink = att.file_path?.startsWith('http') || att.file_type === 'link' || att.file_type === 'google_drive';
                                        const isDrive = att.file_type === 'google_drive' || att.file_path?.includes('drive.google.com') || att.file_path?.includes('docs.google.com');
                                        const token = localStorage.getItem('auth_token') || '';
                                        const targetUrl = isLink
                                            ? att.file_path
                                            : `/api/learning/attachments/${att.id}/download${token ? `?token=${encodeURIComponent(token)}` : ''}`;

                                        return (
                                            <a
                                                key={att.id}
                                                href={targetUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="p-3.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 flex items-center justify-between transition-colors group cursor-pointer"
                                            >
                                                <div className="truncate mr-3">
                                                    <div className="flex items-center gap-1.5">
                                                        <h4 className="text-xs font-bold text-white truncate group-hover:text-sky-400">
                                                            {att.file_name}
                                                        </h4>
                                                    </div>
                                                    <span className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-1">
                                                        {isDrive ? (
                                                            <span className="text-amber-400 font-semibold">Google Drive Link</span>
                                                        ) : isLink ? (
                                                            <span className="text-sky-400 font-semibold">Web Link</span>
                                                        ) : (
                                                            <span>{att.file_type.toUpperCase()} • {att.formatted_size || `${Math.round(att.file_size / 1024)} KB`}</span>
                                                        )}
                                                    </span>
                                                </div>
                                                {isLink ? (
                                                    <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-amber-400 shrink-0" />
                                                ) : (
                                                    <Download className="w-4 h-4 text-slate-400 group-hover:text-sky-400 shrink-0" />
                                                )}
                                            </a>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Class Rating & Review Section */}
                        <div className="bg-slate-900 p-6 sm:p-7 rounded-3xl border border-slate-800 space-y-6">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <div className="p-2 bg-amber-500/10 text-amber-400 rounded-xl border border-amber-500/20">
                                            <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                                        </div>
                                        <div>
                                            <h3 className="text-lg font-bold text-white flex items-center gap-2">
                                                <span>Class Rating & Feedback</span>
                                                {reviewStats && reviewStats.total_reviews > 0 && (
                                                    <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                                        {reviewStats.average_rating} ({reviewStats.total_reviews})
                                                    </span>
                                                )}
                                            </h3>
                                            <p className="text-xs text-slate-400">
                                                Rate this lesson and share your valuable feedback to help your instructor improve.
                                            </p>
                                            {settings?.point_settings?.is_active !== false && settings?.point_settings?.lesson_review_points_enabled !== false && !myReview && (
                                                <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/15 border border-amber-500/30 rounded-xl text-xs font-bold text-amber-300">
                                                    <Gem className="w-3.5 h-3.5 text-amber-400" />
                                                    <span>Rate this class to earn +{settings?.point_settings?.points_per_lesson_review ?? 10} Reward Points!</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {myReview && !isEditingReview && (
                                    <button
                                        type="button"
                                        onClick={() => setIsEditingReview(true)}
                                        className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-1.5 transition-colors self-start sm:self-auto cursor-pointer"
                                    >
                                        <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                                        <span>Edit My Review</span>
                                    </button>
                                )}
                            </div>

                            {/* Success Notification */}
                            {reviewSuccessMessage && (
                                <div className="p-3 bg-emerald-500/15 border border-emerald-500/40 rounded-xl text-xs font-semibold text-emerald-300 flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                    <span>{reviewSuccessMessage}</span>
                                </div>
                            )}

                            {/* If Student Already Reviewed and Not in Editing Mode */}
                            {myReview && !isEditingReview ? (
                                <div className="p-5 rounded-2xl bg-slate-800/60 border border-slate-700/60 space-y-3 text-center">
                                    <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pb-2 border-b border-slate-700/50">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-bold text-slate-400">
                                                Your Submitted Class Rating
                                            </span>
                                            {myReview.points_awarded && myReview.points_awarded > 0 ? (
                                                <span className="px-2.5 py-0.5 bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold rounded-lg flex items-center gap-1">
                                                    <Gem className="w-3 h-3 text-amber-400" />
                                                    <span>+{myReview.points_awarded} Points Earned</span>
                                                </span>
                                            ) : null}
                                        </div>
                                        {myReview.updated_at && (
                                            <span className="text-[10px] text-slate-500">
                                                Submitted on {new Date(myReview.updated_at).toLocaleDateString()}
                                            </span>
                                        )}
                                    </div>

                                    {/* Centered Stars Display */}
                                    <div className="flex flex-col items-center justify-center gap-1.5 py-1">
                                        <div className="flex items-center justify-center gap-1">
                                            {[1, 2, 3, 4, 5].map((star) => (
                                                <Star
                                                    key={star}
                                                    className={`w-6 h-6 ${
                                                        star <= myReview.rating
                                                            ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]'
                                                            : 'text-slate-600'
                                                    }`}
                                                />
                                            ))}
                                        </div>
                                        <span className="text-sm font-black text-amber-400">
                                            {myReview.rating === 5 ? '5/5 • Excellent!' : myReview.rating === 4 ? '4/5 • Very Good' : myReview.rating === 3 ? '3/5 • Good' : myReview.rating === 2 ? '2/5 • Fair' : '1/5 • Poor'}
                                        </span>
                                    </div>

                                    {myReview.review && (
                                        <p className="text-xs text-slate-300 italic bg-slate-900/40 p-3 rounded-xl border border-slate-800 text-center max-w-lg mx-auto">
                                            "{myReview.review}"
                                        </p>
                                    )}
                                </div>
                            ) : (
                                /* Rating Form */
                                <form onSubmit={handleSubmitReview} className="space-y-4">
                                    {/* Centered Stars Selection */}
                                    <div className="flex flex-col items-center justify-center text-center space-y-2 py-2">
                                        <label className="text-xs sm:text-sm font-bold text-slate-300 block text-center">
                                            {myReview ? 'Update Your Rating for this Class:' : 'How would you rate this class?'}
                                        </label>
                                        <div className="flex items-center justify-center gap-2 p-2.5 bg-slate-800/80 rounded-2xl border border-slate-700/80 shadow-inner">
                                            {[1, 2, 3, 4, 5].map((star) => {
                                                const isFilled = star <= (ratingHover || ratingValue);
                                                return (
                                                    <button
                                                        key={star}
                                                        type="button"
                                                        onClick={() => setRatingValue(star)}
                                                        onMouseEnter={() => setRatingHover(star)}
                                                        onMouseLeave={() => setRatingHover(0)}
                                                        className="p-1 sm:p-1.5 rounded-xl hover:scale-125 transition-transform cursor-pointer focus:outline-none"
                                                        title={`${star} Star`}
                                                    >
                                                        <Star
                                                            className={`w-7 h-7 sm:w-8 sm:h-8 transition-colors ${
                                                                isFilled
                                                                    ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.6)]'
                                                                    : 'text-slate-600 hover:text-slate-400'
                                                            }`}
                                                        />
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        <span className="text-xs sm:text-sm font-black text-amber-400 block tracking-wide">
                                            {(ratingHover || ratingValue) === 5 ? '5/5 • Excellent!'
                                                : (ratingHover || ratingValue) === 4 ? '4/5 • Very Good'
                                                : (ratingHover || ratingValue) === 3 ? '3/5 • Good'
                                                : (ratingHover || ratingValue) === 2 ? '2/5 • Fair'
                                                : '1/5 • Poor'}
                                        </span>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-slate-300 block">
                                            Write your feedback (Optional):
                                        </label>
                                        <textarea
                                            rows={2}
                                            value={reviewText}
                                            onChange={(e) => setReviewText(e.target.value)}
                                            placeholder="What did you like about this class? Any suggestions or difficulties you faced?"
                                            className="w-full p-3.5 bg-slate-800/60 border border-slate-700/80 rounded-2xl text-xs sm:text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                                        />
                                    </div>

                                    <div className="flex items-center gap-2 justify-end">
                                        {myReview && isEditingReview && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsEditingReview(false);
                                                    setRatingValue(myReview.rating);
                                                    setReviewText(myReview.review || '');
                                                }}
                                                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                            >
                                                Cancel
                                            </button>
                                        )}
                                        <button
                                            type="submit"
                                            disabled={submittingReview}
                                            className="px-5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold text-xs rounded-xl shadow-md shadow-amber-500/20 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                                        >
                                            {submittingReview ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : (
                                                <Star className="w-3.5 h-3.5 fill-white" />
                                            )}
                                            <span>{myReview ? 'Update Review' : 'Submit Review'}</span>
                                        </button>
                                    </div>
                                </form>
                            )}

                            {/* Recent Student Feedback for this class */}
                            {studentReviews.length > 0 && (
                                <div className="space-y-3 pt-4 border-t border-slate-800/80">
                                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                                        Class Reviews from Students ({studentReviews.length})
                                    </h4>
                                    <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                                        {studentReviews.map((rev) => (
                                            <div
                                                key={rev.id}
                                                className="p-3 rounded-xl bg-slate-800/40 border border-slate-700/40 text-xs space-y-1.5"
                                            >
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-6 h-6 rounded-lg bg-sky-600/30 text-sky-300 font-bold flex items-center justify-center text-[10px]">
                                                            {rev.user?.name ? rev.user.name.charAt(0) : 'S'}
                                                        </div>
                                                        <span className="font-semibold text-white">
                                                            {rev.user?.name || 'Student'}
                                                        </span>
                                                        <div className="flex items-center gap-0.5 ml-1">
                                                            {[1, 2, 3, 4, 5].map((s) => (
                                                                <Star
                                                                    key={s}
                                                                    className={`w-3 h-3 ${
                                                                        s <= rev.rating
                                                                            ? 'fill-amber-400 text-amber-400'
                                                                            : 'text-slate-600'
                                                                    }`}
                                                                />
                                                            ))}
                                                        </div>
                                                    </div>
                                                    <span className="text-[10px] text-slate-500">
                                                        {new Date(rev.created_at).toLocaleDateString()}
                                                    </span>
                                                </div>
                                                {rev.review && (
                                                    <p className="text-slate-300 pl-8 text-xs leading-relaxed">
                                                        {rev.review}
                                                    </p>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Threaded Discussion Section */}
                        <div className="space-y-6 pt-6 border-t border-slate-800">
                            <div className="flex items-center justify-between">
                                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                                    <MessageSquare className="w-5 h-5 text-sky-400" />
                                    <span>Q&A & Discussion Forum ({comments.length})</span>
                                </h3>
                            </div>

                            {/* Comment Form */}
                            <form onSubmit={handlePostComment} className="space-y-3">
                                <textarea
                                    rows={3}
                                    value={commentText}
                                    onChange={(e) => setCommentText(e.target.value)}
                                    placeholder="Type your question or doubt about this lesson..."
                                    className="w-full p-4 bg-slate-900 border border-slate-800 rounded-2xl text-xs sm:text-sm text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                                />

                                {/* Selected Comment Attachment Preview */}
                                {commentAttachment && (
                                    <div className="flex items-center gap-3 p-2.5 bg-slate-800/80 border border-slate-700 rounded-xl">
                                        {commentAttachmentPreview ? (
                                            <img
                                                src={commentAttachmentPreview}
                                                alt="Attachment preview"
                                                className="w-12 h-12 object-cover rounded-lg border border-slate-600"
                                            />
                                        ) : (
                                            <div className="w-10 h-10 rounded-lg bg-sky-950 border border-sky-800/60 flex items-center justify-center text-sky-400">
                                                <FileText className="w-5 h-5" />
                                            </div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-semibold text-slate-200 truncate">{commentAttachment.name}</p>
                                            <p className="text-[10px] text-slate-400">{(commentAttachment.size / 1024).toFixed(1)} KB</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleRemoveCommentFile}
                                            className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-700/60 transition-colors"
                                            title="Remove attachment"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                )}

                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <input
                                            ref={commentFileInputRef}
                                            type="file"
                                            onChange={handleCommentFileChange}
                                            accept="image/*,.pdf,.doc,.docx,.txt,.zip,.rar,.xls,.xlsx,.ppt,.pptx"
                                            className="hidden"
                                            id="comment-file-input"
                                        />
                                        <label
                                            htmlFor="comment-file-input"
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium cursor-pointer border border-slate-700 transition-colors"
                                        >
                                            <Paperclip className="w-3.5 h-3.5 text-sky-400" />
                                            <span>Attach Photo / File</span>
                                        </label>
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={submittingComment || (!commentText.trim() && !commentAttachment)}
                                        className="px-6 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5 transition-all disabled:opacity-50"
                                    >
                                        <Send className="w-3.5 h-3.5" />
                                        <span>{submittingComment ? 'Posting...' : 'Post Question'}</span>
                                    </button>
                                </div>
                            </form>

                            {/* Comments Thread */}
                            <div className="space-y-4">
                                {comments.length === 0 ? (
                                    <p className="text-xs text-slate-500 text-center py-6">
                                        No questions asked yet. Be the first to ask a question!
                                    </p>
                                ) : (
                                    comments.map((comment) => (
                                        <div
                                            key={comment.id}
                                            className="p-5 rounded-2xl bg-slate-900 border border-slate-800/80 space-y-3"
                                        >
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="w-8 h-8 rounded-xl bg-sky-600 text-white font-bold flex items-center justify-center text-xs">
                                                        {comment.user.name.charAt(0)}
                                                    </div>
                                                    <div>
                                                        <h4 className="text-xs font-bold text-white">{comment.user.name}</h4>
                                                        <span className="text-[10px] text-slate-500 capitalize">
                                                            {comment.user.role === 'student' ? 'Student' : 'Instructor'}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <span className="text-[10px] text-slate-500">
                                                        {new Date(comment.created_at).toLocaleDateString('en-US')}
                                                    </span>
                                                    {(user && (user.id === comment.user_id || user.role === 'admin')) && (
                                                        <div className="flex items-center gap-1 bg-slate-800/80 rounded-lg p-0.5 border border-slate-700/60">
                                                            <button
                                                                onClick={() => handleStartEdit(comment)}
                                                                className="p-1 rounded text-slate-400 hover:text-sky-400 hover:bg-slate-700/60 transition-colors"
                                                                title="Edit Question"
                                                            >
                                                                <Edit3 className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                onClick={() => handleDeleteComment(comment.id, false)}
                                                                className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-700/60 transition-colors"
                                                                title="Delete Question"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {editingCommentId === comment.id ? (
                                                <div className="pl-10 space-y-3 pt-2">
                                                    <textarea
                                                        rows={3}
                                                        value={editCommentText}
                                                        onChange={(e) => setEditCommentText(e.target.value)}
                                                        placeholder="Edit your question/comment..."
                                                        className="w-full p-3 bg-slate-950 border border-slate-700 rounded-xl text-xs sm:text-sm text-slate-200 focus:outline-hidden focus:ring-1 focus:ring-sky-500"
                                                    />

                                                    {/* Existing attachment if not removed and no new one selected */}
                                                    {!editCommentRemoveExistingAttachment && editCommentExistingAttachmentUrl && !editCommentAttachment && (
                                                        <div className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs">
                                                            <div className="flex items-center gap-2 truncate">
                                                                {editCommentExistingAttachmentType === 'image' ? (
                                                                    <img 
                                                                        src={editCommentExistingAttachmentUrl} 
                                                                        alt="Existing" 
                                                                        className="w-9 h-9 object-cover rounded border border-slate-700"
                                                                    />
                                                                ) : (
                                                                    <FileText className="w-5 h-5 text-sky-400 shrink-0" />
                                                                )}
                                                                <span className="text-slate-300 truncate text-xs">
                                                                    {editCommentExistingAttachmentName || 'Attached File'}
                                                                </span>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditCommentRemoveExistingAttachment(true)}
                                                                className="p-1 text-slate-400 hover:text-rose-400"
                                                                title="Remove attachment"
                                                            >
                                                                <X className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    )}

                                                    {/* New attachment preview */}
                                                    {editCommentAttachment && (
                                                        <div className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs">
                                                            <div className="flex items-center gap-2 truncate">
                                                                {editCommentAttachmentPreview ? (
                                                                    <img 
                                                                        src={editCommentAttachmentPreview} 
                                                                        alt="New preview" 
                                                                        className="w-9 h-9 object-cover rounded border border-slate-700"
                                                                    />
                                                                ) : (
                                                                    <FileText className="w-5 h-5 text-sky-400 shrink-0" />
                                                                )}
                                                                <div className="truncate">
                                                                    <span className="text-slate-300 truncate text-xs block">{editCommentAttachment.name}</span>
                                                                    <span className="text-[10px] text-slate-500">{(editCommentAttachment.size / 1024).toFixed(1)} KB</span>
                                                                </div>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={handleRemoveEditNewFile}
                                                                className="p-1 text-slate-400 hover:text-rose-400"
                                                                title="Remove new file"
                                                            >
                                                                <X className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    )}

                                                    <div className="flex items-center justify-between">
                                                        <div className="flex items-center gap-2">
                                                            <input
                                                                ref={editFileInputRef}
                                                                type="file"
                                                                onChange={handleEditFileChange}
                                                                accept="image/*,.pdf,.doc,.docx,.txt,.zip,.rar,.xls,.xlsx,.ppt,.pptx"
                                                                className="hidden"
                                                                id={`edit-file-input-${comment.id}`}
                                                            />
                                                            <label
                                                                htmlFor={`edit-file-input-${comment.id}`}
                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium cursor-pointer border border-slate-700 transition-colors"
                                                            >
                                                                <Paperclip className="w-3.5 h-3.5 text-sky-400" />
                                                                <span>{editCommentExistingAttachmentUrl && !editCommentRemoveExistingAttachment ? 'Change File' : 'Attach File'}</span>
                                                            </label>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={handleCancelEdit}
                                                                className="px-3.5 py-1.5 rounded-xl text-slate-400 hover:text-slate-200 text-xs font-medium"
                                                            >
                                                                Cancel
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={submittingEdit}
                                                                onClick={() => handleSaveEdit(comment.id, false)}
                                                                className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
                                                            >
                                                                {submittingEdit ? 'Saving...' : 'Save Changes'}
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : (
                                                <>
                                                    {comment.content && (
                                                        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed pl-10 whitespace-pre-wrap">
                                                            {comment.content}
                                                        </p>
                                                    )}

                                                    {/* Comment Attachment */}
                                                    {comment.attachment_url && (
                                                        <div className="pl-10">
                                                            {comment.attachment_type === 'image' ? (
                                                                <div 
                                                                    onClick={() => setPreviewModalImage(comment.attachment_url!)}
                                                                    className="inline-block relative group cursor-pointer overflow-hidden rounded-xl border border-slate-700/80 bg-slate-950 max-w-xs transition-all hover:border-sky-500 shadow-md"
                                                                >
                                                                    <img 
                                                                        src={comment.attachment_url} 
                                                                        alt={comment.attachment_name || 'Attached image'} 
                                                                        className="max-h-56 max-w-full object-cover group-hover:scale-105 transition-transform duration-200"
                                                                        loading="lazy"
                                                                    />
                                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1.5 text-white text-xs font-semibold transition-opacity">
                                                                        <Eye className="w-4 h-4" />
                                                                        <span>View Full Image</span>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <a
                                                                    href={comment.attachment_url}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    download={comment.attachment_name || true}
                                                                    className="inline-flex items-center gap-2.5 px-3 py-2 bg-slate-950 hover:bg-slate-800 border border-slate-700 rounded-xl text-xs text-sky-400 hover:text-sky-300 transition-colors group"
                                                                >
                                                                    <div className="w-7 h-7 rounded-lg bg-sky-950 border border-sky-800/60 flex items-center justify-center text-sky-400 group-hover:scale-105 transition-transform">
                                                                        <FileText className="w-4 h-4" />
                                                                    </div>
                                                                    <div className="text-left">
                                                                        <span className="font-semibold block max-w-xs truncate text-slate-200 group-hover:text-white">
                                                                            {comment.attachment_name || 'Attached File'}
                                                                        </span>
                                                                        <span className="text-[10px] text-slate-500 flex items-center gap-1">
                                                                            <Download className="w-3 h-3" /> Download / Open
                                                                        </span>
                                                                    </div>
                                                                </a>
                                                            )}
                                                        </div>
                                                    )}
                                                </>
                                            )}

                                            {/* Nested Replies */}
                                            {comment.replies && comment.replies.length > 0 && (
                                                <div className="pl-10 space-y-2 pt-2 border-t border-slate-800/50">
                                                    {comment.replies.map((reply) => (
                                                        <div
                                                            key={reply.id}
                                                            className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/50 text-xs space-y-1.5"
                                                        >
                                                            <div className="flex items-center justify-between">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-bold text-sky-400">{reply.user.name}</span>
                                                                    <span className="text-[9px] bg-sky-950 text-sky-300 border border-sky-800 px-1.5 py-0.2 rounded font-semibold">
                                                                        {reply.user.role === 'teacher' ? 'Instructor' : 'Reply'}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-[9px] text-slate-500">
                                                                        {new Date(reply.created_at).toLocaleDateString('en-US')}
                                                                    </span>
                                                                    {(user && (user.id === reply.user_id || user.role === 'admin')) && (
                                                                        <div className="flex items-center gap-1 bg-slate-900/80 rounded-md p-0.5 border border-slate-700/50">
                                                                            <button
                                                                                onClick={() => handleStartEdit(reply)}
                                                                                className="p-0.5 rounded text-slate-400 hover:text-sky-400 hover:bg-slate-700/60 transition-colors"
                                                                                title="Edit Reply"
                                                                            >
                                                                                <Edit3 className="w-3 h-3" />
                                                                            </button>
                                                                            <button
                                                                                onClick={() => handleDeleteComment(reply.id, true, comment.id)}
                                                                                className="p-0.5 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-700/60 transition-colors"
                                                                                title="Delete Reply"
                                                                            >
                                                                                <Trash2 className="w-3 h-3" />
                                                                            </button>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            {editingCommentId === reply.id ? (
                                                                <div className="space-y-2 pt-1 pl-1">
                                                                    <textarea
                                                                        rows={2}
                                                                        value={editCommentText}
                                                                        onChange={(e) => setEditCommentText(e.target.value)}
                                                                        placeholder="Edit your reply..."
                                                                        className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-hidden focus:ring-1 focus:ring-sky-500"
                                                                    />

                                                                    {/* Existing attachment if not removed and no new one selected */}
                                                                    {!editCommentRemoveExistingAttachment && editCommentExistingAttachmentUrl && !editCommentAttachment && (
                                                                        <div className="flex items-center justify-between p-2 bg-slate-900 border border-slate-700 rounded-lg text-xs">
                                                                            <div className="flex items-center gap-2 truncate">
                                                                                {editCommentExistingAttachmentType === 'image' ? (
                                                                                    <img 
                                                                                        src={editCommentExistingAttachmentUrl} 
                                                                                        alt="Existing" 
                                                                                        className="w-7 h-7 object-cover rounded border border-slate-700"
                                                                                    />
                                                                                ) : (
                                                                                    <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                                                                                )}
                                                                                <span className="text-slate-300 truncate text-[11px]">
                                                                                    {editCommentExistingAttachmentName || 'Attached File'}
                                                                                </span>
                                                                            </div>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => setEditCommentRemoveExistingAttachment(true)}
                                                                                className="p-1 text-slate-400 hover:text-rose-400"
                                                                                title="Remove attachment"
                                                                            >
                                                                                <X className="w-3.5 h-3.5" />
                                                                            </button>
                                                                        </div>
                                                                    )}

                                                                    {/* New attachment preview */}
                                                                    {editCommentAttachment && (
                                                                        <div className="flex items-center justify-between p-2 bg-slate-900 border border-slate-700 rounded-lg text-xs">
                                                                            <div className="flex items-center gap-2 truncate">
                                                                                {editCommentAttachmentPreview ? (
                                                                                    <img 
                                                                                        src={editCommentAttachmentPreview} 
                                                                                        alt="New preview" 
                                                                                        className="w-7 h-7 object-cover rounded border border-slate-700"
                                                                                    />
                                                                                ) : (
                                                                                    <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                                                                                )}
                                                                                <span className="text-slate-300 truncate text-[11px]">{editCommentAttachment.name}</span>
                                                                            </div>
                                                                            <button
                                                                                type="button"
                                                                                onClick={handleRemoveEditNewFile}
                                                                                className="p-1 text-slate-400 hover:text-rose-400"
                                                                                title="Remove new file"
                                                                            >
                                                                                <X className="w-3.5 h-3.5" />
                                                                            </button>
                                                                        </div>
                                                                    )}

                                                                    <div className="flex items-center justify-between pt-1">
                                                                        <div className="flex items-center gap-1.5">
                                                                            <input
                                                                                ref={editFileInputRef}
                                                                                type="file"
                                                                                onChange={handleEditFileChange}
                                                                                accept="image/*,.pdf,.doc,.docx,.txt,.zip,.rar,.xls,.xlsx,.ppt,.pptx"
                                                                                className="hidden"
                                                                                id={`edit-file-input-${reply.id}`}
                                                                            />
                                                                            <label
                                                                                htmlFor={`edit-file-input-${reply.id}`}
                                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-[11px] text-slate-300 hover:text-white cursor-pointer transition-colors"
                                                                            >
                                                                                <Paperclip className="w-3 h-3 text-sky-400" />
                                                                                <span>{editCommentExistingAttachmentUrl && !editCommentRemoveExistingAttachment ? 'Change File' : 'Attach'}</span>
                                                                            </label>
                                                                        </div>
                                                                        <div className="flex items-center gap-2">
                                                                            <button
                                                                                type="button"
                                                                                onClick={handleCancelEdit}
                                                                                className="px-2.5 py-1 text-slate-400 hover:text-slate-200 text-xs"
                                                                            >
                                                                                Cancel
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                disabled={submittingEdit}
                                                                                onClick={() => handleSaveEdit(reply.id, true, comment.id)}
                                                                                className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-lg transition-colors flex items-center gap-1 disabled:opacity-50"
                                                                            >
                                                                                {submittingEdit ? 'Saving...' : 'Save'}
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <>
                                                                    {reply.content && (
                                                                        <p className="text-slate-300 pl-1 whitespace-pre-wrap">{reply.content}</p>
                                                                    )}

                                                                    {/* Reply Attachment */}
                                                                    {reply.attachment_url && (
                                                                        <div className="pl-1 pt-1">
                                                                            {reply.attachment_type === 'image' ? (
                                                                                <div 
                                                                                    onClick={() => setPreviewModalImage(reply.attachment_url!)}
                                                                                    className="inline-block relative group cursor-pointer overflow-hidden rounded-lg border border-slate-700 bg-slate-950 max-w-xs transition-all hover:border-sky-500 shadow-xs"
                                                                                >
                                                                                    <img 
                                                                                        src={reply.attachment_url} 
                                                                                        alt={reply.attachment_name || 'Attached image'} 
                                                                                        className="max-h-40 max-w-full object-cover group-hover:scale-105 transition-transform duration-200"
                                                                                        loading="lazy"
                                                                                    />
                                                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1 text-white text-[10px] font-semibold transition-opacity">
                                                                                        <Eye className="w-3.5 h-3.5" />
                                                                                        <span>View Image</span>
                                                                                    </div>
                                                                                </div>
                                                                            ) : (
                                                                                <a
                                                                                    href={reply.attachment_url}
                                                                                    target="_blank"
                                                                                    rel="noopener noreferrer"
                                                                                    download={reply.attachment_name || true}
                                                                                    className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-xs text-sky-400 hover:text-sky-300 transition-colors group"
                                                                                >
                                                                                    <FileText className="w-3.5 h-3.5 text-sky-400" />
                                                                                    <span className="text-[11px] font-medium max-w-[200px] truncate text-slate-200 group-hover:text-white">
                                                                                        {reply.attachment_name || 'Attached File'}
                                                                                    </span>
                                                                                    <Download className="w-3 h-3 text-slate-400" />
                                                                                </a>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {/* Reply Action */}
                                            <div className="pl-10 pt-1">
                                                {activeReplyId === comment.id ? (
                                                    <div className="space-y-2 mt-2 bg-slate-800/50 p-3 rounded-xl border border-slate-700">
                                                        <div className="flex gap-2">
                                                            <input
                                                                type="text"
                                                                value={replyText[comment.id] || ''}
                                                                onChange={(e) => setReplyText(prev => ({ ...prev, [commentId(comment.id)]: e.target.value }))}
                                                                placeholder="Type your reply..."
                                                                className="flex-1 px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white focus:outline-hidden focus:ring-1 focus:ring-sky-500"
                                                            />
                                                        </div>

                                                        {/* Reply attachment preview */}
                                                        {replyAttachment[comment.id] && (
                                                            <div className="flex items-center gap-2 p-2 bg-slate-900 rounded-lg border border-slate-700">
                                                                {replyAttachmentPreview[comment.id] ? (
                                                                    <img 
                                                                        src={replyAttachmentPreview[comment.id]!} 
                                                                        alt="Preview" 
                                                                        className="w-8 h-8 object-cover rounded border border-slate-600"
                                                                    />
                                                                ) : (
                                                                    <FileText className="w-4 h-4 text-sky-400" />
                                                                )}
                                                                <span className="text-[11px] text-slate-300 truncate flex-1">
                                                                    {replyAttachment[comment.id]!.name}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleRemoveReplyFile(comment.id)}
                                                                    className="p-1 text-slate-400 hover:text-rose-400"
                                                                >
                                                                    <X className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>
                                                        )}

                                                        <div className="flex items-center justify-between pt-1">
                                                            <div className="flex items-center gap-1.5">
                                                                <input
                                                                    ref={el => { replyFileInputRefs.current[comment.id] = el; }}
                                                                    type="file"
                                                                    onChange={(e) => handleReplyFileChange(comment.id, e)}
                                                                    accept="image/*,.pdf,.doc,.docx,.txt,.zip,.rar,.xls,.xlsx,.ppt,.pptx"
                                                                    className="hidden"
                                                                    id={`reply-file-input-${comment.id}`}
                                                                />
                                                                <label
                                                                    htmlFor={`reply-file-input-${comment.id}`}
                                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-[11px] text-slate-300 hover:text-white cursor-pointer transition-colors"
                                                                >
                                                                    <Paperclip className="w-3 h-3 text-sky-400" />
                                                                    <span>Attach Photo/File</span>
                                                                </label>
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                <button
                                                                    onClick={() => {
                                                                        setActiveReplyId(null);
                                                                        handleRemoveReplyFile(comment.id);
                                                                    }}
                                                                    className="px-3 py-1.5 text-slate-400 hover:text-slate-200 text-xs"
                                                                >
                                                                    Cancel
                                                                </button>
                                                                <button
                                                                    onClick={() => handlePostReply(comment.id)}
                                                                    disabled={submittingReply[comment.id] || (!replyText[comment.id]?.trim() && !replyAttachment[comment.id])}
                                                                    className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-1 transition-all"
                                                                >
                                                                    <Send className="w-3 h-3" />
                                                                    <span>{submittingReply[comment.id] ? 'Sending...' : 'Send'}</span>
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <button
                                                        onClick={() => setActiveReplyId(comment.id)}
                                                        className="text-[11px] font-bold text-sky-400 hover:text-sky-300"
                                                    >
                                                        Reply
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Mobile Backdrop Overlay: Closes drawer when clicked outside */}
                {sidebarOpen && (
                    <div 
                        onClick={() => setSidebarOpen(false)}
                        className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden transition-opacity"
                        aria-hidden="true"
                    />
                )}

                {/* Right / Collapsible Curriculum Sidebar - Slides in OVER video on mobile */}
                <aside className={`
                    fixed inset-y-0 right-0 z-50 w-80 sm:w-96 max-w-[85vw] bg-slate-900 border-l border-slate-800 flex flex-col shadow-2xl
                    transition-transform duration-300 ease-in-out
                    lg:static lg:z-auto lg:w-80 xl:w-96 lg:shadow-none lg:flex shrink-0
                    ${sidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}
                `}>
                    <div className="h-16 px-5 border-b border-slate-800 flex items-center justify-between shrink-0">
                        <h3 className="font-bold text-sm text-white flex items-center gap-2">
                            <BookOpen className="w-4 h-4 text-sky-400" />
                            <span>Curriculum</span>
                        </h3>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-400">
                                {completedLessonIds.length} / {allLessons.length} Done
                            </span>
                            <button
                                onClick={() => setSidebarOpen(false)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors lg:hidden"
                                title="Close"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80">
                        {sections.map((section, sIndex) => (
                            <div key={section.id} className="p-3">
                                <div className="px-3 py-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                                    Section {sIndex + 1}: {section.title}
                                </div>
                                <div className="space-y-1">
                                    {section.lessons?.map((l) => {
                                        const isCurrent = String(l.id) === String(lessonId);
                                        const isDone = completedLessonIds.includes(l.id);
                                        return (
                                            <Link
                                                key={l.id}
                                                to={`/learning/${courseId}/lessons/${l.id}`}
                                                onClick={() => setSidebarOpen(false)}
                                                className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-xs transition-colors ${
                                                    isCurrent
                                                        ? 'bg-sky-600 text-white font-bold shadow-xs'
                                                        : 'text-slate-300 hover:bg-slate-800/70'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5 truncate mr-2">
                                                    {isDone ? (
                                                        <CheckCircle2 className={`w-4 h-4 shrink-0 ${isCurrent ? 'text-white' : 'text-emerald-400'}`} />
                                                    ) : (
                                                        <Circle className="w-4 h-4 text-slate-600 shrink-0" />
                                                    )}
                                                    <span className="truncate">{l.title}</span>
                                                </div>
                                                <span className={`text-[10px] shrink-0 tabular-nums ${isCurrent ? 'text-sky-100' : 'text-slate-500'}`}>
                                                    {formatLessonDuration(l.duration_seconds, l.duration_minutes)}
                                                </span>
                                            </Link>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                </aside>
            </div>

            {/* Image Attachment Lightbox Modal */}
            {previewModalImage && (
                <div 
                    className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
                    onClick={() => setPreviewModalImage(null)}
                >
                    <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center" onClick={e => e.stopPropagation()}>
                        <button
                            type="button"
                            onClick={() => setPreviewModalImage(null)}
                            className="absolute -top-10 right-0 p-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                            title="Close"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        <img 
                            src={previewModalImage} 
                            alt="Enlarged attachment" 
                            className="max-h-[80vh] max-w-full rounded-2xl shadow-2xl object-contain border border-slate-700"
                        />
                        <div className="mt-3 flex items-center gap-3">
                            <a 
                                href={previewModalImage} 
                                target="_blank" 
                                rel="noopener noreferrer" 
                                download
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition-colors shadow-md"
                            >
                                <Download className="w-4 h-4" />
                                <span>Download Original</span>
                            </a>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

function commentId(id: number): number {
    return id;
}
