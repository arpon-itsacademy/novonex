import React, { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { apiClient, formatBDT } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import {
    Database,
    CreditCard,
    ArrowUpRight
} from 'lucide-react';
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid
} from 'recharts';

type AnalyticsSource = 'combined' | 'live' | 'legacy';

const formatGatewayLabel = (method?: string | null): string => {
    if (!method) return 'Free / None';
    const map: Record<string, string> = {
        nagorikpay: 'NagorikPay',
        woo_bkash: 'bKash',
        woo_nagad: 'Nagad',
        woo_rocket: 'Rocket',
        free: 'Free (৳0)',
    };
    return map[method.toLowerCase()] || method.replace(/^woo_/i, '').toUpperCase();
};

export const AdminAnalyticsPage: React.FC = () => {
    const { user } = useAuth();
    const isAdmin = user?.role === 'admin';
    const [source, setSource] = useState<AnalyticsSource>('combined');
    const [period, setPeriod] = useState('30days');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!isAdmin) return;
        fetchAnalytics();
    }, [period, source, isAdmin]);

    if (user && !isAdmin) {
        return <Navigate to="/admin" replace />;
    }

    const fetchAnalytics = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            params.append('period', period);
            params.append('source', source);
            if (period === 'custom') {
                if (fromDate) params.append('from_date', fromDate);
                if (toDate) params.append('to_date', toDate);
            }

            const { data } = await apiClient.get(`/admin/analytics?${params.toString()}`);
            setData(data);
        } catch {
            // handle error
        } finally {
            setLoading(false);
        }
    };

    const handleCustomFilterSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        fetchAnalytics();
    };

    if (loading || !data) {
        return <div className="p-12 text-center text-slate-400">Generating analytics report...</div>;
    }

    const {
        summary,
        daily_trends,
        trend_granularity,
        monthly_trends,
        course_sales,
        legacy_product_sales,
        legacy_payment_methods,
        date_range,
    } = data;

    const hasLegacyData = Number(summary?.legacy_total_orders || 0) > 0;

    return (
        <div className="space-y-8 max-w-7xl pb-16">
            {/* Header & Source / Date Range Picker */}
            <div className="flex flex-col gap-5 border-b border-slate-200 pb-6">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-2xl font-black text-slate-900 tracking-tight">Income &amp; Revenue Analytics</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Date Range: {date_range.start} to {date_range.end} (Timezone: Asia/Dhaka)
                        </p>
                    </div>

                    {/* Data Source Switcher */}
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center p-1 bg-slate-100 rounded-2xl border border-slate-200/80">
                            {[
                                { label: 'All Combined', value: 'combined' as AnalyticsSource },
                                { label: 'Live Site (nexcourses.com)', value: 'live' as AnalyticsSource },
                                { label: 'Old Site (beta.novonex.tech)', value: 'legacy' as AnalyticsSource },
                            ].map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                        setSource(opt.value);
                                        if (opt.value === 'legacy' && period !== 'all_time' && period !== 'custom') {
                                            setPeriod('all_time');
                                        }
                                    }}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                        source === opt.value
                                            ? 'bg-slate-900 text-white shadow-xs'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>

                        <Link
                            to="/admin/orders?tab=legacy"
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs transition-colors"
                        >
                            <Database className="w-3.5 h-3.5" />
                            <span>WooCommerce Orders</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>
                </div>

                {/* Period Filter Options */}
                <div className="flex flex-wrap items-center gap-2">
                    {[
                        { label: 'Today', value: 'today' },
                        { label: 'Yesterday', value: 'yesterday' },
                        { label: '7 Days', value: '7days' },
                        { label: '30 Days', value: '30days' },
                        { label: 'This Month', value: 'this_month' },
                        { label: 'Last Month', value: 'last_month' },
                        { label: 'All Time', value: 'all_time' },
                        { label: 'Custom Range', value: 'custom' },
                    ].map((p) => (
                        <button
                            key={p.value}
                            onClick={() => setPeriod(p.value)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${period === p.value
                                ? 'bg-sky-600 text-white shadow-xs'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Custom Date Inputs if custom selected */}
            {period === 'custom' && (
                <form onSubmit={handleCustomFilterSubmit} className="p-4 bg-white rounded-2xl border border-slate-200 flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                        <span>From:</span>
                        <input
                            type="date"
                            value={fromDate}
                            onChange={(e) => setFromDate(e.target.value)}
                            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                        />
                    </div>
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                        <span>To:</span>
                        <input
                            type="date"
                            value={toDate}
                            onChange={(e) => setToDate(e.target.value)}
                            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                        />
                    </div>
                    <button
                        type="submit"
                        className="px-4 py-1.5 bg-slate-900 text-white font-bold text-xs rounded-lg hover:bg-slate-800 cursor-pointer"
                    >
                        Apply Filter
                    </button>
                </form>
            )}

            {/* Financial Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
                    <span className="text-xs font-bold text-slate-400 block mb-1">Selected Period Revenue</span>
                    <div className="text-2xl font-black text-slate-900">{formatBDT(summary.period_revenue)}</div>
                    <span className="text-[11px] text-slate-500 mt-1 block">
                        Completed Orders: {Number(summary.period_paid_orders || 0).toLocaleString()}
                    </span>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
                    <span className="text-xs font-bold text-slate-400 block mb-1">
                        {source === 'combined'
                            ? 'Grand Total Revenue (Live + Old)'
                            : source === 'legacy'
                                ? 'Old Site Total Revenue'
                                : 'Live Site Total Revenue'}
                    </span>
                    <div className="text-2xl font-black text-sky-600">{formatBDT(summary.total_revenue)}</div>
                    {source === 'combined' && hasLegacyData ? (
                        <div className="text-[11px] text-slate-500 mt-1 space-y-0.5">
                            <div>Live: <strong className="text-slate-700">{formatBDT(summary.live_revenue || 0)}</strong> ({summary.live_paid_orders || 0})</div>
                            <div>Old Site: <strong className="text-indigo-700">{formatBDT(summary.legacy_revenue || 0)}</strong> ({summary.legacy_paid_nonzero_orders || 0} paid / {summary.legacy_paid_orders || 0} total)</div>
                        </div>
                    ) : (
                        <span className="text-[11px] text-slate-500 mt-1 block">
                            Total Completed Orders: {Number(summary.total_paid_orders || 0).toLocaleString()}
                        </span>
                    )}
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
                    <span className="text-xs font-bold text-slate-400 block mb-1">This Month Revenue</span>
                    <div className="text-2xl font-black text-emerald-600">{formatBDT(summary.this_month_revenue)}</div>
                    <span className="text-[11px] text-slate-500 mt-1 block">
                        Last Month: {formatBDT(summary.last_month_revenue)}
                    </span>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
                    <span className="text-xs font-bold text-slate-400 block mb-1">Today&apos;s Revenue</span>
                    <div className="text-2xl font-black text-slate-900">{formatBDT(summary.today_revenue)}</div>
                    <span className="text-[11px] text-slate-500 mt-1 block">
                        Yesterday: {formatBDT(summary.yesterday_revenue)}
                    </span>
                </div>
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Period Trend */}
                <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="text-base font-bold text-slate-900">
                            {trend_granularity === 'monthly' ? 'Period Revenue Trend (Monthly)' : 'Daily Revenue Trend'}
                        </h3>
                        <span className="text-[11px] text-slate-400 font-semibold capitalize">
                            {source === 'combined' ? 'Live + Old Site' : source === 'legacy' ? 'Old Site Only' : 'Live Site Only'}
                        </span>
                    </div>
                    <div className="h-72 w-full pt-2">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={daily_trends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="areaColor" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={false} tickFormatter={(v) => `Tk ${v}`} />
                                <Tooltip formatter={(val: any) => [`Tk ${Number(val).toLocaleString()}`, 'Revenue']} />
                                <Area type="monotone" dataKey="revenue" stroke="#0ea5e9" strokeWidth={2.5} fill="url(#areaColor)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Monthly Trend */}
                <div className="lg:col-span-5 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <h3 className="text-base font-bold text-slate-900">
                        Monthly Revenue Breakdown
                    </h3>
                    <div className="h-72 w-full pt-2">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={monthly_trends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                                <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} tickFormatter={(v) => `Tk ${v}`} />
                                <Tooltip formatter={(val: any) => [`Tk ${Number(val).toLocaleString()}`, 'Revenue']} />
                                <Bar dataKey="revenue" fill="#6366f1" radius={[6, 6, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Live Course Sales Breakdown Table */}
            {source !== 'legacy' && (
                <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                            <h3 className="text-base font-bold text-slate-900">Live Course Sales Breakdown (nexcourses.com)</h3>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                                Multi-course cart &amp; bundle discounts, coupons, and reward points are divided proportionally across each course by price ratio.
                            </p>
                        </div>
                        {Number(summary?.live_nexpilot_revenue || 0) > 0 && (
                            <span className="text-xs font-bold text-indigo-600 shrink-0">
                                + NexPilot AI Add-on: {formatBDT(summary.live_nexpilot_revenue)}
                            </span>
                        )}
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider">
                                <tr>
                                    <th className="py-3 px-4 rounded-l-lg">Course Title</th>
                                    <th className="py-3 px-4">Regular Price</th>
                                    <th className="py-3 px-4">Units Sold</th>
                                    <th className="py-3 px-4">Gross Sales</th>
                                    <th className="py-3 px-4">Discounts / Points</th>
                                    <th className="py-3 px-4 rounded-r-lg">Net Revenue (Ratio Share)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                                {course_sales && course_sales.length > 0 ? (
                                    <>
                                        {course_sales.map((cs: any) => {
                                            const disc = typeof cs.discount_total === 'number'
                                                ? cs.discount_total
                                                : Math.max(0, Number(cs.gross_sales || 0) - Number(cs.net_revenue || 0));
                                            return (
                                                <tr key={cs.id} className="hover:bg-slate-50/60">
                                                    <td className="py-3.5 px-4">
                                                        <div className="font-bold text-slate-900">{cs.title}</div>
                                                        {Number(cs.legacy_net_revenue || 0) > 0 && (
                                                            <div className="text-[10px] text-slate-500 mt-0.5">
                                                                Live: <strong>{formatBDT(cs.live_net_revenue || 0)}</strong> ({cs.live_units_sold || 0}) • Old Site:{' '}
                                                                <strong className="text-indigo-600">{formatBDT(cs.legacy_net_revenue || 0)}</strong> ({cs.legacy_units_sold || 0})
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="py-3.5 px-4">{formatBDT(cs.price)}</td>
                                                    <td className="py-3.5 px-4 font-bold">{cs.units_sold} Units</td>
                                                    <td className="py-3.5 px-4">{formatBDT(cs.gross_sales)}</td>
                                                    <td className="py-3.5 px-4 text-rose-600">
                                                        {disc > 0 ? `- ${formatBDT(disc)}` : '—'}
                                                    </td>
                                                    <td className="py-3.5 px-4 font-bold text-sky-600">{formatBDT(cs.net_revenue)}</td>
                                                </tr>
                                            );
                                        })}
                                        <tr className="bg-slate-50/90 font-black text-slate-900 border-t-2 border-slate-200">
                                            <td className="py-3.5 px-4" colSpan={2}>Total Live Courses</td>
                                            <td className="py-3.5 px-4">
                                                {course_sales.reduce((acc: number, c: any) => acc + Number(c.units_sold || 0), 0)} Units
                                            </td>
                                            <td className="py-3.5 px-4">
                                                {formatBDT(course_sales.reduce((acc: number, c: any) => acc + Number(c.gross_sales || 0), 0))}
                                            </td>
                                            <td className="py-3.5 px-4 text-rose-600">
                                                - {formatBDT(course_sales.reduce((acc: number, c: any) => acc + Number(c.discount_total ?? Math.max(0, Number(c.gross_sales || 0) - Number(c.net_revenue || 0))), 0))}
                                            </td>
                                            <td className="py-3.5 px-4 text-sky-700">
                                                {formatBDT(course_sales.reduce((acc: number, c: any) => acc + Number(c.net_revenue || 0), 0))}
                                            </td>
                                        </tr>
                                    </>
                                ) : (
                                    <tr>
                                        <td colSpan={6} className="py-6 text-center text-slate-400">No sales data found.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Legacy WooCommerce Payment Gateway & Product Breakdown */}
            {source !== 'live' && hasLegacyData && (
                <div className="space-y-6">
                    {legacy_payment_methods && legacy_payment_methods.length > 0 && (
                        <div className="bg-white p-6 rounded-3xl border border-indigo-200/70 shadow-xs space-y-4">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                    <CreditCard className="w-4 h-4 text-indigo-600" />
                                    <span>Old Site Revenue by Payment Gateway (beta.novonex.tech)</span>
                                </h3>
                                <span className="text-xs font-bold text-indigo-600">
                                    Completed Total: {formatBDT(summary.legacy_revenue || 0)}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                                {legacy_payment_methods.map((pm: any) => (
                                    <div key={pm.method} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                                        <div className="text-[11px] font-bold text-slate-500 uppercase">{formatGatewayLabel(pm.method)}</div>
                                        <div className="text-lg font-black text-slate-900 mt-1">{formatBDT(pm.revenue)}</div>
                                        <div className="text-[11px] text-slate-500">{Number(pm.orders_count || 0).toLocaleString()} completed orders</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {legacy_product_sales && legacy_product_sales.length > 0 && (
                        <div className="bg-white p-6 rounded-3xl border border-indigo-200/70 shadow-xs space-y-4">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                <h3 className="text-base font-bold text-slate-900">
                                    Old Site WooCommerce Product Sales Breakdown (beta.novonex.tech)
                                </h3>
                                <span className="text-xs text-slate-400">
                                    {legacy_product_sales.length} products from completed orders
                                </span>
                            </div>

                            <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider sticky top-0">
                                        <tr>
                                            <th className="py-3 px-4 rounded-l-lg">WooCommerce Product</th>
                                            <th className="py-3 px-4">Total Units</th>
                                            <th className="py-3 px-4">Paid Units</th>
                                            <th className="py-3 px-4">Gross Subtotal</th>
                                            <th className="py-3 px-4 rounded-r-lg">Net Revenue</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                                        {legacy_product_sales.map((ps: any) => (
                                            <tr key={ps.title} className="hover:bg-slate-50/60">
                                                <td className="py-3 px-4 font-bold text-slate-900">{ps.title}</td>
                                                <td className="py-3 px-4 font-bold">{ps.units_sold}</td>
                                                <td className="py-3 px-4 text-slate-600">{ps.paid_units}</td>
                                                <td className="py-3 px-4">{formatBDT(ps.gross_sales)}</td>
                                                <td className="py-3 px-4 font-bold text-indigo-600">{formatBDT(ps.net_revenue)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
