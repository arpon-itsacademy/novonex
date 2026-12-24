import React, { useEffect, useRef, useState } from 'react';
import { apiClient, formatBDT } from '../../api/client';
import { LegacyWooOrder, LegacyWooOrderSummary } from '../../types';
import { Modal } from '../ui/Modal';
import {
    Search,
    Eye,
    Download,
    Upload,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    ArrowUpDown,
    CheckCircle2,
    AlertCircle,
    Loader2,
    X,
    Calendar,
    CreditCard,
    Layers,
    ShieldCheck,
    BookOpen,
    Tag,
    Database
} from 'lucide-react';

interface PaginationMeta {
    currentPage: number;
    lastPage: number;
    total: number;
    perPage: number;
    from: number;
    to: number;
}

interface LegacyWooOrdersTabProps {
    onSummaryLoaded?: (summary: LegacyWooOrderSummary) => void;
}

const formatPaymentMethod = (method?: string | null): string => {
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

const formatDateBD = (iso?: string | null): string => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

export const LegacyWooOrdersTab: React.FC<LegacyWooOrdersTabProps> = ({ onSummaryLoaded }) => {
    const [orders, setOrders] = useState<LegacyWooOrder[]>([]);
    const [summary, setSummary] = useState<LegacyWooOrderSummary | null>(null);
    const [loading, setLoading] = useState(true);

    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [sourceSiteFilter, setSourceSiteFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [amountType, setAmountType] = useState('');
    const [methodFilter, setMethodFilter] = useState('');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [sort, setSort] = useState('latest');
    const [perPage, setPerPage] = useState(15);
    const [page, setPage] = useState(1);

    const [pagination, setPagination] = useState<PaginationMeta>({
        currentPage: 1,
        lastPage: 1,
        total: 0,
        perPage: 15,
        from: 0,
        to: 0,
    });

    const [viewOrder, setViewOrder] = useState<LegacyWooOrder | null>(null);
    const [exporting, setExporting] = useState(false);

    // Import Modal State
    const [importOpen, setImportOpen] = useState(false);
    const [importing, setImporting] = useState(false);
    const [importProgress, setImportProgress] = useState<{ done: number; total: number; label: string } | null>(null);
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search);
            setPage(1);
        }, 350);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        fetchLegacyOrders();
    }, [debouncedSearch, sourceSiteFilter, statusFilter, amountType, methodFilter, fromDate, toDate, sort, perPage, page]);

    const buildFilterParams = () => {
        const params = new URLSearchParams();
        if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
        if (sourceSiteFilter) params.append('source_site', sourceSiteFilter);
        if (statusFilter) params.append('status', statusFilter);
        if (amountType) params.append('amount_type', amountType);
        if (methodFilter) params.append('payment_method', methodFilter);
        if (fromDate) params.append('from_date', fromDate);
        if (toDate) params.append('to_date', toDate);
        if (sort && sort !== 'latest') params.append('sort', sort);
        return params;
    };

    const fetchLegacyOrders = async () => {
        setLoading(true);
        try {
            const params = buildFilterParams();
            params.append('per_page', String(perPage));
            params.append('page', String(page));

            const { data } = await apiClient.get(`/admin/legacy-orders?${params.toString()}`);
            setOrders(Array.isArray(data?.data) ? data.data : []);
            setPagination({
                currentPage: data?.current_page || 1,
                lastPage: data?.last_page || 1,
                total: data?.total ?? 0,
                perPage: data?.per_page || perPage,
                from: data?.from ?? 0,
                to: data?.to ?? 0,
            });
            if (data?.summary) {
                setSummary(data.summary);
                onSummaryLoaded?.(data.summary);
            }
        } catch {
            // handled silently
        } finally {
            setLoading(false);
        }
    };

    const handleExportCsv = async () => {
        setExporting(true);
        try {
            const params = buildFilterParams();
            const response = await apiClient.get(`/admin/legacy-orders/export-csv?${params.toString()}`, {
                responseType: 'blob',
            });
            const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `beta-novonex-woocommerce-orders-${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err: any) {
            setFeedback({
                type: 'error',
                message: err.response?.data?.message || 'CSV export failed. Please try again.',
            });
        } finally {
            setExporting(false);
        }
    };

    const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setImporting(true);
        setFeedback(null);

        try {
            if (file.name.toLowerCase().endsWith('.gz')) {
                setImportProgress({ done: 0, total: 1, label: 'Uploading compressed WooCommerce orders archive...' });
                const formData = new FormData();
                formData.append('file', file);
                formData.append('source_site', 'beta.novonex.tech');

                const { data } = await apiClient.post('/admin/legacy-orders/import', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });

                setImportProgress({ done: 1, total: 1, label: 'Completed!' });
                setFeedback({
                    type: 'success',
                    message: data.message || 'WooCommerce orders imported successfully.',
                });
                setImportOpen(false);
                setPage(1);
                await fetchLegacyOrders();
                return;
            }

            // Read JSON in browser and upload in safe 250-order chunks so shared hosting limits are never hit
            setImportProgress({ done: 0, total: 1, label: 'Reading JSON file...' });
            const text = await file.text();
            const parsed = JSON.parse(text);
            const sourceSite = typeof parsed?.source_site === 'string' && parsed.source_site.trim()
                ? parsed.source_site.trim()
                : 'beta.novonex.tech';
            const list: any[] = Array.isArray(parsed?.orders)
                ? parsed.orders
                : (Array.isArray(parsed) ? parsed : []);

            if (list.length === 0) {
                throw new Error('No WooCommerce orders found inside this JSON file.');
            }

            const chunkSize = 250;
            let processedTotal = 0;

            for (let i = 0; i < list.length; i += chunkSize) {
                const chunk = list.slice(i, i + chunkSize);
                setImportProgress({
                    done: processedTotal,
                    total: list.length,
                    label: `Syncing orders ${i + 1}–${Math.min(i + chunk.length, list.length)} of ${list.length}...`,
                });

                const { data } = await apiClient.post('/admin/legacy-orders/import', {
                    source_site: sourceSite,
                    orders: chunk,
                });
                processedTotal += Number(data?.processed_count ?? chunk.length);
            }

            setImportProgress({ done: list.length, total: list.length, label: 'All orders synced!' });
            setFeedback({
                type: 'success',
                message: `Successfully imported & synced ${processedTotal.toLocaleString()} WooCommerce orders from ${sourceSite}. Live users and live orders were not modified.`,
            });
            setImportOpen(false);
            setPage(1);
            await fetchLegacyOrders();
        } catch (err: any) {
            setFeedback({
                type: 'error',
                message: err.response?.data?.message || err.message || 'Failed to import WooCommerce orders.',
            });
        } finally {
            setImporting(false);
            setImportProgress(null);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const renderWooStatusBadge = (status: string) => {
        const s = (status || '').toLowerCase();
        if (s === 'completed') {
            return (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    <span>Completed</span>
                </span>
            );
        }
        if (s === 'on-hold') {
            return (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                    <span>On Hold</span>
                </span>
            );
        }
        if (s === 'processing') {
            return (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800 inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
                    <span>Processing</span>
                </span>
            );
        }
        if (s === 'cancelled') {
            return (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-500"></span>
                    <span>Cancelled</span>
                </span>
            );
        }
        if (s === 'refunded') {
            return (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
                    <span>Refunded</span>
                </span>
            );
        }
        return (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                <span>{status || 'Failed'}</span>
            </span>
        );
    };

    const getPageNumbers = () => {
        const current = pagination.currentPage;
        const last = pagination.lastPage;
        if (last <= 7) {
            return Array.from({ length: last }, (_, i) => i + 1);
        }
        const pages: (number | string)[] = [];
        if (current <= 4) {
            pages.push(1, 2, 3, 4, 5, '...', last);
        } else if (current >= last - 3) {
            pages.push(1, '...', last - 4, last - 3, last - 2, last - 1, last);
        } else {
            pages.push(1, '...', current - 1, current, current + 1, '...', last);
        }
        return pages;
    };

    const hasActiveFilters = Boolean(debouncedSearch || statusFilter || amountType || methodFilter || fromDate || toDate);

    return (
        <div className="space-y-6">
            {/* Safe Archive Info Banner + Actions */}
            <div className="bg-gradient-to-r from-indigo-50 via-sky-50 to-white p-4 sm:p-5 rounded-2xl border border-indigo-200/70 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <Database className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-black text-slate-900">
                                Old Website WooCommerce Orders (novonex.tech &amp; beta.novonex.tech)
                            </h3>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                <ShieldCheck className="w-3 h-3" />
                                <span>Isolated Accounting Archive</span>
                            </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                            Read-only historical order records imported for accounting &amp; revenue tracking. Live students, courses, and enrollments on nexcourses.com are completely unaffected.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => setImportOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-xs transition-colors cursor-pointer"
                    >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Import / Sync JSON</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={exporting || (summary?.total_orders ?? 0) === 0}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors disabled:opacity-45 cursor-pointer"
                    >
                        {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                        <span>Export CSV</span>
                    </button>
                </div>
            </div>

            {/* Feedback Banner */}
            {feedback && (
                <div
                    className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 ${
                        feedback.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                >
                    <div className="flex items-center gap-2">
                        {feedback.type === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                        <span>{feedback.message}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setFeedback(null)}
                        className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {/* Financial Summary Cards */}
            {summary && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                            Completed Revenue (Old Site)
                        </span>
                        <div className="text-2xl font-black text-emerald-600 mt-1">
                            {formatBDT(summary.completed_revenue)}
                        </div>
                        <span className="text-[11px] text-slate-500 mt-1 block">
                            {summary.paid_completed_orders.toLocaleString()} paid • {summary.free_completed_orders.toLocaleString()} free completed
                        </span>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                            Total Imported Orders
                        </span>
                        <div className="text-2xl font-black text-slate-900 mt-1">
                            {summary.total_orders.toLocaleString()}
                        </div>
                        <span className="text-[11px] text-slate-500 mt-1 block">
                            {summary.earliest_order_at && summary.latest_order_at
                                ? `${formatDateBD(summary.earliest_order_at)} – ${formatDateBD(summary.latest_order_at)}`
                                : 'No orders imported yet'}
                        </span>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                            On-Hold &amp; Processing
                        </span>
                        <div className="text-2xl font-black text-amber-600 mt-1">
                            {formatBDT(summary.on_hold_total)}
                        </div>
                        <span className="text-[11px] text-slate-500 mt-1 block">
                            {summary.on_hold_orders} on-hold • {summary.processing_orders} processing
                        </span>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                            {hasActiveFilters ? 'Filtered Completed Revenue' : 'Cancelled Orders'}
                        </span>
                        <div className="text-2xl font-black text-slate-700 mt-1">
                            {hasActiveFilters
                                ? formatBDT(summary.filtered_completed_revenue || 0)
                                : formatBDT(summary.cancelled_total)}
                        </div>
                        <span className="text-[11px] text-slate-500 mt-1 block">
                            {hasActiveFilters
                                ? `${(summary.filtered_count || 0).toLocaleString()} matching order(s)`
                                : `${summary.cancelled_orders.toLocaleString()} cancelled orders (excluded from revenue)`}
                        </span>
                    </div>
                </div>
            )}

            {/* Payment Method Breakdown Pills */}
            {summary?.payment_methods && summary.payment_methods.length > 0 && (
                <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1 flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Completed by Gateway:</span>
                    </span>
                    {summary.payment_methods.map((pm) => (
                        <button
                            key={pm.method}
                            type="button"
                            onClick={() => {
                                setMethodFilter(methodFilter === pm.method ? '' : pm.method);
                                setPage(1);
                            }}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                                methodFilter === pm.method
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50'
                            }`}
                        >
                            <span>{formatPaymentMethod(pm.method)}:</span>{' '}
                            <span className="font-black">{formatBDT(pm.revenue)}</span>{' '}
                            <span className="opacity-75">({pm.orders_count})</span>
                        </button>
                    ))}
                </div>
            )}

            {/* Filter & Controls Bar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-3">
                <div className="flex flex-col lg:flex-row items-center justify-between gap-3">
                    <div className="relative w-full lg:max-w-md">
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search WC order #, phone, email, product, coupon..."
                            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                        />
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
                        <select
                            value={sourceSiteFilter}
                            onChange={(e) => {
                                setSourceSiteFilter(e.target.value);
                                setPage(1);
                            }}
                            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                            <option value="">All Old Sites</option>
                            <option value="novonex.tech">novonex.tech (2026)</option>
                            <option value="beta.novonex.tech">beta.novonex.tech (2025)</option>
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                setPage(1);
                            }}
                            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                            <option value="">All Woo Statuses</option>
                            <option value="completed">Completed</option>
                            <option value="on-hold">On Hold</option>
                            <option value="processing">Processing</option>
                            <option value="cancelled">Cancelled</option>
                            <option value="refunded">Refunded</option>
                            <option value="failed">Failed</option>
                        </select>

                        <select
                            value={amountType}
                            onChange={(e) => {
                                setAmountType(e.target.value);
                                setPage(1);
                            }}
                            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                            <option value="">Paid &amp; Free</option>
                            <option value="paid_only">Paid Only (&gt; ৳0)</option>
                            <option value="free_only">Free Only (৳0)</option>
                        </select>

                        <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <select
                                value={sort}
                                onChange={(e) => {
                                    setSort(e.target.value);
                                    setPage(1);
                                }}
                                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-hidden cursor-pointer"
                            >
                                <option value="latest">Newest First</option>
                                <option value="oldest">Oldest First</option>
                                <option value="highest_amount">Highest Amount</option>
                                <option value="lowest_amount">Lowest Amount</option>
                            </select>
                        </div>

                        <select
                            value={perPage}
                            onChange={(e) => {
                                setPerPage(Number(e.target.value));
                                setPage(1);
                            }}
                            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                            <option value={15}>15 / page</option>
                            <option value={30}>30 / page</option>
                            <option value={50}>50 / page</option>
                            <option value={100}>100 / page</option>
                        </select>
                    </div>
                </div>

                {/* Date Range Row */}
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-500 font-bold">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Date Range:</span>
                    </div>
                    <input
                        type="date"
                        value={fromDate}
                        onChange={(e) => {
                            setFromDate(e.target.value);
                            setPage(1);
                        }}
                        className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700"
                    />
                    <span className="text-slate-400">to</span>
                    <input
                        type="date"
                        value={toDate}
                        onChange={(e) => {
                            setToDate(e.target.value);
                            setPage(1);
                        }}
                        className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700"
                    />
                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={() => {
                                setSearch('');
                                setDebouncedSearch('');
                                setStatusFilter('');
                                setAmountType('');
                                setMethodFilter('');
                                setFromDate('');
                                setToDate('');
                                setPage(1);
                            }}
                            className="text-xs font-bold text-rose-600 hover:text-rose-700 underline ml-auto cursor-pointer"
                        >
                            Reset Filters
                        </button>
                    )}
                </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-100">
                            <tr>
                                <th className="py-4 pl-6 pr-4">Order # &amp; Date</th>
                                <th className="py-4 px-4">Customer</th>
                                <th className="py-4 px-4">Course / Product(s)</th>
                                <th className="py-4 px-4">Amount</th>
                                <th className="py-4 px-4">Gateway</th>
                                <th className="py-4 px-4">Status</th>
                                <th className="py-4 px-6 text-right">Details</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                            {loading ? (
                                <tr>
                                    <td colSpan={7} className="py-12 text-center text-slate-400">
                                        Loading WooCommerce orders...
                                    </td>
                                </tr>
                            ) : orders.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-14 text-center space-y-3">
                                        <div className="text-slate-400 font-semibold">
                                            {summary && summary.total_orders === 0
                                                ? 'No WooCommerce orders have been imported yet.'
                                                : 'No WooCommerce orders matched your current filters.'}
                                        </div>
                                        {summary && summary.total_orders === 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setImportOpen(true)}
                                                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs cursor-pointer"
                                            >
                                                <Upload className="w-3.5 h-3.5" />
                                                <span>Import beta.novonex.tech Orders JSON</span>
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ) : (
                                orders.map((order) => {
                                    const items = Array.isArray(order.items) ? order.items : [];
                                    const hasMultiple = items.length > 1;

                                    return (
                                        <tr key={order.id} className="hover:bg-slate-50/60 transition-colors">
                                            <td className="py-4 pl-6 pr-4">
                                                <div className="font-mono font-bold text-slate-900">{order.order_number}</div>
                                                <div className="text-[11px] text-slate-400 mt-0.5">
                                                    {formatDateBD(order.ordered_at)}
                                                </div>
                                            </td>

                                            <td className="py-4 px-4">
                                                <div className="font-bold text-slate-900 truncate max-w-[180px]">
                                                    {order.customer_name || 'Customer'}
                                                </div>
                                                {order.customer_phone && (
                                                    <div className="text-[11px] text-slate-500 font-mono">
                                                        {order.customer_phone}
                                                    </div>
                                                )}
                                                {order.customer_email && (
                                                    <div className="text-[10px] text-slate-400 truncate max-w-[180px]">
                                                        {order.customer_email}
                                                    </div>
                                                )}
                                            </td>

                                            <td className="py-4 px-4 max-w-[260px]">
                                                {hasMultiple ? (
                                                    <div className="space-y-1">
                                                        <div className="font-bold text-slate-900 truncate" title={order.items_summary || ''}>
                                                            {items[0]?.name}
                                                        </div>
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold text-[10px] border border-indigo-200/60">
                                                            <Layers className="w-3 h-3" />
                                                            <span>+{items.length - 1} more ({items.length} items)</span>
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <div className="font-bold text-slate-900 truncate" title={order.items_summary || ''}>
                                                        {order.items_summary || '—'}
                                                    </div>
                                                )}
                                            </td>

                                            <td className="py-4 px-4">
                                                <div className={`font-bold ${order.total > 0 ? 'text-slate-900' : 'text-slate-400'}`}>
                                                    {formatBDT(order.total)}
                                                </div>
                                                {order.discount_total > 0 && (
                                                    <div className="text-[10px] text-emerald-600 font-semibold">
                                                        Disc: -{formatBDT(order.discount_total)}
                                                    </div>
                                                )}
                                                {order.coupon_codes && (
                                                    <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-[10px] font-bold">
                                                        <Tag className="w-2.5 h-2.5" />
                                                        <span>{order.coupon_codes}</span>
                                                    </span>
                                                )}
                                            </td>

                                            <td className="py-4 px-4">
                                                <div className="font-semibold text-slate-800 text-[11px]">
                                                    {formatPaymentMethod(order.payment_method)}
                                                </div>
                                                {order.transaction_id && (
                                                    <div className="font-mono text-[10px] text-sky-600 font-bold truncate max-w-[120px]">
                                                        {order.transaction_id}
                                                    </div>
                                                )}
                                            </td>

                                            <td className="py-4 px-4">
                                                {renderWooStatusBadge(order.status)}
                                            </td>

                                            <td className="py-4 px-6 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => setViewOrder(order)}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg text-xs transition-colors cursor-pointer"
                                                >
                                                    <Eye className="w-3.5 h-3.5" />
                                                    <span>View</span>
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {pagination.total > 0 && (
                    <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-600">
                        <div>
                            Showing <strong className="text-slate-900">{pagination.from}</strong> to{' '}
                            <strong className="text-slate-900">{pagination.to}</strong> of{' '}
                            <strong className="text-slate-900">{pagination.total.toLocaleString()}</strong> WooCommerce orders
                            {pagination.lastPage > 1 && (
                                <span className="text-slate-400 ml-1">
                                    (Page {pagination.currentPage} of {pagination.lastPage})
                                </span>
                            )}
                        </div>

                        {pagination.lastPage > 1 && (
                            <div className="flex items-center gap-1.5 flex-wrap justify-center">
                                <button
                                    type="button"
                                    onClick={() => setPage(1)}
                                    disabled={pagination.currentPage <= 1 || loading}
                                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                                >
                                    <ChevronsLeft className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPage(pagination.currentPage - 1)}
                                    disabled={pagination.currentPage <= 1 || loading}
                                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                {getPageNumbers().map((p, idx) =>
                                    p === '...' ? (
                                        <span key={`e-${idx}`} className="px-2 py-1 text-slate-400 font-bold">...</span>
                                    ) : (
                                        <button
                                            key={p}
                                            type="button"
                                            onClick={() => setPage(Number(p))}
                                            disabled={loading}
                                            className={`min-w-[32px] h-8 px-2 rounded-lg font-bold text-xs cursor-pointer ${
                                                Number(p) === pagination.currentPage
                                                    ? 'bg-indigo-600 text-white shadow-xs'
                                                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                                            }`}
                                        >
                                            {p}
                                        </button>
                                    )
                                )}
                                <button
                                    type="button"
                                    onClick={() => setPage(pagination.currentPage + 1)}
                                    disabled={pagination.currentPage >= pagination.lastPage || loading}
                                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPage(pagination.lastPage)}
                                    disabled={pagination.currentPage >= pagination.lastPage || loading}
                                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                                >
                                    <ChevronsRight className="w-4 h-4" />
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* View Legacy Order Modal */}
            <Modal
                isOpen={Boolean(viewOrder)}
                onClose={() => setViewOrder(null)}
                title={`WooCommerce Order — ${viewOrder?.order_number || ''}`}
                maxWidth="md"
            >
                {viewOrder && (
                    <div className="space-y-4 text-xs text-slate-700">
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                            <div className="flex justify-between font-mono font-bold text-slate-900 border-b border-slate-200 pb-2">
                                <span>Order Number:</span>
                                <span>{viewOrder.order_number} (ID #{viewOrder.wc_order_id})</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Source Site:</span>
                                <span className="font-bold text-indigo-700">{viewOrder.source_site}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Order Date:</span>
                                <span className="font-semibold">{viewOrder.ordered_at || '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Customer:</span>
                                <span className="font-bold text-slate-900">{viewOrder.customer_name || '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Phone:</span>
                                <span className="font-mono">{viewOrder.customer_phone || '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Email:</span>
                                <span className="font-mono">{viewOrder.customer_email || '—'}</span>
                            </div>
                            <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                                <span className="text-slate-500">WooCommerce Status:</span>
                                {renderWooStatusBadge(viewOrder.status)}
                            </div>
                        </div>

                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                            <div className="flex items-center justify-between font-bold text-slate-900 border-b border-slate-200 pb-2">
                                <span className="flex items-center gap-1.5">
                                    <BookOpen className="w-4 h-4 text-indigo-600" />
                                    <span>Ordered Items ({viewOrder.items?.length || viewOrder.items_count || 0})</span>
                                </span>
                                <span className="text-[11px] font-normal text-slate-400">Amount</span>
                            </div>
                            <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                {(viewOrder.items || []).map((it, idx) => (
                                    <div key={idx} className="flex justify-between items-center py-2 px-3 bg-white rounded-xl border border-slate-200/70">
                                        <span className="font-bold text-slate-800 pr-2">
                                            {it.name} {it.quantity > 1 ? `× ${it.quantity}` : ''}
                                        </span>
                                        <span className="font-mono font-bold text-slate-900 shrink-0">
                                            {formatBDT(it.total)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-200/70 space-y-1.5">
                            <div className="flex justify-between">
                                <span className="text-slate-500">Subtotal:</span>
                                <span className="font-semibold">{formatBDT(viewOrder.subtotal)}</span>
                            </div>
                            {viewOrder.discount_total > 0 && (
                                <div className="flex justify-between text-emerald-600">
                                    <span>Discount:</span>
                                    <span className="font-semibold">- {formatBDT(viewOrder.discount_total)}</span>
                                </div>
                            )}
                            <div className="flex justify-between font-black text-slate-900 text-sm border-t border-indigo-200/70 pt-2">
                                <span>Total Paid:</span>
                                <span className="text-indigo-700">{formatBDT(viewOrder.total)}</span>
                            </div>
                            <div className="flex justify-between pt-1">
                                <span className="text-slate-500">Payment Gateway:</span>
                                <span className="font-bold">
                                    {formatPaymentMethod(viewOrder.payment_method)}
                                    {viewOrder.payment_method_title ? ` (${viewOrder.payment_method_title})` : ''}
                                </span>
                            </div>
                            {viewOrder.transaction_id && (
                                <div className="flex justify-between">
                                    <span className="text-slate-500">Transaction ID:</span>
                                    <span className="font-mono font-bold text-indigo-700">{viewOrder.transaction_id}</span>
                                </div>
                            )}
                            {viewOrder.coupon_codes && (
                                <div className="flex justify-between">
                                    <span className="text-slate-500">Coupons:</span>
                                    <span className="font-mono font-bold">{viewOrder.coupon_codes}</span>
                                </div>
                            )}
                        </div>

                        <div className="flex justify-end pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setViewOrder(null)}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Import JSON Modal */}
            <Modal
                isOpen={importOpen}
                onClose={() => !importing && setImportOpen(false)}
                title="Import WooCommerce Orders (beta.novonex.tech)"
                maxWidth="md"
            >
                <div className="space-y-4 text-xs text-slate-700">
                    <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-1">
                        <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4 text-emerald-600" />
                            <span>100% Safe for Live Site Users</span>
                        </div>
                        <p className="text-[11px] text-emerald-800 leading-relaxed">
                            Orders are stored inside a separate accounting table (<code className="font-mono">legacy_woo_orders</code>). Existing live students, courses, enrollments, and live orders are never modified, and no SMS or emails are sent. Re-uploading is idempotent (no duplicates).
                        </p>
                    </div>

                    <div className="space-y-2">
                        <label className="block font-bold text-slate-800">
                            Select Exported JSON File (<code className="font-mono">.json</code> or <code className="font-mono">.json.gz</code>)
                        </label>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".json,.gz,application/json,application/gzip"
                            disabled={importing}
                            onChange={handleFileSelected}
                            className="block w-full text-xs text-slate-600 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 border border-slate-200 rounded-xl p-2 bg-slate-50 cursor-pointer disabled:opacity-50"
                        />
                        <p className="text-[11px] text-slate-400">
                            Large files are automatically uploaded in fast 250-order batches so shared hosting limits are never exceeded.
                        </p>
                    </div>

                    {importProgress && (
                        <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl space-y-2">
                            <div className="flex items-center justify-between font-bold text-indigo-900">
                                <span className="flex items-center gap-1.5">
                                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                                    <span>{importProgress.label}</span>
                                </span>
                                <span>
                                    {importProgress.total > 0
                                        ? `${Math.round((importProgress.done / importProgress.total) * 100)}%`
                                        : '0%'}
                                </span>
                            </div>
                            <div className="w-full bg-indigo-200/70 rounded-full h-2 overflow-hidden">
                                <div
                                    className="bg-indigo-600 h-2 rounded-full transition-all duration-200"
                                    style={{
                                        width: `${
                                            importProgress.total > 0
                                                ? Math.min(100, Math.round((importProgress.done / importProgress.total) * 100))
                                                : 10
                                        }%`,
                                    }}
                                />
                            </div>
                        </div>
                    )}

                    <div className="flex justify-end pt-2 border-t border-slate-100">
                        <button
                            type="button"
                            disabled={importing}
                            onClick={() => setImportOpen(false)}
                            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs disabled:opacity-50 cursor-pointer"
                        >
                            Close
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};
