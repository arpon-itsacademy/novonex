import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    ArrowRight,
    Check,
    Clock,
    Copy,
    Flame,
    Sparkles,
    Tag,
    TicketPercent
} from 'lucide-react';

export interface DiscountCountdownConfig {
    enabled?: boolean;
    layout?: 'bottom_banner' | 'right_card' | 'standalone';
    theme?: 'sky_amber' | 'indigo_rose' | 'emerald_teal' | 'crimson_gold';
    badge?: string;
    title?: string;
    subtitle?: string;
    discountPill?: string;
    regularPrice?: string;
    offerPrice?: string;
    couponCode?: string;
    endDate?: string; // ISO or YYYY-MM-DDTHH:mm
    ctaText?: string;
    ctaLink?: string;
    hideWhenExpired?: boolean;
    expiredText?: string;
}

interface DiscountCountdownSectionProps {
    config: DiscountCountdownConfig;
    isBuilder?: boolean;
}

interface TimeLeft {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    expired: boolean;
}

const computeTimeLeft = (endDateStr?: string): TimeLeft => {
    if (!endDateStr) {
        // Default demo 3 days ahead when not yet configured
        return { days: 2, hours: 14, minutes: 35, seconds: 48, expired: false };
    }
    const target = new Date(endDateStr).getTime();
    if (Number.isNaN(target)) {
        return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: false };
    }
    const diff = target - Date.now();
    if (diff <= 0) {
        return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
    }
    const totalSeconds = Math.floor(diff / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return { days, hours, minutes, seconds, expired: false };
};

const pad2 = (n: number) => String(Math.max(0, n)).padStart(2, '0');

const THEMES = {
    sky_amber: {
        borderGrad: 'from-sky-500 via-indigo-500 to-amber-500',
        glowLeft: 'bg-sky-500/25',
        glowRight: 'bg-amber-500/20',
        badgeBg: 'bg-sky-500/15 border-sky-400/30 text-sky-300',
        pillBg: 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950',
        digitBg: 'bg-slate-800/90 border-sky-500/25 text-white',
        digitAccent: 'text-sky-300',
        ctaBtn: 'from-sky-500 via-sky-600 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 shadow-sky-500/30',
        couponBg: 'bg-sky-500/10 border-sky-400/35 text-sky-200 hover:bg-sky-500/20',
        priceColor: 'text-amber-300',
    },
    indigo_rose: {
        borderGrad: 'from-indigo-500 via-purple-500 to-rose-500',
        glowLeft: 'bg-indigo-500/25',
        glowRight: 'bg-rose-500/25',
        badgeBg: 'bg-rose-500/15 border-rose-400/30 text-rose-300',
        pillBg: 'bg-gradient-to-r from-rose-500 to-pink-500 text-white',
        digitBg: 'bg-slate-800/90 border-purple-500/30 text-white',
        digitAccent: 'text-rose-300',
        ctaBtn: 'from-indigo-500 via-purple-600 to-rose-600 hover:from-indigo-400 hover:to-rose-500 shadow-rose-500/30',
        couponBg: 'bg-purple-500/15 border-purple-400/35 text-purple-200 hover:bg-purple-500/25',
        priceColor: 'text-rose-300',
    },
    emerald_teal: {
        borderGrad: 'from-emerald-400 via-teal-500 to-sky-500',
        glowLeft: 'bg-emerald-500/25',
        glowRight: 'bg-teal-400/20',
        badgeBg: 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300',
        pillBg: 'bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950',
        digitBg: 'bg-slate-800/90 border-emerald-500/30 text-white',
        digitAccent: 'text-emerald-300',
        ctaBtn: 'from-emerald-500 via-teal-600 to-sky-600 hover:from-emerald-400 hover:to-sky-500 shadow-emerald-500/30',
        couponBg: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/25',
        priceColor: 'text-emerald-300',
    },
    crimson_gold: {
        borderGrad: 'from-rose-600 via-orange-500 to-amber-400',
        glowLeft: 'bg-rose-600/25',
        glowRight: 'bg-amber-400/25',
        badgeBg: 'bg-amber-500/15 border-amber-400/30 text-amber-300',
        pillBg: 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950',
        digitBg: 'bg-slate-800/90 border-amber-500/30 text-white',
        digitAccent: 'text-amber-300',
        ctaBtn: 'from-rose-600 via-orange-500 to-amber-500 hover:from-rose-500 hover:to-amber-400 shadow-orange-500/30',
        couponBg: 'bg-amber-500/15 border-amber-400/35 text-amber-200 hover:bg-amber-500/25',
        priceColor: 'text-amber-300',
    },
} as const;

export const DiscountCountdownSection: React.FC<DiscountCountdownSectionProps> = ({
    config,
    isBuilder = false,
}) => {
    const [timeLeft, setTimeLeft] = useState<TimeLeft>(() => computeTimeLeft(config.endDate));
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        setTimeLeft(computeTimeLeft(config.endDate));
        if (!config.endDate) return;
        const timer = setInterval(() => {
            setTimeLeft(computeTimeLeft(config.endDate));
        }, 1000);
        return () => clearInterval(timer);
    }, [config.endDate]);

    const theme = useMemo(() => {
        const key = config.theme && config.theme in THEMES ? config.theme : 'sky_amber';
        return THEMES[key];
    }, [config.theme]);

    const hideWhenExpired = config.hideWhenExpired ?? true;
    if (timeLeft.expired && hideWhenExpired && !isBuilder) {
        return null;
    }

    const badge = config.badge || 'FLASH SALE • LIMITED TIME';
    const title = config.title || 'Special Course Discount Offer!';
    const subtitle = config.subtitle || 'Enroll before the countdown ends to unlock special discounted tuition.';
    const ctaText = config.ctaText || 'Claim Discount Now';
    const ctaLink = config.ctaLink || '/courses';
    const layout = config.layout || 'bottom_banner';

    const handleCopyCoupon = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!config.couponCode) return;
        navigator.clipboard?.writeText(config.couponCode.trim());
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const renderDigitTiles = (compact = false) => {
        const units = [
            { label: 'Days', value: pad2(timeLeft.days) },
            { label: 'Hours', value: pad2(timeLeft.hours) },
            { label: 'Mins', value: pad2(timeLeft.minutes) },
            { label: 'Secs', value: pad2(timeLeft.seconds) },
        ];

        return (
            <div className={`grid grid-cols-4 ${compact ? 'gap-2' : 'gap-2.5 sm:gap-3'}`}>
                {units.map((u) => (
                    <div
                        key={u.label}
                        className={`relative rounded-2xl border ${theme.digitBg} ${
                            compact ? 'px-2.5 py-2.5' : 'px-3 py-3 sm:px-4 sm:py-3.5'
                        } text-center shadow-lg backdrop-blur-md overflow-hidden`}
                    >
                        <div className="absolute inset-x-0 top-1/2 h-px bg-white/5 pointer-events-none" />
                        <div
                            className={`font-mono font-black tabular-nums leading-none tracking-tight ${
                                compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
                            }`}
                        >
                            {u.value}
                        </div>
                        <div
                            className={`mt-1.5 text-[10px] font-bold uppercase tracking-widest ${theme.digitAccent}`}
                        >
                            {u.label}
                        </div>
                    </div>
                ))}
            </div>
        );
    };

    const renderCta = (fullWidth = false) => {
        if (!ctaText) return null;
        const classes = `${
            fullWidth ? 'w-full' : 'w-full sm:w-auto'
        } inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r ${
            theme.ctaBtn
        } text-white font-extrabold text-sm shadow-lg transition-all hover:scale-[1.02] active:scale-[0.99] group cursor-pointer whitespace-nowrap`;

        if (isBuilder) {
            return (
                <span className={classes}>
                    <span>{ctaText}</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </span>
            );
        }

        const isExternal = /^https?:\/\//i.test(ctaLink);
        if (isExternal) {
            return (
                <a href={ctaLink} target="_blank" rel="noopener noreferrer" className={classes}>
                    <span>{ctaText}</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </a>
            );
        }

        return (
            <Link to={ctaLink} className={classes}>
                <span>{ctaText}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
        );
    };

    // --- SPOTLIGHT CARD LAYOUT (Hero Right Column) ---
    if (layout === 'right_card') {
        return (
            <div className={`relative mx-auto max-w-md lg:max-w-none bg-gradient-to-tr ${theme.borderGrad} p-[2px] rounded-3xl shadow-2xl`}>
                <div className="relative bg-slate-950 rounded-[22px] p-6 sm:p-7 text-white space-y-5 overflow-hidden">
                    <div className={`pointer-events-none absolute -top-16 -left-16 w-48 h-48 rounded-full blur-3xl ${theme.glowLeft}`} />
                    <div className={`pointer-events-none absolute -bottom-16 -right-16 w-48 h-48 rounded-full blur-3xl ${theme.glowRight}`} />

                    {/* Top Header */}
                    <div className="relative flex items-center justify-between gap-2 border-b border-white/10 pb-3.5">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold uppercase tracking-wider ${theme.badgeBg}`}>
                            <Flame className="w-3.5 h-3.5 animate-pulse" />
                            <span>{badge}</span>
                        </span>
                        {config.discountPill && (
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wide shadow-md ${theme.pillBg}`}>
                                {config.discountPill}
                            </span>
                        )}
                    </div>

                    {timeLeft.expired && isBuilder && (
                        <div className="relative px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[11px] font-bold flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Countdown expired — update End Date or it stays hidden on live site.</span>
                        </div>
                    )}

                    {/* Title & Subtitle */}
                    <div className="relative space-y-1.5">
                        <h3 className="text-xl sm:text-2xl font-black text-white leading-tight tracking-tight">
                            {title}
                        </h3>
                        {subtitle && (
                            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                                {subtitle}
                            </p>
                        )}
                    </div>

                    {/* Timer */}
                    <div className="relative space-y-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{timeLeft.expired ? (config.expiredText || 'Offer Ended') : 'Offer Ends In'}</span>
                        </div>
                        {renderDigitTiles(true)}
                    </div>

                    {/* Price & Coupon Row */}
                    {(config.offerPrice || config.regularPrice || config.couponCode) && (
                        <div className="relative flex flex-wrap items-center justify-between gap-3 pt-1">
                            {(config.offerPrice || config.regularPrice) && (
                                <div className="flex items-baseline gap-2">
                                    {config.offerPrice && (
                                        <span className={`text-2xl font-black tracking-tight ${theme.priceColor}`}>
                                            {config.offerPrice}
                                        </span>
                                    )}
                                    {config.regularPrice && (
                                        <span className="text-sm font-bold text-slate-500 line-through">
                                            {config.regularPrice}
                                        </span>
                                    )}
                                </div>
                            )}

                            {config.couponCode && (
                                <button
                                    type="button"
                                    onClick={handleCopyCoupon}
                                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-dashed text-xs font-mono font-bold transition-colors cursor-pointer ${theme.couponBg}`}
                                    title="Click to copy coupon code"
                                >
                                    <TicketPercent className="w-3.5 h-3.5 shrink-0" />
                                    <span>{config.couponCode}</span>
                                    {copied ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                        <Copy className="w-3.5 h-3.5 opacity-80" />
                                    )}
                                </button>
                            )}
                        </div>
                    )}

                    {/* CTA */}
                    <div className="relative pt-1">
                        {renderCta(true)}
                    </div>
                </div>
            </div>
        );
    }

    // --- BANNER LAYOUT (Hero Bottom Strip OR Standalone Section) ---
    const bannerInner = (
        <div className={`relative bg-gradient-to-r ${theme.borderGrad} p-[2px] rounded-3xl shadow-2xl shadow-sky-900/15`}>
            <div className="relative bg-slate-950 rounded-[22px] px-5 py-6 sm:px-8 sm:py-7 text-white overflow-hidden">
                {/* Ambient glow */}
                <div className={`pointer-events-none absolute -top-20 -left-16 w-64 h-64 rounded-full blur-3xl ${theme.glowLeft}`} />
                <div className={`pointer-events-none absolute -bottom-24 -right-12 w-72 h-72 rounded-full blur-3xl ${theme.glowRight}`} />

                {timeLeft.expired && isBuilder && (
                    <div className="relative mb-4 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-2">
                        <Clock className="w-4 h-4 shrink-0" />
                        <span>Countdown expired — hidden on live site when &ldquo;Auto-Hide When Expired&rdquo; is enabled.</span>
                    </div>
                )}

                <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    {/* Left: Offer Info */}
                    <div className="space-y-2.5 flex-1 min-w-0 text-center lg:text-left">
                        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold uppercase tracking-wider ${theme.badgeBg}`}>
                                <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                                <span>{badge}</span>
                            </span>
                            {config.discountPill && (
                                <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wide shadow-md ${theme.pillBg}`}>
                                    <Tag className="w-3 h-3" />
                                    <span>{config.discountPill}</span>
                                </span>
                            )}
                        </div>

                        <h2 className="text-xl sm:text-2xl lg:text-[26px] font-black text-white tracking-tight leading-snug">
                            {title}
                        </h2>

                        {subtitle && (
                            <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                                {subtitle}
                            </p>
                        )}

                        {(config.offerPrice || config.regularPrice || config.couponCode) && (
                            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                                {(config.offerPrice || config.regularPrice) && (
                                    <div className="flex items-baseline gap-2">
                                        {config.offerPrice && (
                                            <span className={`text-xl sm:text-2xl font-black ${theme.priceColor}`}>
                                                {config.offerPrice}
                                            </span>
                                        )}
                                        {config.regularPrice && (
                                            <span className="text-sm font-bold text-slate-500 line-through">
                                                {config.regularPrice}
                                            </span>
                                        )}
                                    </div>
                                )}

                                {config.couponCode && (
                                    <button
                                        type="button"
                                        onClick={handleCopyCoupon}
                                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-dashed text-xs font-mono font-bold transition-colors cursor-pointer ${theme.couponBg}`}
                                        title="Click to copy coupon code"
                                    >
                                        <TicketPercent className="w-3.5 h-3.5 shrink-0" />
                                        <span>Code: {config.couponCode}</span>
                                        {copied ? (
                                            <span className="inline-flex items-center gap-0.5 text-emerald-400 font-sans">
                                                <Check className="w-3.5 h-3.5" /> Copied
                                            </span>
                                        ) : (
                                            <Copy className="w-3.5 h-3.5 opacity-80" />
                                        )}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Right: Live Countdown + CTA */}
                    <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center justify-center gap-4 shrink-0">
                        <div className="w-full sm:w-auto">
                            <div className="flex items-center justify-center lg:justify-start gap-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                                <span>{timeLeft.expired ? (config.expiredText || 'Offer Ended') : 'Ends In'}</span>
                            </div>
                            {renderDigitTiles(false)}
                        </div>

                        <div className="w-full sm:w-auto pt-1 sm:pt-5 lg:pt-0 xl:pt-5">
                            {renderCta(false)}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );

    if (layout === 'standalone') {
        return (
            <section className="py-10 bg-slate-50/70 dark:bg-slate-950 transition-colors">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    {bannerInner}
                </div>
            </section>
        );
    }

    // Hero bottom banner (sits inside Hero's max-w-7xl container)
    return <div className="mt-12">{bannerInner}</div>;
};
