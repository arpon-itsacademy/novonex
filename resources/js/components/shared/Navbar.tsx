import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useSettings } from '../../context/SettingsContext';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';
import { getLocalizedText } from '../../utils/localization';
import { apiClient } from '../../api/client';
import {
    Home,
    GraduationCap,
    BookOpen,
    FileText,
    Users,
    ClipboardList,
    Search,
    Menu,
    X,
    User as UserIcon,
    LayoutDashboard,
    LogOut,
    ChevronDown,
    Sparkles,
    Gem,
    Boxes,
    PhoneCall,
    BookMarked,
    Shield,
    Bell,
    CheckCheck,
    ExternalLink,
    ChevronRight,
    ShoppingCart
} from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { usePointReward } from '../../context/PointRewardContext';
import { HeaderMenuItem } from '../../types';

const DEFAULT_NAV_ITEMS: HeaderMenuItem[] = [
    {
        id: '1',
        label: 'Home',
        label_en: 'Home',
        url: '/',
        is_external: false,
    },
    {
        id: '2',
        label: 'Courses',
        label_en: 'Courses',
        url: '/courses',
        is_external: false,
    },
    {
        id: '3',
        label: 'Exam',
        label_en: 'Exam',
        url: '/student/exams',
        is_external: false,
    },
    {
        id: '4',
        label: 'Store',
        label_en: 'Store',
        url: '/courses',
        is_external: false,
    },
    {
        id: '5',
        label: 'About',
        label_en: 'About',
        url: '/p/about',
        is_external: false,
    },
];

const getItemIcon = (item: HeaderMenuItem) => {
    const label = (item.label || item.label_en || '').toLowerCase();
    const url = (item.url || '').toLowerCase();
    if (url === '/' || label === 'home') return <Home className="w-4 h-4" />;
    if (label.includes('course') || url.includes('course')) return <GraduationCap className="w-4 h-4" />;
    if (label.includes('exam') || url.includes('exam')) return <ClipboardList className="w-4 h-4" />;
    if (label.includes('store') || label.includes('shop') || label.includes('cart')) return <ShoppingCart className="w-4 h-4" />;
    if (label.includes('about') || label.includes('team') || label.includes('contact')) return <Users className="w-4 h-4" />;
    if (label.includes('point') || label.includes('earn')) return <Gem className="w-4 h-4 text-amber-400" />;
    return <BookOpen className="w-4 h-4" />;
};

export const Navbar: React.FC = () => {
    const { user, logout, refreshUser } = useAuth();
    const { cartCount, toggleCart } = useCart();
    const { t, language } = useLanguage();
    const { triggerPointReward } = usePointReward();
    const { settings, loading } = useSettings();
    const navigate = useNavigate();
    const location = useLocation();

    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [openMobileSubmenuIds, setOpenMobileSubmenuIds] = useState<Record<string, boolean>>({});
    const [userDropdownOpen, setUserDropdownOpen] = useState(false);
    const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
    const [searchModalOpen, setSearchModalOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [logoError, setLogoError] = useState(false);
    const [notifications, setNotifications] = useState<any[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);

    const toggleMobileSubmenu = (itemId: string) => {
        setOpenMobileSubmenuIds(prev => ({
            ...prev,
            [itemId]: !prev[itemId]
        }));
    };

    const headerSettings = settings?.header_settings;
    const logoUrl = headerSettings?.logo_url ?? settings?.logo_url;
    const logoHeight = headerSettings?.logo_height || 42;

    const brandTitle = getLocalizedText(
        headerSettings?.brand_title,
        headerSettings?.brand_title_en,
        language
    ) || (settings?.site_name ? settings.site_name.split(' ')[0] : 'NOVONEX');

    const brandSubtitle = getLocalizedText(
        headerSettings?.brand_subtitle,
        headerSettings?.brand_subtitle_en,
        language
    ) || (settings?.site_name && settings.site_name.split(' ').length > 1
        ? settings.site_name.split(' ').slice(1).join(' ')
        : 'EDU');

    const announcementText = getLocalizedText(
        headerSettings?.announcement_text,
        headerSettings?.announcement_text_en,
        language
    );

    const ctaButtonText = getLocalizedText(
        headerSettings?.cta_button_text,
        headerSettings?.cta_button_text_en,
        language
    );

    const rawMenuItems: HeaderMenuItem[] = (headerSettings?.menu_items && headerSettings.menu_items.length > 0)
        ? headerSettings.menu_items
        : DEFAULT_NAV_ITEMS;

    const isPointsActive = (settings as any)?.point_settings?.is_active !== false;

    const menuItems = React.useMemo(() => {
        if (!isPointsActive) {
            return rawMenuItems.filter(item => item.url !== '/earn-points');
        }

        const hasEarn = rawMenuItems.some(item => item.url === '/earn-points');
        if (!hasEarn) {
            const earnItem: HeaderMenuItem = {
                id: 'earn-points',
                label: 'Earn Points',
                label_en: 'Earn Points',
                url: '/earn-points',
                is_external: false,
                highlight: true,
            };
            const courseIdx = rawMenuItems.findIndex(item => item.url === '/courses' || item.label?.toLowerCase().includes('course'));
            if (courseIdx >= 0) {
                const copy = [...rawMenuItems];
                copy.splice(courseIdx + 1, 0, earnItem);
                return copy;
            }
            return [...rawMenuItems, earnItem];
        }
        return rawMenuItems;
    }, [rawMenuItems, isPointsActive]);

    useEffect(() => {
        setLogoError(false);
    }, [logoUrl]);

    // Close dropdowns on route change
    useEffect(() => {
        setMobileMenuOpen(false);
        setOpenDropdownId(null);
        setUserDropdownOpen(false);
        setSearchModalOpen(false);
        setNotifDropdownOpen(false);
        setOpenMobileSubmenuIds({});
    }, [location.pathname]);

    useEffect(() => {
        if (!user) return;
        const fetchNotifs = async () => {
            try {
                const { data } = await apiClient.get('/notifications');
                const list = data.data || [];
                setNotifications(list);
                const unreadRes = await apiClient.get('/notifications/unread-count');
                setUnreadCount(unreadRes.data.unread_count || 0);

                // Detect unread reward points notification
                const unreadPointNotif = list.find((n: any) =>
                    !n.read_at &&
                    (n.data?.type === 'reward_points_approved' || n.data?.type === 'course_purchase_points')
                );
                if (unreadPointNotif) {
                    const key = `celebrated_notif_${unreadPointNotif.id}`;
                    if (!localStorage.getItem(key)) {
                        localStorage.setItem(key, 'true');
                        triggerPointReward({
                            amount: unreadPointNotif.data?.points || 50,
                            title: unreadPointNotif.data?.title || 'Reward Points Received!',
                        });
                        refreshUser();
                    }
                }
            } catch { }
        };
        fetchNotifs();
        const interval = setInterval(fetchNotifs, 30000);
        return () => clearInterval(interval);
    }, [user, triggerPointReward, refreshUser]);

    const markAllRead = async () => {
        try {
            await apiClient.post('/notifications/read-all');
            setUnreadCount(0);
            setNotifications(prev => prev.map(n => ({ ...n, read_at: new Date().toISOString() })));
        } catch { }
    };

    const handleNotificationClick = async (n: any) => {
        try {
            if (!n.read_at) {
                await apiClient.post(`/notifications/${n.id}/read`);
                setNotifications(prev => prev.map(item => item.id === n.id ? { ...item, read_at: new Date().toISOString() } : item));
                setUnreadCount(prev => Math.max(0, prev - 1));
            }
        } catch { }
        setNotifDropdownOpen(false);
        const targetLink = n.data?.link || n.link;
        if (targetLink) {
            navigate(targetLink);
        }
    };

    const getDashboardPath = () => {
        if (!user) return '/login';
        if (user.role === 'admin' || Boolean(user.custom_role_id || user.custom_role)) return '/admin';
        if (user.role === 'teacher') return '/teacher';
        return '/student';
    };

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const q = searchQuery.trim();
        navigate(q ? `/courses?search=${encodeURIComponent(q)}` : '/courses');
        setSearchModalOpen(false);
        setSearchQuery('');
    };

    const isHome = location.pathname === '/';

    // 10MS Style Header Banner Dismissal State
    const bannerKey = `${headerSettings?.banner_image_url || ''}_${headerSettings?.banner_title || ''}_${headerSettings?.banner_bg_color || ''}`;
    const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
        try {
            return sessionStorage.getItem(`novonex_header_banner_dismissed_${bannerKey}`) === 'true';
        } catch {
            return false;
        }
    });

    useEffect(() => {
        try {
            const isDismissed = sessionStorage.getItem(`novonex_header_banner_dismissed_${bannerKey}`) === 'true';
            setBannerDismissed(isDismissed);
        } catch {
            setBannerDismissed(false);
        }
    }, [bannerKey]);

    const handleDismissBanner = () => {
        setBannerDismissed(true);
        try {
            sessionStorage.setItem(`novonex_header_banner_dismissed_${bannerKey}`, 'true');
        } catch { }
    };

    const shouldShowBanner = Boolean(
        headerSettings?.banner_enabled &&
        !bannerDismissed &&
        (headerSettings?.banner_show_on === 'home' ? isHome : true)
    );

    return (
        <div className={`${headerSettings?.sticky !== false ? 'sticky top-0' : 'relative'} z-50`}>
            {/* Announcement Top Banner */}
            {headerSettings?.announcement_enabled && announcementText && (
                <div
                    style={{ backgroundColor: headerSettings.announcement_bg || '#0284c7' }}
                    className="w-full text-white text-xs font-semibold py-1.5 px-4 text-center shadow-xs transition-colors"
                >
                    <div className="max-w-7xl mx-auto flex items-center justify-center gap-2">
                        <span>{announcementText}</span>
                        {headerSettings.announcement_link && (
                            headerSettings.announcement_link.startsWith('http') ? (
                                <a
                                    href={headerSettings.announcement_link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline font-bold text-[11px] opacity-90 hover:opacity-100 inline-flex items-center gap-0.5 ml-1"
                                >
                                    <span>View Details</span>
                                    <ChevronRight className="w-3 h-3" />
                                </a>
                            ) : (
                                <Link
                                    to={headerSettings.announcement_link}
                                    className="underline font-bold text-[11px] opacity-90 hover:opacity-100 inline-flex items-center gap-0.5 ml-1"
                                >
                                    <span>View Details</span>
                                    <ChevronRight className="w-3 h-3" />
                                </Link>
                            )
                        )}
                    </div>
                </div>
            )}

            <header className="w-full pt-3 sm:pt-4 pb-2 px-3 sm:px-6">
                <div className="max-w-6xl mx-auto rounded-full bg-white/90 dark:bg-[#0d0e12]/85 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 shadow-[0_10px_35px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_35px_rgba(0,0,0,0.6)] px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-4 transition-colors">
                    {/* Brand Logo (Left) */}
                    <div className="flex items-center shrink-0">
                        <Link to="/" className="flex items-center gap-2.5 group">
                            {logoUrl && !logoError ? (
                                <img
                                    src={logoUrl}
                                    alt={settings?.site_name || 'NovoNex'}
                                    onError={() => setLogoError(true)}
                                    style={{ height: `${logoHeight || 36}px` }}
                                    className="w-auto max-w-[130px] sm:max-w-[170px] object-contain group-hover:opacity-95 transition-opacity"
                                />
                            ) : loading ? (
                                <div style={{ height: `${logoHeight || 36}px`, width: '100px' }} className="shrink-0" />
                            ) : (
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-600 to-rose-700 text-white flex items-center justify-center font-black shadow-md group-hover:scale-105 transition-transform text-sm tracking-tighter">
                                        R
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-sm sm:text-base font-black tracking-tight text-slate-900 dark:text-white uppercase font-sans">
                                            {brandTitle || 'RAKIB\'S'}
                                        </span>
                                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded-sm bg-sky-500/10 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400 border border-sky-500/30 uppercase tracking-wider">
                                            {brandSubtitle || 'ACS'}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </Link>
                    </div>

                    {/* Center Desktop Navigation Links with Icons */}
                    <nav className="hidden lg:flex items-center gap-4 xl:gap-7">
                        {menuItems.map((item) => {
                            const hasChildren = Boolean(item.children && item.children.length > 0);
                            const isCurrentActive = item.url === '/' ? location.pathname === '/' : location.pathname.startsWith(item.url);
                            const isOpen = openDropdownId === item.id;
                            const itemLabel = getLocalizedText(item.label, item.label_en, language) || item.label;
                            const icon = getItemIcon(item);

                            if (hasChildren) {
                                return (
                                    <div
                                        key={item.id}
                                        className="relative"
                                        onMouseEnter={() => setOpenDropdownId(item.id)}
                                        onMouseLeave={() => setOpenDropdownId(null)}
                                    >
                                        <Link
                                            to={item.url}
                                            className={`relative flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors py-1.5 px-1 ${
                                                isOpen || isCurrentActive
                                                    ? 'text-slate-950 dark:text-white font-bold'
                                                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                                            }`}
                                        >
                                            {icon}
                                            <span>{itemLabel}</span>
                                            <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-slate-900 dark:text-white' : ''}`} />
                                            {isCurrentActive && (
                                                <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-7 h-[2px] bg-slate-950 dark:bg-white rounded-full shadow-[0_0_8px_rgba(0,0,0,0.2)] dark:shadow-[0_0_8px_rgba(255,255,255,0.8)]" />
                                            )}
                                        </Link>

                                        {/* Dropdown Menu */}
                                        {isOpen && (
                                            <div className="absolute left-0 mt-2 min-w-[220px] w-max max-w-xs bg-white/95 dark:bg-[#0d0e14]/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200 dark:border-white/10 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150 text-slate-900 dark:text-white">
                                                {item.children!.map((sub) => {
                                                    const subLabel = getLocalizedText(sub.label, sub.label_en, language) || sub.label;
                                                    return sub.is_external || sub.url.startsWith('http') ? (
                                                        <a
                                                            key={sub.id}
                                                            href={sub.url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="flex items-center justify-between gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-950 dark:hover:text-white transition-colors"
                                                        >
                                                            <span>{subLabel}</span>
                                                            <ExternalLink className="w-3 h-3 text-slate-400" />
                                                        </a>
                                                    ) : (
                                                        <Link
                                                            key={sub.id}
                                                            to={sub.url}
                                                            className="block px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-950 dark:hover:text-white transition-colors"
                                                        >
                                                            {subLabel}
                                                        </Link>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            }

                            if (item.is_external || item.url.startsWith('http')) {
                                return (
                                    <a
                                        key={item.id}
                                        href={item.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="relative flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors py-1.5 px-1"
                                    >
                                        {icon}
                                        <span>{itemLabel}</span>
                                        <ExternalLink className="w-3 h-3 text-slate-400" />
                                    </a>
                                );
                            }

                            return (
                                <Link
                                    key={item.id}
                                    to={item.url}
                                    className={`relative flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors py-1.5 px-1 ${
                                        isCurrentActive
                                            ? 'text-slate-950 dark:text-white font-bold'
                                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                                    }`}
                                >
                                    {icon}
                                    <span>{itemLabel}</span>
                                    {isCurrentActive && (
                                        <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-7 h-[2px] bg-slate-950 dark:bg-white rounded-full shadow-[0_0_8px_rgba(0,0,0,0.2)] dark:shadow-[0_0_8px_rgba(255,255,255,0.8)]" />
                                    )}
                                </Link>
                            );
                        })}
                    </nav>

                    {/* Right Side Actions Group */}
                    <div className="flex items-center gap-2 sm:gap-3">
                        {/* Search Icon */}
                        <button
                            type="button"
                            onClick={() => setSearchModalOpen(true)}
                            className="w-9 h-9 rounded-full border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center transition-all cursor-pointer"
                            title="Search Courses"
                        >
                            <Search className="w-4 h-4" />
                        </button>

                        {/* Cart Icon */}
                        <button
                            type="button"
                            onClick={toggleCart}
                            className="relative w-9 h-9 rounded-full border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center transition-all cursor-pointer"
                            title="Shopping Cart"
                            aria-label="Shopping Cart"
                        >
                            <ShoppingCart className="w-4 h-4" />
                            {cartCount > 0 && (
                                <span className="absolute -top-1 -right-1 bg-rose-600 text-white text-[10px] font-black min-w-[17px] h-[17px] px-1 rounded-full flex items-center justify-center shadow-md animate-in zoom-in duration-150">
                                    {cartCount > 9 ? '9+' : cartCount}
                                </span>
                            )}
                        </button>

                        {/* Theme Switcher Button */}
                        {headerSettings?.show_theme_toggle !== false && (
                            <div className="hidden sm:block">
                                <ThemeSwitcher variant="compact" />
                            </div>
                        )}

                        {/* User Authenticated Profile or White Pill "Login" Button */}
                        {user ? (
                            <div className="flex items-center gap-2">
                                {isPointsActive && (
                                    <Link
                                        to="/earn-points"
                                        id="navbar-points-badge"
                                        className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 font-extrabold text-xs transition-all shadow-xs group"
                                        title="My Reward Points"
                                    >
                                        <Gem className="w-3.5 h-3.5 text-amber-500 group-hover:scale-110 transition-transform" />
                                        <span>{user.points ?? 0}</span>
                                    </Link>
                                )}

                                {/* Notification Bell */}
                                <div className="relative">
                                    <button
                                        type="button"
                                        onClick={() => setNotifDropdownOpen(!notifDropdownOpen)}
                                        className="w-9 h-9 rounded-full border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white flex items-center justify-center transition-all cursor-pointer relative"
                                        title="Notifications"
                                    >
                                        <Bell className="w-4 h-4" />
                                        {unreadCount > 0 && (
                                            <span className="absolute top-1 right-1 w-2 h-2 bg-rose-600 rounded-full ring-2 ring-white dark:ring-[#0d0e12] animate-pulse" />
                                        )}
                                    </button>

                                    {notifDropdownOpen && (
                                        <div
                                            className="absolute right-0 mt-2 w-72 sm:w-80 bg-white/95 dark:bg-[#0d0e14]/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200 dark:border-white/10 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150 text-slate-900 dark:text-white"
                                            onMouseLeave={() => setNotifDropdownOpen(false)}
                                        >
                                            <div className="px-4 py-2 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                                                <span className="text-xs font-bold text-slate-900 dark:text-white">Notifications</span>
                                                {unreadCount > 0 && (
                                                    <button
                                                        onClick={markAllRead}
                                                        className="text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <CheckCheck className="w-3 h-3" />
                                                        <span>Mark all as read</span>
                                                    </button>
                                                )}
                                            </div>
                                            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
                                                {notifications.length === 0 ? (
                                                    <div className="p-4 text-center text-xs text-slate-400">
                                                        No new notifications
                                                    </div>
                                                ) : (
                                                    notifications.slice(0, 8).map((n) => (
                                                        <div
                                                            key={n.id}
                                                            onClick={() => handleNotificationClick(n)}
                                                            className={`p-3 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer ${
                                                                !n.read_at ? 'bg-sky-50 dark:bg-sky-500/10' : ''
                                                            }`}
                                                        >
                                                            <div className="flex items-center justify-between gap-1">
                                                                <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                                                                    {n.data?.title || n.title || 'Notice'}
                                                                </p>
                                                                {!n.read_at && (
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
                                                                )}
                                                            </div>
                                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                                                                {n.data?.message || n.message}
                                                            </p>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* User Dashboard Pill */}
                                <Link
                                    to={getDashboardPath()}
                                    className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 border border-slate-200 dark:border-white/15 text-slate-900 dark:text-white transition-all group"
                                >
                                    <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-sky-500 to-indigo-600 text-white font-bold text-xs flex items-center justify-center">
                                        {user.name.charAt(0).toUpperCase()}
                                    </div>
                                    <span className="font-bold text-xs hidden sm:inline max-w-[90px] truncate">
                                        {user.name.split(' ')[0]}
                                    </span>
                                </Link>

                                <button
                                    type="button"
                                    onClick={logout}
                                    className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-full transition-colors cursor-pointer"
                                    title="Logout"
                                >
                                    <LogOut className="w-4 h-4" />
                                </button>
                            </div>
                        ) : (
                            /* Login Pill Button (Adapts to Light & Dark) */
                            <Link
                                to="/login"
                                className="px-5 sm:px-6 py-2 rounded-full bg-slate-950 hover:bg-slate-800 text-white dark:bg-white dark:hover:bg-slate-100 dark:text-slate-950 font-black text-xs sm:text-sm shadow-md transition-all cursor-pointer whitespace-nowrap"
                            >
                                Login
                            </Link>
                        )}

                        {/* Mobile Hamburger Button */}
                        <button
                            type="button"
                            onClick={() => {
                                setMobileMenuOpen(!mobileMenuOpen);
                                if (mobileMenuOpen) {
                                    setOpenMobileSubmenuIds({});
                                }
                            }}
                            className="lg:hidden p-2 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white rounded-full hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                        >
                            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                        </button>
                    </div>
                </div>

                {/* Mobile Drawer */}
                {mobileMenuOpen && (
                    <div className="lg:hidden max-w-6xl mx-auto mt-2 rounded-3xl bg-white/95 dark:bg-[#0d0e14]/95 backdrop-blur-2xl border border-slate-200 dark:border-white/10 shadow-2xl p-5 space-y-3 animate-in slide-in-from-top-2 duration-200 text-slate-900 dark:text-white">
                        {/* Mobile Drawer Search Bar */}
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                const q = searchQuery.trim();
                                navigate(q ? `/courses?search=${encodeURIComponent(q)}` : '/courses');
                                setMobileMenuOpen(false);
                                setSearchQuery('');
                            }}
                            className="relative mb-2"
                        >
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search courses..."
                                className="w-full pl-10 pr-20 py-2.5 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-sky-500 outline-hidden"
                            />
                            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <button
                                type="submit"
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1 bg-slate-950 text-white dark:bg-white dark:text-slate-950 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                            >
                                Search
                            </button>
                        </form>

                        {/* Mobile Theme Toggle Row */}
                        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-semibold">
                            <span>Switch Theme</span>
                            <ThemeSwitcher variant="compact" />
                        </div>

                        {menuItems.map((item) => {
                            const itemLabel = getLocalizedText(item.label, item.label_en, language) || item.label;
                            const hasChildren = Boolean(item.children && item.children.length > 0);
                            const isSubmenuOpen = Boolean(openMobileSubmenuIds[item.id]);
                            const icon = getItemIcon(item);

                            return (
                                <div key={item.id} className="space-y-1">
                                    {hasChildren ? (
                                        <button
                                            type="button"
                                            onClick={() => toggleMobileSubmenu(item.id)}
                                            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer text-left"
                                        >
                                            <span className="flex items-center gap-2.5">
                                                {icon}
                                                <span>{itemLabel}</span>
                                            </span>
                                            <ChevronDown
                                                className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                                                    isSubmenuOpen ? 'rotate-180 text-slate-900 dark:text-white' : ''
                                                }`}
                                            />
                                        </button>
                                    ) : item.is_external || item.url.startsWith('http') ? (
                                        <a
                                            href={item.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={() => setMobileMenuOpen(false)}
                                            className="flex items-center justify-between px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-950 dark:hover:text-white"
                                        >
                                            <span className="flex items-center gap-2.5">
                                                {icon}
                                                <span>{itemLabel}</span>
                                            </span>
                                            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                                        </a>
                                    ) : (
                                        <Link
                                            to={item.url}
                                            onClick={() => setMobileMenuOpen(false)}
                                            className="flex items-center justify-between px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-950 dark:hover:text-white"
                                        >
                                            <span className="flex items-center gap-2.5">
                                                {icon}
                                                <span>{itemLabel}</span>
                                            </span>
                                        </Link>
                                    )}

                                    {/* Sub-items */}
                                    {hasChildren && isSubmenuOpen && (
                                        <div className="pl-6 space-y-1 border-l border-slate-200 dark:border-white/10 ml-4 my-1 animate-in slide-in-from-top-1 fade-in duration-200">
                                            {item.children!.map((sub) => {
                                                const subLabel = getLocalizedText(sub.label, sub.label_en, language) || sub.label;
                                                return sub.is_external || sub.url.startsWith('http') ? (
                                                    <a
                                                        key={sub.id}
                                                        href={sub.url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        onClick={() => setMobileMenuOpen(false)}
                                                        className="flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                                                    >
                                                        <span>• {subLabel}</span>
                                                        <ExternalLink className="w-3 h-3 text-slate-400" />
                                                    </a>
                                                ) : (
                                                    <Link
                                                        key={sub.id}
                                                        to={sub.url}
                                                        onClick={() => setMobileMenuOpen(false)}
                                                        className="block px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                                                    >
                                                        • {subLabel}
                                                    </Link>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        {/* Mobile Cart Button */}
                        <button
                            type="button"
                            onClick={() => {
                                setMobileMenuOpen(false);
                                toggleCart();
                            }}
                            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
                        >
                            <span className="flex items-center gap-2.5">
                                <ShoppingCart className="w-4 h-4 text-rose-500" />
                                <span>Cart</span>
                            </span>
                            {cartCount > 0 && (
                                <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-rose-600 text-white">
                                    {cartCount}
                                </span>
                            )}
                        </button>

                        <div className="pt-3 border-t border-slate-200 dark:border-white/10">
                            {user ? (
                                <div className="flex items-center gap-2 w-full">
                                    <Link
                                        to={getDashboardPath()}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="flex-1 py-2.5 text-center font-bold text-white bg-sky-600 hover:bg-sky-500 rounded-2xl text-xs flex items-center justify-center gap-1.5 transition-colors"
                                    >
                                        <Shield className="w-4 h-4" />
                                        <span>{user.role === 'admin' ? 'Admin Panel' : `Dashboard (${user.name.split(' ')[0]})`}</span>
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setMobileMenuOpen(false);
                                            logout();
                                        }}
                                        className="p-2.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-2xl transition-colors cursor-pointer"
                                        title="Logout"
                                    >
                                        <LogOut className="w-4 h-4" />
                                    </button>
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 gap-2 w-full">
                                    <Link
                                        to="/login"
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="py-2.5 text-center font-bold text-white bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 dark:text-slate-950 rounded-full text-xs shadow-md transition-all"
                                    >
                                        Login
                                    </Link>
                                    <Link
                                        to="/register"
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="py-2.5 text-center font-bold text-slate-800 dark:text-white bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 border border-slate-200 dark:border-white/15 rounded-full text-xs transition-all"
                                    >
                                        Register
                                    </Link>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </header>

            {/* Quick Search Modal */}
            {searchModalOpen && (
                <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/60 backdrop-blur-xs">
                    <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative animate-in fade-in zoom-in-95 duration-150">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-white text-sm">
                                <Search className="w-4 h-4 text-sky-600" />
                                <span>Search Courses or Topics</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSearchModalOpen(false)}
                                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSearchSubmit} className="mt-4 space-y-3">
                            <div className="relative">
                                <button
                                    type="submit"
                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-sky-600 cursor-pointer"
                                    title="Search"
                                >
                                    <Search className="w-4 h-4" />
                                </button>
                                <input
                                    type="text"
                                    autoFocus
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Type course name (e.g. Fundamental Calculus, Physics...)"
                                    className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm focus:ring-2 focus:ring-sky-500 dark:text-white"
                                />
                            </div>

                            <button
                                type="submit"
                                className="w-full py-3 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-2xl text-xs sm:text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                            >
                                <Search className="w-4 h-4" />
                                <span>Search</span>
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* 10 MINUTE SCHOOL STYLE SUB-HEADER BANNER */}
            {shouldShowBanner && (
                <div
                    style={{
                        backgroundColor: headerSettings?.banner_bg_color || '#8a0000',
                        color: headerSettings?.banner_text_color || '#ffffff',
                    }}
                    className="w-full relative shadow-xs overflow-hidden border-b border-black/10 z-40 transition-all duration-300"
                >
                    {/* Mode 1: Image Banner */}
                    {headerSettings?.banner_mode !== 'text' && headerSettings?.banner_image_url ? (
                        headerSettings.banner_link ? (
                            headerSettings.banner_link.startsWith('http') ? (
                                <a
                                    href={headerSettings.banner_link}
                                    target={headerSettings.banner_link_open_new_tab ? '_blank' : '_self'}
                                    rel={headerSettings.banner_link_open_new_tab ? 'noopener noreferrer' : undefined}
                                    className="block relative w-full h-[55px] sm:h-[70px] md:h-[80px] lg:h-[85px] group overflow-hidden"
                                >
                                    <img
                                        src={headerSettings.banner_image_url}
                                        alt={headerSettings.banner_title || 'Promotional Banner'}
                                        className="w-full h-full object-cover sm:object-contain object-center mx-auto transition-transform duration-300 group-hover:scale-[1.008]"
                                    />
                                </a>
                            ) : (
                                <Link
                                    to={headerSettings.banner_link}
                                    className="block relative w-full h-[55px] sm:h-[70px] md:h-[80px] lg:h-[85px] group overflow-hidden"
                                >
                                    <img
                                        src={headerSettings.banner_image_url}
                                        alt={headerSettings.banner_title || 'Promotional Banner'}
                                        className="w-full h-full object-cover sm:object-contain object-center mx-auto transition-transform duration-300 group-hover:scale-[1.008]"
                                    />
                                </Link>
                            )
                        ) : (
                            <div className="relative w-full h-[55px] sm:h-[70px] md:h-[80px] lg:h-[85px] overflow-hidden">
                                <img
                                    src={headerSettings.banner_image_url}
                                    alt={headerSettings.banner_title || 'Promotional Banner'}
                                    className="w-full h-full object-cover sm:object-contain object-center mx-auto"
                                />
                            </div>
                        )
                    ) : (
                        /* Mode 2: Custom Text & Background Color Banner */
                        <div className="py-2.5 sm:py-3 px-4 sm:px-6 lg:px-8">
                            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs sm:text-sm">
                                <div className="flex items-center gap-2.5 min-w-0 pr-6 sm:pr-0">
                                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
                                    <span className="font-extrabold truncate text-white">
                                        {headerSettings?.banner_title || 'First class is completely free in the new batch!'}
                                    </span>
                                    {headerSettings?.banner_subtitle && (
                                        <span className="hidden md:inline text-xs text-white/90 truncate font-medium">
                                            • {headerSettings.banner_subtitle}
                                        </span>
                                    )}
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    {headerSettings?.banner_btn_text && (
                                        headerSettings.banner_btn_link?.startsWith('http') ? (
                                            <a
                                                href={headerSettings.banner_btn_link}
                                                target={headerSettings.banner_link_open_new_tab ? '_blank' : '_self'}
                                                rel="noopener noreferrer"
                                                style={{
                                                    backgroundColor: headerSettings.banner_btn_bg || '#16a34a',
                                                    color: headerSettings.banner_btn_text_color || '#ffffff',
                                                }}
                                                className="px-3 py-1 sm:px-4 sm:py-1.5 rounded-lg text-xs font-black shadow-xs hover:brightness-110 transition-all flex items-center gap-1"
                                            >
                                                <span>{headerSettings.banner_btn_text}</span>
                                                <ChevronRight className="w-3.5 h-3.5" />
                                            </a>
                                        ) : (
                                            <Link
                                                to={headerSettings.banner_btn_link || headerSettings.banner_link || '/courses'}
                                                style={{
                                                    backgroundColor: headerSettings.banner_btn_bg || '#16a34a',
                                                    color: headerSettings.banner_btn_text_color || '#ffffff',
                                                }}
                                                className="px-3 py-1 sm:px-4 sm:py-1.5 rounded-lg text-xs font-black shadow-xs hover:brightness-110 transition-all flex items-center gap-1"
                                            >
                                                <span>{headerSettings.banner_btn_text}</span>
                                                <ChevronRight className="w-3.5 h-3.5" />
                                            </Link>
                                        )
                                    )}

                                    {headerSettings?.banner_secondary_text && (
                                        headerSettings.banner_secondary_link ? (
                                            <a
                                                href={headerSettings.banner_secondary_link}
                                                className="hidden lg:flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-bold transition-colors shadow-xs"
                                            >
                                                <PhoneCall className="w-3.5 h-3.5" />
                                                <span>{headerSettings.banner_secondary_text}</span>
                                            </a>
                                        ) : (
                                            <span className="hidden lg:flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 text-white text-xs font-bold shadow-xs">
                                                <PhoneCall className="w-3.5 h-3.5" />
                                                <span>{headerSettings.banner_secondary_text}</span>
                                            </span>
                                        )
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Dismiss / Close 'X' Button */}
                    {headerSettings?.banner_closeable !== false && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleDismissBanner();
                            }}
                            className="absolute top-1/2 -translate-y-1/2 right-2 sm:right-4 w-6 h-6 rounded-full bg-black/40 hover:bg-black/75 text-white flex items-center justify-center transition-all cursor-pointer z-30 backdrop-blur-xs"
                            title="Close Banner"
                            aria-label="Close banner"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};
