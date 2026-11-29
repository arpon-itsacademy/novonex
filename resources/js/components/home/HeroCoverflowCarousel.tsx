import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Play, Users, Sparkles, BookOpen, ArrowRight } from 'lucide-react';
import { Course } from '../../types';
import { formatBDT } from '../../api/client';

interface SlideItem {
    id: number | string;
    tag: string;
    tagBg?: string;
    title: string;
    titleHighlight?: string;
    subtitle: string;
    instructors?: { name: string; avatar: string; subject: string }[];
    thumbnailUrl?: string | null;
    link: string;
    bgGradient: string;
    badgeText?: string;
}

interface HeroCoverflowCarouselProps {
    courses?: Course[];
    onDownloadAppClick?: () => void;
}

export const HeroCoverflowCarousel: React.FC<HeroCoverflowCarouselProps> = ({ courses = [] }) => {
    // Dynamic slides constructed from real courses or fallback to rich stylized slides
    const defaultSlides: SlideItem[] = [
        {
            id: 'ssc_27',
            tag: "FOR SSC'27",
            tagBg: 'bg-amber-400 text-slate-950',
            title: 'SSC মাস্টার কোর্স',
            titleHighlight: "FOR SSC'27",
            subtitle: '১ কোর্সেই SSC এর শতভাগ প্রস্তুতি',
            bgGradient: 'from-rose-950 via-red-900 to-[#120406]',
            badgeText: 'সম্পূর্ণ সিলেবাস + রিভিশন + মডেল টেস্ট',
            link: courses.find(c => c.slug?.includes('ssc') || c.title?.toLowerCase().includes('ssc')) 
                ? `/courses/${courses.find(c => c.slug?.includes('ssc') || c.title?.toLowerCase().includes('ssc'))?.slug}` 
                : '/courses',
            instructors: [
                { name: 'রাকিব আহমেদ', subject: 'পদার্থবিজ্ঞান', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&h=150&fit=crop&crop=face' },
                { name: 'সাকিব হাসান', subject: 'রসায়ন', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=face' },
                { name: 'তানভীর আহমেদ', subject: 'উচ্চতর গণিত', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&h=150&fit=crop&crop=face' },
                { name: 'আবির হোসেন', subject: 'জীববিজ্ঞান', avatar: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150&h=150&fit=crop&crop=face' },
            ]
        },
        {
            id: 'hsc_26',
            tag: "FOR HSC'26",
            tagBg: 'bg-emerald-400 text-slate-950',
            title: 'HSC পূর্ণাঙ্গ প্রস্তুতি',
            titleHighlight: "HSC 2026",
            subtitle: 'বোর্ড পরীক্ষা ও এডমিশন ফাউন্ডেশন কোর্স',
            bgGradient: 'from-emerald-950 via-teal-900 to-[#031512]',
            badgeText: 'লাইভ ক্লাস + লেকচার শিট + ডাউট সলভ',
            link: courses.find(c => c.slug?.includes('hsc') || c.title?.toLowerCase().includes('hsc')) 
                ? `/courses/${courses.find(c => c.slug?.includes('hsc') || c.title?.toLowerCase().includes('hsc'))?.slug}` 
                : '/courses',
            instructors: [
                { name: 'ড. জামিলুর রেজা', subject: 'উচ্চতর পদার্থবিজ্ঞান', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150&h=150&fit=crop&crop=face' },
                { name: 'মাহমুদুল হাসান', subject: 'জৈব রসায়ন', avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&h=150&fit=crop&crop=face' },
                { name: 'ফারহান চৌধুরী', subject: 'ক্যালকুলাস ও বীজগণিত', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&h=150&fit=crop&crop=face' }
            ]
        },
        {
            id: 'admission_varsity',
            tag: 'VARSITY + GST',
            tagBg: 'bg-sky-400 text-slate-950',
            title: 'ভার্সিটি ‘ক’ ইউনিট ক্র্যাশ কোর্স',
            titleHighlight: 'ADMISSION',
            subtitle: 'DU, RU, JU ও GST এর জন্য পূর্ণাঙ্গ অনলাইন প্রোগ্রাম',
            bgGradient: 'from-sky-950 via-indigo-900 to-[#070b19]',
            badgeText: 'প্রশ্নব্যাংক সমাধান + স্পেশাল প্র্যাকটিস এক্সাম',
            link: courses.find(c => c.slug?.includes('admission') || c.title?.toLowerCase().includes('admission')) 
                ? `/courses/${courses.find(c => c.slug?.includes('admission') || c.title?.toLowerCase().includes('admission'))?.slug}` 
                : '/courses',
            instructors: [
                { name: 'আরিফুল ইসলাম', subject: 'ম্যাথ স্পেশালিস্ট', avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150&h=150&fit=crop&crop=face' },
                { name: 'সাদিয়া তাসনিম', subject: 'মেডিকেল বায়োলজি', avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&h=150&fit=crop&crop=face' },
                { name: 'তাহমিদ আলম', subject: 'ফিজিক্স কনসেপ্ট', avatar: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=150&h=150&fit=crop&crop=face' }
            ]
        }
    ];

    // Merge real database courses into slides if present
    const slides: SlideItem[] = courses.length > 0
        ? [
            ...courses.slice(0, 4).map((c, idx) => ({
                id: c.id,
                tag: c.category?.name || 'FEATURED BATCH',
                tagBg: idx % 3 === 0 ? 'bg-amber-400 text-slate-950' : idx % 3 === 1 ? 'bg-emerald-400 text-slate-950' : 'bg-sky-400 text-slate-950',
                title: c.title,
                subtitle: c.short_description || 'সম্পূর্ণ সিলেবাস কভারেজ ও শতভাগ প্রস্তুতি',
                thumbnailUrl: c.thumbnail,
                link: `/courses/${c.slug}`,
                bgGradient: idx % 3 === 0 ? 'from-rose-950 via-red-900 to-[#120406]' : idx % 3 === 1 ? 'from-emerald-950 via-teal-900 to-[#031512]' : 'from-sky-950 via-indigo-900 to-[#070b19]',
                badgeText: c.sale_price ? `${formatBDT(c.sale_price)} • এনরোলমেন্ট চলছে` : 'এনরোলমেন্ট চলছে',
                instructors: c.instructor ? [{ name: c.instructor.name, subject: c.category?.name || 'মেন্টর', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&h=150&fit=crop&crop=face' }] : defaultSlides[idx % defaultSlides.length].instructors
            })),
            ...defaultSlides.slice(0, Math.max(0, 3 - courses.length))
        ]
        : defaultSlides;

    const [currentIndex, setCurrentIndex] = useState(0);
    const [isHovered, setIsHovered] = useState(false);
    const totalSlides = slides.length;

    // Auto rotate every 5 seconds
    useEffect(() => {
        if (isHovered || totalSlides <= 1) return;
        const timer = setInterval(() => {
            setCurrentIndex(prev => (prev + 1) % totalSlides);
        }, 5000);
        return () => clearInterval(timer);
    }, [isHovered, totalSlides]);

    const handlePrev = () => {
        setCurrentIndex(prev => (prev - 1 + totalSlides) % totalSlides);
    };

    const handleNext = () => {
        setCurrentIndex(prev => (prev + 1) % totalSlides);
    };

    const getSlidePositionClass = (index: number) => {
        const diff = (index - currentIndex + totalSlides) % totalSlides;
        if (diff === 0) {
            // Active center
            return 'z-30 opacity-100 scale-100 translate-x-0 cursor-default';
        } else if (diff === 1 || (totalSlides === 2 && diff === 1)) {
            // Right adjacent
            return 'z-20 opacity-40 scale-[0.84] translate-x-[48%] md:translate-x-[40%] hover:opacity-75 cursor-pointer filter blur-[0.4px]';
        } else if (diff === totalSlides - 1) {
            // Left adjacent
            return 'z-20 opacity-40 scale-[0.84] -translate-x-[48%] md:-translate-x-[40%] hover:opacity-75 cursor-pointer filter blur-[0.4px]';
        } else {
            // Far / hidden
            return 'z-10 opacity-0 scale-75 pointer-events-none hidden';
        }
    };

    return (
        <section className="relative pt-6 pb-14 overflow-hidden bg-[#07080c] text-white">
            {/* Ambient Background Glow */}
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-red-600/10 blur-[140px] rounded-full pointer-events-none" />

            <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10 flex flex-col items-center">
                
                {/* 1. Android App Download Pill Badge (Centered as in Screenshot) */}
                <div className="mb-8">
                    <a
                        href="https://play.google.com/store"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-3 px-6 py-2 rounded-full bg-white text-slate-950 shadow-[0_4px_25px_rgba(255,255,255,0.18)] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer group"
                    >
                        {/* Google Play Triangle Logo */}
                        <div className="w-5 h-5 flex items-center justify-center shrink-0">
                            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
                                <path d="M3.6 2.4C3.2 2.8 3 3.4 3 4.2V19.8C3 20.6 3.2 21.2 3.6 21.6L3.7 21.7L13.7 12V11.8L3.7 2.3L3.6 2.4Z" fill="#00C3FF"/>
                                <path d="M17 15.3L13.7 12V11.8L17 8.5L17.1 8.6L21 10.8C22.1 11.4 22.1 12.4 21 13L17.1 15.2L17 15.3Z" fill="#FFCF00"/>
                                <path d="M17.1 15.2L13.7 11.9L3.6 21.6C4 22 4.7 22 5.5 21.6L17.1 15.2Z" fill="#FF3B30"/>
                                <path d="M17.1 8.6L5.5 2.2C4.7 1.8 4 1.8 3.6 2.2L13.7 11.9L17.1 8.6Z" fill="#00E676"/>
                            </svg>
                        </div>
                        <div className="text-left flex flex-col">
                            <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-500 leading-none">
                                NOVONEX CLASSROOM APP
                            </span>
                            <span className="text-xs sm:text-sm font-black text-slate-900 leading-tight">
                                অ্যান্ড্রয়েড অ্যাপ ডাউনলোড
                            </span>
                        </div>
                    </a>
                </div>

                {/* 2. 3D Coverflow Multi-card Carousel Slider */}
                <div 
                    className="relative w-full max-w-5xl h-[280px] sm:h-[360px] md:h-[420px] flex items-center justify-center"
                    onMouseEnter={() => setIsHovered(true)}
                    onMouseLeave={() => setIsHovered(false)}
                >
                    {/* Navigation Arrows */}
                    <button
                        onClick={handlePrev}
                        className="absolute left-2 sm:left-4 md:left-8 z-40 w-11 h-11 rounded-full bg-black/60 hover:bg-white text-white hover:text-black border border-white/20 hover:border-white flex items-center justify-center transition-all duration-300 backdrop-blur-md shadow-2xl hover:scale-110 active:scale-95 cursor-pointer"
                        aria-label="Previous Slide"
                    >
                        <ChevronLeft className="w-6 h-6" />
                    </button>

                    <button
                        onClick={handleNext}
                        className="absolute right-2 sm:right-4 md:right-8 z-40 w-11 h-11 rounded-full bg-black/60 hover:bg-white text-white hover:text-black border border-white/20 hover:border-white flex items-center justify-center transition-all duration-300 backdrop-blur-md shadow-2xl hover:scale-110 active:scale-95 cursor-pointer"
                        aria-label="Next Slide"
                    >
                        <ChevronRight className="w-6 h-6" />
                    </button>

                    {/* Slides Container */}
                    <div className="relative w-full h-full flex items-center justify-center">
                        {slides.map((slide, idx) => {
                            const isCenter = idx === currentIndex;
                            const posClass = getSlidePositionClass(idx);

                            return (
                                <div
                                    key={slide.id}
                                    onClick={() => !isCenter && setCurrentIndex(idx)}
                                    className={`absolute transition-all duration-500 ease-out w-[88%] sm:w-[78%] md:w-[72%] max-w-3xl h-[260px] sm:h-[340px] md:h-[390px] rounded-3xl overflow-hidden border border-white/15 shadow-[0_20px_60px_rgba(0,0,0,0.8)] ${posClass}`}
                                >
                                    {/* Slide Content */}
                                    <div className={`w-full h-full bg-gradient-to-br ${slide.bgGradient} p-5 sm:p-8 flex flex-col justify-between relative overflow-hidden select-none`}>
                                        
                                        {/* Subtle background graphic */}
                                        <div className="absolute -right-10 -bottom-10 w-80 h-80 bg-white/5 rounded-full blur-3xl pointer-events-none" />

                                        {/* Top Tag & Title */}
                                        <div className="space-y-2 relative z-10 text-center flex flex-col items-center">
                                            {/* Tag Badge */}
                                            <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-[11px] sm:text-xs shadow-md">
                                                <Sparkles className="w-3.5 h-3.5 fill-current" />
                                                <span>{slide.tag}</span>
                                            </div>

                                            {/* Main Title */}
                                            <h2 className="text-2xl sm:text-4xl md:text-5xl font-black text-white tracking-tight drop-shadow-md">
                                                {slide.title}
                                            </h2>

                                            {/* Subtitle / Promise banner in dotted/bordered box like in screenshot */}
                                            <div className="inline-block mt-2 px-4 py-1.5 rounded-xl border border-dashed border-white/50 bg-black/30 backdrop-blur-xs">
                                                <p className="text-sm sm:text-lg md:text-xl font-bold text-white tracking-wide">
                                                    {slide.subtitle}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Bottom Instructors Row (Matching the 5-7 instructor faces in screenshot) */}
                                        <div className="relative z-10 pt-4 flex flex-col items-center">
                                            {slide.instructors && slide.instructors.length > 0 && (
                                                <div className="flex items-center justify-center -space-x-3 sm:-space-x-4 mb-3 overflow-hidden py-1">
                                                    {slide.instructors.map((inst, i) => (
                                                        <div 
                                                            key={i} 
                                                            className="relative group/inst transition-transform hover:scale-110 hover:z-20"
                                                            title={`${inst.name} (${inst.subject})`}
                                                        >
                                                            <img
                                                                src={inst.avatar}
                                                                alt={inst.name}
                                                                className="w-12 h-12 sm:w-16 sm:h-16 rounded-full object-cover border-2 sm:border-3 border-white/80 shadow-lg"
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {/* Call To Action Button on center card */}
                                            {isCenter && (
                                                <Link
                                                    to={slide.link}
                                                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-white hover:bg-slate-200 text-slate-950 font-black text-xs sm:text-sm shadow-xl hover:scale-105 active:scale-95 transition-all duration-200"
                                                >
                                                    <span>কোর্সটি দেখুন</span>
                                                    <ArrowRight className="w-4 h-4" />
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* 3. Carousel Pagination Dots */}
                <div className="flex items-center justify-center gap-2 mt-6">
                    {slides.map((_, dotIdx) => (
                        <button
                            key={dotIdx}
                            onClick={() => setCurrentIndex(dotIdx)}
                            className={`h-2 rounded-full transition-all duration-300 ${
                                dotIdx === currentIndex
                                    ? 'w-8 bg-white shadow-[0_0_10px_rgba(255,255,255,0.8)]'
                                    : 'w-2 bg-white/20 hover:bg-white/40'
                            }`}
                            aria-label={`Go to slide ${dotIdx + 1}`}
                        />
                    ))}
                </div>

            </div>
        </section>
    );
};
