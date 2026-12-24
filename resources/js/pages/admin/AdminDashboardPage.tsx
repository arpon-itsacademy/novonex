import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient, formatBDT } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import {
    Users,
    BookOpen,
    ShoppingCart,
    TrendingUp,
    Plus,
    ArrowUpRight,
    Clock,
    CheckCircle2,
    Calendar,
    GraduationCap
} from 'lucide-react';
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid
} from 'recharts';

const DEFAULT_DATA = {
    summary: {
        total_revenue: 0,
        today_revenue: 0,
        yesterday_revenue: 0,
        this_month_revenue: 0,
        last_month_revenue: 0,
        period_revenue: 0,
        period_paid_orders: 0,
        total_paid_orders: 0,
        total_pending_orders: 0,
        total_students: 0,
        total_teachers: 0,
        total_courses: 0,
        published_courses: 0,
        draft_courses: 0,
    },
    daily_trends: [],
    monthly_trends: [],
    recent_orders: [],
    recent_students: [],
};

export const AdminDashboardPage: React.FC = () => {
    const { user } = useAuth();
    const isAdmin = user?.role === 'admin';
    const [data, setData] = useState<any>(DEFAULT_DATA);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user) return;
        fetchDashboardStats();
    }, [user?.id, isAdmin]);

    const fetchDashboardStats = async () => {
        try {
            setLoading(true);
            const url = isAdmin
                ? '/admin/analytics?period=30days'
                : '/admin/analytics?dashboard_only=1';
            const res = await apiClient.get(url);
            if (res.data && res.data.summary) {
                setData({
                    ...DEFAULT_DATA,
                    ...res.data,
                    summary: { ...DEFAULT_DATA.summary, ...res.data.summary },
                });
            }
        } catch (err) {
            console.warn('Analytics fetch notice:', err);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="space-y-6 animate-pulse">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    {[1, 2, 3, 4].map(n => (
                        <div key={n} className="h-32 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800" />
                    ))}
                </div>
                <div className="h-80 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800" />
            </div>
        );
    }

    const summary = data?.summary || DEFAULT_DATA.summary;
    const daily_trends = data?.daily_trends || [];
    const recent_orders = data?.recent_orders || [];
    const recent_students = data?.recent_students || [];

    return (
        <div className="space-y-8 max-w-7xl">
            {/* Top Quick Actions Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                        {isAdmin ? 'Overview & Analytics' : 'Dashboard Overview'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                        {isAdmin ? 'Real-time platform performance and revenue metrics' : 'Platform courses, students, and daily operations overview'}
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Link
                        to="/admin/courses/create"
                        className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl shadow-md shadow-sky-600/20 flex items-center gap-1.5 transition-all"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Create New Course</span>
                    </Link>
                    <Link
                        to="/admin/orders?payment_status=pending"
                        className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-md shadow-amber-500/20 flex items-center gap-1.5 transition-all"
                    >
                        <Clock className="w-4 h-4" />
                        <span>Pending Orders ({summary.total_pending_orders})</span>
                    </Link>
                </div>
            </div>

            {/* Metric Cards Grid */}
            <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-6`}>
                {/* Total Revenue (Admin Only) */}
                {isAdmin && (
                    <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
                        <div>
                            <span className="text-xs font-bold text-slate-400 block mb-1">Total Revenue Earned</span>
                            <div className="text-2xl font-black text-slate-900">{formatBDT(summary.total_revenue)}</div>
                            {Number(summary.legacy_revenue || 0) > 0 ? (
                                <span className="text-[11px] font-semibold text-slate-500 block mt-1">
                                    Live: <strong className="text-slate-700">{formatBDT(summary.live_revenue || 0)}</strong> • Old:{' '}
                                    <Link to="/admin/orders?tab=legacy" className="text-indigo-600 hover:underline font-bold">
                                        {formatBDT(summary.legacy_revenue || 0)}
                                    </Link>
                                </span>
                            ) : (
                                <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-0.5 mt-1">
                                    <TrendingUp className="w-3.5 h-3.5" />
                                    This Month: {formatBDT(summary.this_month_revenue)}
                                </span>
                            )}
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                            <TrendingUp className="w-6 h-6" />
                        </div>
                    </div>
                )}

                {/* Today's Revenue (Admin Only) */}
                {isAdmin && (
                    <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
                        <div>
                            <span className="text-xs font-bold text-slate-400 block mb-1">Today's Revenue</span>
                            <div className="text-2xl font-black text-slate-900">{formatBDT(summary.today_revenue)}</div>
                            <span className="text-[11px] font-semibold text-slate-500 mt-1 block">
                                Yesterday: {formatBDT(summary.yesterday_revenue)}
                            </span>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <Calendar className="w-6 h-6" />
                        </div>
                    </div>
                )}

                {/* Pending Orders Card for Staff (Non-Admin) */}
                {!isAdmin && (
                    <Link
                        to="/admin/orders?payment_status=pending"
                        className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between hover:border-amber-500/50 hover:shadow-md transition-all group"
                    >
                        <div>
                            <span className="text-xs font-bold text-slate-400 block mb-1">Pending Orders</span>
                            <div className="text-2xl font-black text-slate-900">{summary.total_pending_orders}</div>
                            <span className="text-[11px] font-semibold text-amber-600 mt-1 block">
                                Awaiting verification &rarr;
                            </span>
                        </div>
                        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                            <Clock className="w-6 h-6" />
                        </div>
                    </Link>
                )}

                {/* Total Students */}
                <Link
                    to="/admin/users"
                    className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between hover:border-sky-500/50 hover:shadow-md transition-all group"
                >
                    <div>
                        <span className="text-xs font-bold text-slate-400 block mb-1 group-hover:text-sky-600 transition-colors">Total Students & Users</span>
                        <div className="text-2xl font-black text-slate-900">{summary.total_students}</div>
                        <span className="text-[11px] font-semibold text-slate-500 mt-1 block">
                            Teachers: {summary.total_teachers} • View Users &rarr;
                        </span>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Users className="w-6 h-6" />
                    </div>
                </Link>

                {/* Total Courses */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
                    <div>
                        <span className="text-xs font-bold text-slate-400 block mb-1">Total Courses</span>
                        <div className="text-2xl font-black text-slate-900">{summary.total_courses}</div>
                        <span className="text-[11px] font-semibold text-sky-600 mt-1 block">
                            Published: {summary.published_courses} • Draft: {summary.draft_courses}
                        </span>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
                        <BookOpen className="w-6 h-6" />
                    </div>
                </div>
            </div>

            {/* Daily Revenue Chart (Admin Only) */}
            {isAdmin && (
                <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                        <div>
                            <h3 className="text-base font-bold text-slate-900">Last 30 Days Revenue Trend</h3>
                            <p className="text-xs text-slate-400">Daily successful sales and income graph</p>
                        </div>
                        <Link to="/admin/analytics" className="text-xs font-bold text-sky-600 hover:text-sky-700 flex items-center gap-1">
                            <span>Full Report</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>

                    <div className="h-72 w-full pt-2">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={daily_trends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#0284c7" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#0284c7" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={false} tickFormatter={(val) => `Tk ${val}`} />
                                <Tooltip
                                    formatter={(val: any) => [`Tk ${Number(val).toLocaleString()}`, 'Revenue']}
                                    labelFormatter={(label) => `Date: ${label}`}
                                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                />
                                <Area type="monotone" dataKey="revenue" stroke="#0284c7" strokeWidth={2.5} fillOpacity={1} fill="url(#revenueGradient)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            )}

            {/* Tables Grid: Recent Orders (Admin Only) & Recent Students */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Recent Orders (Admin Only) */}
                {isAdmin && (
                    <div className="lg:col-span-8 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-base font-bold text-slate-900">Recent Successful Orders</h3>
                            <Link to="/admin/orders" className="text-xs font-bold text-sky-600 hover:text-sky-700">
                                View All Orders
                            </Link>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider">
                                    <tr>
                                        <th className="py-3 px-4 rounded-l-lg">Order #</th>
                                        <th className="py-3 px-4">Student</th>
                                        <th className="py-3 px-4">Course</th>
                                        <th className="py-3 px-4">Price</th>
                                        <th className="py-3 px-4 rounded-r-lg">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                                    {recent_orders && recent_orders.length > 0 ? (
                                        recent_orders.map((o: any) => (
                                            <tr key={o.id} className="hover:bg-slate-50/60">
                                                <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{o.order_number}</td>
                                                <td className="py-3.5 px-4">{o.user?.name}</td>
                                                <td className="py-3.5 px-4 max-w-[180px] truncate">{o.course?.title}</td>
                                                <td className="py-3.5 px-4 font-bold text-slate-900">{formatBDT(o.final_amount)}</td>
                                                <td className="py-3.5 px-4">
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800">
                                                        Paid
                                                    </span>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={5} className="py-6 text-center text-slate-400">
                                                No orders found.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Recent Students */}
                <div className={`${isAdmin ? 'lg:col-span-4' : 'lg:col-span-12'} bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4`}>
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <h3 className="text-base font-bold text-slate-900">Newly Registered Students</h3>
                        <Link to="/admin/users" className="text-xs font-bold text-sky-600 hover:text-sky-700 flex items-center gap-1">
                            <span>All Users</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>

                    <div className="space-y-3">
                        {recent_students && recent_students.length > 0 ? (
                            recent_students.map((s: any) => (
                                <Link
                                    key={s.id}
                                    to={`/admin/users?search=${encodeURIComponent(s.phone || s.name || '')}`}
                                    className="p-3 rounded-xl bg-slate-50/60 hover:bg-sky-50/60 border border-slate-100 hover:border-sky-200 flex items-center justify-between transition-colors block group"
                                >
                                    <div className="flex items-center gap-3 truncate mr-2">
                                        <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 font-bold flex items-center justify-center text-xs shrink-0 group-hover:bg-sky-500 group-hover:text-white transition-colors">
                                            {(s.name || 'U').charAt(0)}
                                        </div>
                                        <div className="truncate">
                                            <h4 className="text-xs font-bold text-slate-900 truncate group-hover:text-sky-700">{s.name}</h4>
                                            <p className="text-[11px] text-slate-500 font-mono">{s.phone}</p>
                                        </div>
                                    </div>
                                    <span className="text-[10px] text-slate-400 shrink-0">
                                        {new Date(s.created_at).toLocaleDateString('en-US')}
                                    </span>
                                </Link>
                            ))
                        ) : (
                            <p className="text-xs text-slate-400 text-center py-4">No students found.</p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
