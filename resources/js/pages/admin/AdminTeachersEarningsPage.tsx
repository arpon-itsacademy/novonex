import React, { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { apiClient, formatBDT } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import {
    Wallet,
    Search,
    Download,
    BookOpen,
    Boxes,
    Database,
    Percent,
    Users,
    Calendar,
    Loader2,
    CheckCircle2,
    AlertCircle,
    Calculator,
    TrendingUp,
    UserCheck,
    X
} from 'lucide-react';

interface EarningsTarget {
    key: string;
    type: 'course' | 'bundle' | 'legacy_product';
    id: number | string;
    product_name?: string;
    title: string;
    price: number;
    regular_price: number;
    status: string;
    instructors?: string[];
    courses_count?: number;
    included_courses?: string[];
    units_sold: number;
    live_units_sold?: number;
    legacy_units_sold?: number;
    net_revenue: number;
    live_net_revenue?: number;
    legacy_net_revenue?: number;
    has_legacy_orders?: boolean;
    source: string;
}

interface StudentPurchaseRow {
    order_id: number;
    source_site?: string;
    is_legacy?: boolean;
    order_number: string;
    purchased_at?: string | null;
    student_name: string;
    student_phone: string;
    student_email: string;
    purchase_type: string;
    order_total_paid: number;
    ratio_percent: number;
    gross_amount: number;
    discount_amount: number;
    net_amount: number;
    instructor_earning: number;
    platform_earning: number;
    payment_method: string;
    transaction_ref: string;
    discount_details: string;
}

interface EarningsReport {
    target: {
        type: string;
        id: number | string;
        title: string;
        price: number;
        regular_price: number;
        instructors?: string[];
        included_courses?: string[];
        source: string;
    };
    summary: {
        source?: 'combined' | 'live' | 'legacy';
        total_orders: number;
        paid_orders_count: number;
        free_orders_count: number;
        live_orders_count?: number;
        live_net_revenue?: number;
        legacy_orders_count?: number;
        legacy_net_revenue?: number;
        total_gross_sales: number;
        total_discount: number;
        total_net_revenue: number;
        instructor_percentage: number;
        platform_percentage: number;
        instructor_payable: number;
        platform_earning: number;
        from_date?: string | null;
        to_date?: string | null;
        paid_only: boolean;
    };
    students: StudentPurchaseRow[];
}

const PRESET_PERCENTAGES = [20, 25, 30, 40, 50, 60, 70];

export const AdminTeachersEarningsPage: React.FC = () => {
    const { user } = useAuth();
    const isAdmin = user?.role === 'admin';
    const [targets, setTargets] = useState<EarningsTarget[]>([]);
    const [targetCounts, setTargetCounts] = useState({ courses: 0, bundles: 0, legacy_products: 0 });
    const [loadingTargets, setLoadingTargets] = useState(true);

    const [targetSearch, setTargetSearch] = useState('');
    const [targetTypeFilter, setTargetTypeFilter] = useState<'all' | 'course' | 'bundle' | 'legacy_product'>('all');
    const [selectedTarget, setSelectedTarget] = useState<EarningsTarget | null>(null);

    // Calculator & report filters
    const [percentageInput, setPercentageInput] = useState<string>('30');
    const [sourceMode, setSourceMode] = useState<'combined' | 'live' | 'legacy'>('combined');
    const [fromDate, setFromDate] = useState<string>('');
    const [toDate, setToDate] = useState<string>('');
    const [paidOnly, setPaidOnly] = useState<boolean>(false);
    const [studentSearch, setStudentSearch] = useState<string>('');

    const [report, setReport] = useState<EarningsReport | null>(null);
    const [loadingReport, setLoadingReport] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        if (!isAdmin) return;
        fetchTargets();
    }, [isAdmin]);

    const fetchTargets = async () => {
        setLoadingTargets(true);
        try {
            const { data } = await apiClient.get('/admin/teachers-earnings/targets');
            const list: EarningsTarget[] = Array.isArray(data?.targets) ? data.targets : [];
            setTargets(list);
            if (data?.counts) {
                setTargetCounts(data.counts);
            }
            if (list.length > 0 && !selectedTarget) {
                setSelectedTarget(list[0]);
            }
        } catch (err: any) {
            setErrorMsg(err.response?.data?.message || 'Failed to load courses and bundles.');
        } finally {
            setLoadingTargets(false);
        }
    };

    const parsedPercentage = useMemo(() => {
        const n = parseFloat(percentageInput);
        if (Number.isNaN(n)) return 0;
        return Math.min(100, Math.max(0, Math.round(n * 100) / 100));
    }, [percentageInput]);

    const platformPercentage = useMemo(() => {
        return Math.round((100 - parsedPercentage) * 100) / 100;
    }, [parsedPercentage]);

    useEffect(() => {
        if (!isAdmin || !selectedTarget) return;
        fetchReport(selectedTarget);
    }, [isAdmin, selectedTarget?.key, sourceMode, fromDate, toDate, paidOnly]);

    const fetchReport = async (target: EarningsTarget) => {
        setLoadingReport(true);
        setErrorMsg(null);
        try {
            const params = new URLSearchParams();
            params.append('type', target.type);
            if (target.type === 'legacy_product') {
                params.append('product_name', String(target.product_name || target.title));
            } else {
                params.append('id', String(target.id));
                if (target.type === 'course') {
                    params.append('source', sourceMode);
                }
            }
            params.append('percentage', String(parsedPercentage));
            if (fromDate) params.append('from_date', fromDate);
            if (toDate) params.append('to_date', toDate);
            if (paidOnly) params.append('paid_only', '1');

            const { data } = await apiClient.get(`/admin/teachers-earnings/report?${params.toString()}`);
            setReport(data);
        } catch (err: any) {
            setErrorMsg(err.response?.data?.message || 'Failed to load earnings report.');
        } finally {
            setLoadingReport(false);
        }
    };

    const filteredTargets = useMemo(() => {
        const q = targetSearch.trim().toLowerCase();
        return targets.filter((t) => {
            if (targetTypeFilter !== 'all' && t.type !== targetTypeFilter) return false;
            if (!q) return true;
            const hay = `${t.title} ${(t.instructors || []).join(' ')} ${t.source}`.toLowerCase();
            return hay.includes(q);
        });
    }, [targets, targetSearch, targetTypeFilter]);

    // Real-time recalculated rows & totals whenever percentageInput changes (zero latency!)
    const computedStudents = useMemo(() => {
        const raw = report?.students || [];
        const q = studentSearch.trim().toLowerCase();
        return raw
            .filter((r) => {
                if (!q) return true;
                return `${r.order_number} ${r.student_name} ${r.student_phone} ${r.student_email} ${r.transaction_ref} ${r.payment_method}`
                    .toLowerCase()
                    .includes(q);
            })
            .map((r) => {
                const net = Number(r.net_amount || 0);
                const instr = Math.round(net * (parsedPercentage / 100) * 100) / 100;
                const plat = Math.round((net - instr) * 100) / 100;
                return {
                    ...r,
                    instructor_earning: instr,
                    platform_earning: plat,
                };
            });
    }, [report?.students, parsedPercentage, studentSearch]);

    const computedTotals = useMemo(() => {
        const totalNet = Number(report?.summary?.total_net_revenue || 0);
        const totalGross = Number(report?.summary?.total_gross_sales || 0);
        const totalDiscount = Number(report?.summary?.total_discount || 0);
        const instructorPayable = Math.round(totalNet * (parsedPercentage / 100) * 100) / 100;
        const platformEarning = Math.round((totalNet - instructorPayable) * 100) / 100;

        return {
            totalNet,
            totalGross,
            totalDiscount,
            instructorPayable,
            platformEarning,
            totalOrders: Number(report?.summary?.total_orders || 0),
            paidOrders: Number(report?.summary?.paid_orders_count || 0),
            freeOrders: Number(report?.summary?.free_orders_count || 0),
        };
    }, [report?.summary, parsedPercentage]);

    const applyDatePreset = (preset: 'all' | 'this_month' | 'last_month') => {
        if (preset === 'all') {
            setFromDate('');
            setToDate('');
            return;
        }
        const now = new Date();
        if (preset === 'this_month') {
            const first = new Date(now.getFullYear(), now.getMonth(), 1);
            setFromDate(first.toISOString().slice(0, 10));
            setToDate(now.toISOString().slice(0, 10));
        } else {
            const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const last = new Date(now.getFullYear(), now.getMonth(), 0);
            setFromDate(first.toISOString().slice(0, 10));
            setToDate(last.toISOString().slice(0, 10));
        }
    };

    const handleExportCsv = async () => {
        if (!selectedTarget) return;
        setExporting(true);
        setErrorMsg(null);
        try {
            const params = new URLSearchParams();
            params.append('type', selectedTarget.type);
            if (selectedTarget.type === 'legacy_product') {
                params.append('product_name', String(selectedTarget.product_name || selectedTarget.title));
            } else {
                params.append('id', String(selectedTarget.id));
                if (selectedTarget.type === 'course') {
                    params.append('source', sourceMode);
                }
            }
            params.append('percentage', String(parsedPercentage));
            if (fromDate) params.append('from_date', fromDate);
            if (toDate) params.append('to_date', toDate);
            if (paidOnly) params.append('paid_only', '1');

            const response = await apiClient.get(`/admin/teachers-earnings/export-csv?${params.toString()}`, {
                responseType: 'blob',
            });

            const safeSlug = selectedTarget.title
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/(^-|-$)/g, '') || 'teachers-earnings';

            const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `teachers-earnings-${safeSlug}-${parsedPercentage}pct-${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err: any) {
            setErrorMsg(err.response?.data?.message || 'CSV export failed. Please try again.');
        } finally {
            setExporting(false);
        }
    };

    const renderTargetBadge = (type: EarningsTarget['type']) => {
        if (type === 'bundle') {
            return (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200/70 text-[10px] font-bold">
                    <Boxes className="w-2.5 h-2.5" />
                    <span>Bundle</span>
                </span>
            );
        }
        if (type === 'legacy_product') {
            return (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[10px] font-bold">
                    <Database className="w-2.5 h-2.5" />
                    <span>Old Site</span>
                </span>
            );
        }
        return (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/70 text-[10px] font-bold">
                <BookOpen className="w-2.5 h-2.5" />
                <span>Course</span>
            </span>
        );
    };

    if (user && !isAdmin) {
        return <Navigate to="/admin" replace />;
    }

    return (
        <div className="space-y-6 max-w-7xl pb-16">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
                        <span className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                            <Wallet className="w-5 h-5" />
                        </span>
                        <span>Teachers Earnings</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                        Search any course or bundle, set the instructor revenue share %, calculate exact teacher payout (with proportional multi-course ratio), and export complete student CSV reports.
                    </p>
                </div>

                {selectedTarget && (
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={exporting || loadingReport}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50 cursor-pointer self-start sm:self-auto"
                    >
                        {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                        <span>Export CSV Report ({parsedPercentage}% Share)</span>
                    </button>
                )}
            </div>

            {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>{errorMsg}</span>
                    </div>
                    <button type="button" onClick={() => setErrorMsg(null)} className="p-1 cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {/* Main 2-Column Layout: Course/Bundle Search Picker + Earnings Calculator */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Column: Search & Select Course / Bundle */}
                <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
                    <div className="p-4 border-b border-slate-100 space-y-3 bg-slate-50/50">
                        <div className="text-xs font-black text-slate-800 uppercase tracking-wider">
                            Select Course or Bundle
                        </div>

                        {/* Search input */}
                        <div className="relative">
                            <input
                                type="text"
                                value={targetSearch}
                                onChange={(e) => setTargetSearch(e.target.value)}
                                placeholder="Search course, bundle, or teacher..."
                                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                            />
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        </div>

                        {/* Type filter pills */}
                        <div className="flex flex-wrap gap-1.5">
                            {[
                                { label: 'All', value: 'all' as const, count: targets.length },
                                { label: 'Courses', value: 'course' as const, count: targetCounts.courses },
                                { label: 'Bundles', value: 'bundle' as const, count: targetCounts.bundles },
                                ...(targetCounts.legacy_products > 0
                                    ? [{ label: 'Old Site', value: 'legacy_product' as const, count: targetCounts.legacy_products }]
                                    : []),
                            ].map((tab) => (
                                <button
                                    key={tab.value}
                                    type="button"
                                    onClick={() => setTargetTypeFilter(tab.value)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                        targetTypeFilter === tab.value
                                            ? 'bg-slate-900 text-white'
                                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                                    }`}
                                >
                                    {tab.label} ({tab.count})
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Scrollable list */}
                    <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100">
                        {loadingTargets ? (
                            <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Loading courses &amp; bundles...</span>
                            </div>
                        ) : filteredTargets.length === 0 ? (
                            <div className="p-8 text-center text-xs text-slate-400">
                                No matching course or bundle found.
                            </div>
                        ) : (
                            filteredTargets.map((item) => {
                                const isSelected = selectedTarget?.key === item.key;
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        onClick={() => setSelectedTarget(item)}
                                        className={`w-full text-left p-3.5 transition-colors cursor-pointer block ${
                                            isSelected
                                                ? 'bg-emerald-50/80 border-l-4 border-emerald-600'
                                                : 'hover:bg-slate-50 border-l-4 border-transparent'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                                                    {renderTargetBadge(item.type)}
                                                    {item.type === 'course' && item.has_legacy_orders && (
                                                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[9px] font-black">
                                                            + Old Site
                                                        </span>
                                                    )}
                                                    <span className="text-[10px] font-bold text-slate-400">
                                                        {item.units_sold} sold
                                                    </span>
                                                </div>
                                                <div className={`text-xs font-bold leading-snug ${isSelected ? 'text-emerald-950' : 'text-slate-900'}`}>
                                                    {item.title}
                                                </div>
                                                {item.instructors && item.instructors.length > 0 && (
                                                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                                        Instructor: {item.instructors.join(', ')}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="text-right shrink-0">
                                                <div className="text-xs font-black text-slate-900">
                                                    {formatBDT(item.net_revenue)}
                                                </div>
                                                <div className="text-[10px] text-slate-400">Net Earned</div>
                                            </div>
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Right Column: Percentage Calculator, Payout Summary & Student Table */}
                <div className="lg:col-span-8 space-y-6">
                    {!selectedTarget ? (
                        <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center space-y-2">
                            <Calculator className="w-10 h-10 text-slate-300 mx-auto" />
                            <h3 className="text-sm font-bold text-slate-700">Select a Course or Bundle</h3>
                            <p className="text-xs text-slate-400">
                                Choose any course or bundle from the left panel to calculate instructor share and export student details.
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Selected Target Header + Instructor % Calculator Card */}
                            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-5">
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            {renderTargetBadge(selectedTarget.type)}
                                            <span className="text-[11px] font-semibold text-slate-400">
                                                Source: {selectedTarget.source}
                                            </span>
                                        </div>
                                        <h3 className="text-lg font-black text-slate-900 leading-tight">
                                            {selectedTarget.title}
                                        </h3>
                                        {report?.target?.instructors && report.target.instructors.length > 0 && (
                                            <div className="text-xs text-slate-600 font-semibold flex items-center gap-1.5">
                                                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                                                <span>Assigned Instructor(s): {report.target.instructors.join(', ')}</span>
                                            </div>
                                        )}
                                        {report?.target?.included_courses && report.target.included_courses.length > 0 && (
                                            <div className="text-[11px] text-slate-500">
                                                Included courses: {report.target.included_courses.join(', ')}
                                            </div>
                                        )}
                                    </div>

                                    {/* Source Switcher when a course has combined live + old site orders */}
                                    {selectedTarget.type === 'course' && selectedTarget.has_legacy_orders && (
                                        <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80 shrink-0 self-start">
                                            {[
                                                { label: 'Combined (Live + Old)', value: 'combined' as const },
                                                { label: 'Live Only', value: 'live' as const },
                                                { label: 'Old Site Only', value: 'legacy' as const },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.value}
                                                    type="button"
                                                    onClick={() => setSourceMode(opt.value)}
                                                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                                        sourceMode === opt.value
                                                            ? 'bg-slate-900 text-white shadow-2xs'
                                                            : 'text-slate-600 hover:text-slate-900'
                                                    }`}
                                                >
                                                    {opt.label}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Instructor Share Percentage Input */}
                                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-50/90 via-sky-50/50 to-white border border-emerald-200/80 space-y-3">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div>
                                            <label className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                                                <Percent className="w-4 h-4 text-emerald-600" />
                                                <span>Instructor Share Percentage (%)</span>
                                            </label>
                                            <p className="text-[11px] text-slate-500 mt-0.5">
                                                Enter how much % of net course revenue goes to the instructor (you keep {platformPercentage}%).
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <div className="relative w-32">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={100}
                                                    step="0.5"
                                                    value={percentageInput}
                                                    onChange={(e) => setPercentageInput(e.target.value)}
                                                    className="w-full pl-3.5 pr-8 py-2.5 bg-white border-2 border-emerald-400 rounded-xl text-base font-black text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                                                    placeholder="30"
                                                />
                                                <span className="absolute right-3 top-3 text-sm font-black text-emerald-700">%</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Quick Preset Pills */}
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                        <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Quick Set:</span>
                                        {PRESET_PERCENTAGES.map((pct) => (
                                            <button
                                                key={pct}
                                                type="button"
                                                onClick={() => setPercentageInput(String(pct))}
                                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                                    parsedPercentage === pct
                                                        ? 'bg-emerald-600 text-white shadow-2xs'
                                                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-emerald-50'
                                                }`}
                                            >
                                                {pct}%
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Date Filter & Paid-Only Toggle */}
                                <div className="flex flex-wrap items-center gap-2.5 text-xs pt-1">
                                    <div className="flex items-center gap-1.5 text-slate-500 font-bold">
                                        <Calendar className="w-3.5 h-3.5" />
                                        <span>Period:</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => applyDatePreset('all')}
                                        className={`px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer ${
                                            !fromDate && !toDate
                                                ? 'bg-slate-900 text-white'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        All Time
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyDatePreset('this_month')}
                                        className="px-2.5 py-1 rounded-lg font-bold text-[11px] bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                                    >
                                        This Month
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyDatePreset('last_month')}
                                        className="px-2.5 py-1 rounded-lg font-bold text-[11px] bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                                    >
                                        Last Month
                                    </button>
                                    <input
                                        type="date"
                                        value={fromDate}
                                        onChange={(e) => setFromDate(e.target.value)}
                                        className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs"
                                    />
                                    <span className="text-slate-400">to</span>
                                    <input
                                        type="date"
                                        value={toDate}
                                        onChange={(e) => setToDate(e.target.value)}
                                        className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs"
                                    />
                                    <label className="inline-flex items-center gap-1.5 ml-auto text-[11px] font-bold text-slate-600 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={paidOnly}
                                            onChange={(e) => setPaidOnly(e.target.checked)}
                                            className="rounded-sm border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                        />
                                        <span>Paid Only (&gt; ৳0)</span>
                                    </label>
                                </div>
                            </div>

                            {/* Financial Payout Summary Cards */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                {/* Instructor Payable — PRIMARY HIGHLIGHT */}
                                <div className="bg-emerald-600 text-white p-5 rounded-3xl shadow-md shadow-emerald-600/20">
                                    <span className="text-[11px] font-bold text-emerald-100 uppercase tracking-wider block">
                                        Instructor Payable ({parsedPercentage}%)
                                    </span>
                                    <div className="text-2xl font-black mt-1">
                                        {loadingReport ? '...' : formatBDT(computedTotals.instructorPayable)}
                                    </div>
                                    <span className="text-[11px] text-emerald-100 mt-1 block">
                                        Teacher apnar theke pabe
                                    </span>
                                </div>

                                {/* Platform / My Net Earning */}
                                <div className="bg-white p-5 rounded-3xl border border-sky-200 shadow-xs">
                                    <span className="text-[11px] font-bold text-sky-600 uppercase tracking-wider block">
                                        My / Platform Earning ({platformPercentage}%)
                                    </span>
                                    <div className="text-2xl font-black text-sky-700 mt-1">
                                        {loadingReport ? '...' : formatBDT(computedTotals.platformEarning)}
                                    </div>
                                    <span className="text-[11px] text-slate-500 mt-1 block">
                                        After instructor payout
                                    </span>
                                </div>

                                {/* Total Course Net Earned */}
                                <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
                                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                                        Total Course Net Earned
                                    </span>
                                    <div className="text-2xl font-black text-slate-900 mt-1">
                                        {loadingReport ? '...' : formatBDT(computedTotals.totalNet)}
                                    </div>
                                    {Number(report?.summary?.legacy_orders_count || 0) > 0 && Number(report?.summary?.live_orders_count || 0) > 0 ? (
                                        <div className="text-[10px] text-slate-500 mt-1 space-y-0.5">
                                            <div>Live: <strong className="text-slate-700">{formatBDT(report?.summary?.live_net_revenue || 0)}</strong> ({report?.summary?.live_orders_count})</div>
                                            <div>Old Site: <strong className="text-indigo-700">{formatBDT(report?.summary?.legacy_net_revenue || 0)}</strong> ({report?.summary?.legacy_orders_count})</div>
                                        </div>
                                    ) : (
                                        <span className="text-[11px] text-slate-500 mt-1 block">
                                            Gross: {formatBDT(computedTotals.totalGross)}
                                        </span>
                                    )}
                                </div>

                                {/* Total Students / Orders */}
                                <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
                                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                                        Total Students Sold
                                    </span>
                                    <div className="text-2xl font-black text-slate-900 mt-1 flex items-center gap-2">
                                        <span>{loadingReport ? '...' : computedTotals.totalOrders.toLocaleString()}</span>
                                    </div>
                                    <span className="text-[11px] text-slate-500 mt-1 block">
                                        {computedTotals.paidOrders} paid • {computedTotals.freeOrders} free
                                    </span>
                                </div>
                            </div>

                            {/* Student Purchase Breakdown Table */}
                            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                                <div className="p-4 sm:px-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                        <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                                            <Users className="w-4 h-4 text-sky-600" />
                                            <span>Student Purchase &amp; Earning Breakdown ({computedStudents.length})</span>
                                        </h4>
                                        <p className="text-[11px] text-slate-500">
                                            Multi-course cart orders show each student&apos;s exact proportional ratio share for this course.
                                        </p>
                                    </div>

                                    <div className="relative w-full sm:w-64">
                                        <input
                                            type="text"
                                            value={studentSearch}
                                            onChange={(e) => setStudentSearch(e.target.value)}
                                            placeholder="Filter students, phone, order #..."
                                            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                                        />
                                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                                    </div>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-100">
                                            <tr>
                                                <th className="py-3.5 pl-5 pr-2">#</th>
                                                <th className="py-3.5 px-3">Order &amp; Date</th>
                                                <th className="py-3.5 px-3">Student</th>
                                                <th className="py-3.5 px-3">Type / Ratio</th>
                                                <th className="py-3.5 px-3">Course Net</th>
                                                <th className="py-3.5 px-3 text-sky-700">My Share ({platformPercentage}%)</th>
                                                <th className="py-3.5 px-3 text-emerald-700">Teacher ({parsedPercentage}%)</th>
                                                <th className="py-3.5 pr-5 pl-3">Method</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                                            {loadingReport ? (
                                                <tr>
                                                    <td colSpan={8} className="py-12 text-center text-slate-400">
                                                        Calculating earnings report...
                                                    </td>
                                                </tr>
                                            ) : computedStudents.length === 0 ? (
                                                <tr>
                                                    <td colSpan={8} className="py-12 text-center text-slate-400">
                                                        No paid orders found for this selection.
                                                    </td>
                                                </tr>
                                            ) : (
                                                <>
                                                    {computedStudents.map((row, idx) => (
                                                        <tr key={`${row.order_id}-${idx}`} className="hover:bg-slate-50/60">
                                                            <td className="py-3.5 pl-5 pr-2 text-slate-400 font-mono">{idx + 1}</td>
                                                            <td className="py-3.5 px-3">
                                                                <div className="flex items-center gap-1.5">
                                                                    <span className="font-mono font-bold text-slate-900">{row.order_number}</span>
                                                                    <span
                                                                        className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                                                            row.is_legacy
                                                                                ? 'bg-indigo-100 text-indigo-800'
                                                                                : 'bg-sky-100 text-sky-800'
                                                                        }`}
                                                                    >
                                                                        {row.is_legacy ? (row.source_site || 'Old') : 'Live'}
                                                                    </span>
                                                                </div>
                                                                <div className="text-[10px] text-slate-400">{row.purchased_at || '—'}</div>
                                                            </td>
                                                            <td className="py-3.5 px-3">
                                                                <div className="font-bold text-slate-900">{row.student_name}</div>
                                                                <div className="text-[11px] font-mono text-slate-500">{row.student_phone || '—'}</div>
                                                                {row.student_email && (
                                                                    <div className="text-[10px] text-slate-400 truncate max-w-[160px]">{row.student_email}</div>
                                                                )}
                                                            </td>
                                                            <td className="py-3.5 px-3">
                                                                <div className="text-[11px] font-semibold text-slate-700">{row.purchase_type}</div>
                                                                {row.ratio_percent < 100 && (
                                                                    <div className="text-[10px] text-indigo-600 font-bold">
                                                                        Ratio: {row.ratio_percent}% of {formatBDT(row.order_total_paid)}
                                                                    </div>
                                                                )}
                                                                {row.discount_details && (
                                                                    <div className="text-[10px] text-amber-700 truncate max-w-[160px]" title={row.discount_details}>
                                                                        {row.discount_details}
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td className="py-3.5 px-3">
                                                                <div className="font-bold text-slate-900">{formatBDT(row.net_amount)}</div>
                                                                {row.discount_amount > 0 && (
                                                                    <div className="text-[10px] text-slate-400 line-through">
                                                                        {formatBDT(row.gross_amount)}
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td className="py-3.5 px-3 font-bold text-sky-700">
                                                                {formatBDT(row.platform_earning)}
                                                            </td>
                                                            <td className="py-3.5 px-3 font-black text-emerald-700">
                                                                {formatBDT(row.instructor_earning)}
                                                            </td>
                                                            <td className="py-3.5 pr-5 pl-3">
                                                                <div className="uppercase text-[10px] font-bold text-slate-700">
                                                                    {row.payment_method || 'free'}
                                                                </div>
                                                                {row.transaction_ref && (
                                                                    <div className="font-mono text-[10px] text-slate-400 truncate max-w-[100px]" title={row.transaction_ref}>
                                                                        {row.transaction_ref}
                                                                    </div>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))}

                                                    {/* Totals Footer Row */}
                                                    <tr className="bg-slate-50 font-black text-slate-900 border-t-2 border-slate-200">
                                                        <td className="py-3.5 pl-5 pr-3" colSpan={4}>
                                                            TOTAL ({computedStudents.length} student{computedStudents.length === 1 ? '' : 's'})
                                                        </td>
                                                        <td className="py-3.5 px-3">
                                                            {formatBDT(computedStudents.reduce((s, r) => s + r.net_amount, 0))}
                                                        </td>
                                                        <td className="py-3.5 px-3 text-sky-700">
                                                            {formatBDT(computedStudents.reduce((s, r) => s + r.platform_earning, 0))}
                                                        </td>
                                                        <td className="py-3.5 px-3 text-emerald-700">
                                                            {formatBDT(computedStudents.reduce((s, r) => s + r.instructor_earning, 0))}
                                                        </td>
                                                        <td className="py-3.5 pr-5 pl-3"></td>
                                                    </tr>
                                                </>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};
