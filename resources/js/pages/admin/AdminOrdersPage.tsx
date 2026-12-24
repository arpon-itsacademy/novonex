import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiClient, formatBDT } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Order } from '../../types';
import {
    Search,
    Eye,
    AlertCircle,
    Edit3,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    ArrowUpDown,
    BookOpen,
    Layers,
    CheckCircle2,
    XCircle,
    Clock,
    Ban,
    RotateCcw,
    Loader2,
    X,
    Tag,
    Gem,
    Sparkles,
    Users,
    Database,
    ShoppingCart
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { LegacyWooOrdersTab } from '../../components/admin/LegacyWooOrdersTab';

type OrderPaymentStatus = 'paid' | 'pending' | 'failed' | 'cancelled' | 'refunded';

interface PaginationMeta {
    currentPage: number;
    lastPage: number;
    total: number;
    perPage: number;
    from: number;
    to: number;
}

export const AdminOrdersPage: React.FC = () => {
    const { user } = useAuth();
    const isAdmin = user?.role === 'admin';
    const [searchParams, setSearchParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState<'live' | 'legacy'>(
        isAdmin && searchParams.get('tab') === 'legacy' ? 'legacy' : 'live'
    );
    const [legacyOrderCount, setLegacyOrderCount] = useState<number | null>(null);
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);

    const [search, setSearch] = useState(searchParams.get('search') || '');
    const [debouncedSearch, setDebouncedSearch] = useState(search);
    const [statusFilter, setStatusFilter] = useState(searchParams.get('payment_status') || '');
    const [sort, setSort] = useState(searchParams.get('sort') || 'latest');
    const [perPage, setPerPage] = useState(parseInt(searchParams.get('per_page') || '15', 10));
    const [page, setPage] = useState(parseInt(searchParams.get('page') || '1', 10));

    const [pagination, setPagination] = useState<PaginationMeta>({
        currentPage: 1,
        lastPage: 1,
        total: 0,
        perPage: 15,
        from: 0,
        to: 0,
    });

    // View Modal
    const [viewOrder, setViewOrder] = useState<Order | null>(null);
    const [processingId, setProcessingId] = useState<number | null>(null);

    // Edit Status Modal
    const [editingOrder, setEditingOrder] = useState<Order | null>(null);
    const [newStatus, setNewStatus] = useState<OrderPaymentStatus>('paid');
    const [statusReason, setStatusReason] = useState<string>('');

    // Bulk Selection & Bulk Action State
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const selectAllRef = useRef<HTMLInputElement>(null);
    const [bulkModalStatus, setBulkModalStatus] = useState<OrderPaymentStatus | null>(null);
    const [bulkReason, setBulkReason] = useState<string>('');
    const [bulkProcessing, setBulkProcessing] = useState<boolean>(false);
    const [bulkFeedback, setBulkFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

    // Debounce search input
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search);
            setPage(1);
        }, 350);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        if (!isAdmin) {
            if (activeTab === 'legacy') {
                setActiveTab('live');
            }
            return;
        }
        apiClient.get('/admin/legacy-orders/summary')
            .then(({ data }) => {
                if (typeof data?.total_orders === 'number') {
                    setLegacyOrderCount(data.total_orders);
                }
            })
            .catch(() => {});
    }, [isAdmin]);

    useEffect(() => {
        if (activeTab !== 'live') return;
        setSelectedIds([]);
        fetchOrders();
    }, [activeTab, debouncedSearch, statusFilter, sort, perPage, page]);

    const switchTab = (tab: 'live' | 'legacy') => {
        setActiveTab(tab);
        const nextParams = new URLSearchParams(searchParams);
        if (tab === 'legacy') {
            nextParams.set('tab', 'legacy');
        } else {
            nextParams.delete('tab');
        }
        setSearchParams(nextParams, { replace: true });
    };

    const visibleIds = orders.map((o) => o.id);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    const someVisibleSelected = visibleIds.some((id) => selectedIds.includes(id));

    useEffect(() => {
        if (selectAllRef.current) {
            selectAllRef.current.indeterminate = someVisibleSelected && !allVisibleSelected;
        }
    }, [someVisibleSelected, allVisibleSelected]);

    const toggleSelectAll = () => {
        if (allVisibleSelected) {
            setSelectedIds([]);
        } else {
            setSelectedIds(visibleIds);
        }
    };

    const toggleSelectOrder = (orderId: number) => {
        setSelectedIds((prev) =>
            prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
        );
    };

    const openBulkActionModal = (targetStatus: OrderPaymentStatus) => {
        if (selectedIds.length === 0) return;
        setBulkModalStatus(targetStatus);
        setBulkReason('');
    };

    const handleConfirmBulkAction = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!bulkModalStatus || selectedIds.length === 0) return;

        setBulkProcessing(true);
        setBulkFeedback(null);
        try {
            const { data } = await apiClient.post('/admin/orders/bulk-status', {
                order_ids: selectedIds,
                payment_status: bulkModalStatus,
                reason: bulkReason.trim() || null,
            });

            setBulkModalStatus(null);
            setSelectedIds([]);
            setBulkFeedback({
                type: 'success',
                message: data.message || 'Selected orders updated successfully.',
            });
            await fetchOrders();
        } catch (err: any) {
            setBulkFeedback({
                type: 'error',
                message: err.response?.data?.message || 'Failed to update selected orders.',
            });
        } finally {
            setBulkProcessing(false);
        }
    };

    const selectedApprovedCount = orders.filter(
        (o) => selectedIds.includes(o.id) && o.payment_status === 'paid'
    ).length;

    const getStatusMeta = (status: OrderPaymentStatus) => {
        switch (status) {
            case 'paid':
                return {
                    label: 'Approve (Active Access)',
                    shortLabel: 'Approve',
                    btnClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
                    description: 'Confirms payment and activates student course access for all selected orders.',
                };
            case 'failed':
                return {
                    label: 'Not Approve / Reject',
                    shortLabel: 'Reject',
                    btnClass: 'bg-rose-600 hover:bg-rose-700 text-white',
                    description: 'Marks selected orders as rejected and revokes student course access immediately.',
                };
            case 'pending':
                return {
                    label: 'Set to Pending',
                    shortLabel: 'Pending',
                    btnClass: 'bg-amber-500 hover:bg-amber-600 text-white',
                    description: 'Sets selected orders back to pending verification and revokes course access until approved.',
                };
            case 'cancelled':
                return {
                    label: 'Mark as Cancelled',
                    shortLabel: 'Cancel',
                    btnClass: 'bg-slate-700 hover:bg-slate-800 text-white',
                    description: 'Cancels selected orders and revokes student course access immediately.',
                };
            case 'refunded':
                return {
                    label: 'Mark as Refunded',
                    shortLabel: 'Refund',
                    btnClass: 'bg-purple-600 hover:bg-purple-700 text-white',
                    description: 'Marks selected orders as refunded and revokes student course access immediately.',
                };
        }
    };

    const fetchOrders = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
            if (statusFilter) params.append('payment_status', statusFilter);
            if (sort && sort !== 'latest') params.append('sort', sort);
            if (perPage !== 15) params.append('per_page', String(perPage));
            if (page > 1) params.append('page', String(page));

            setSearchParams(params, { replace: true });

            const { data } = await apiClient.get(`/admin/orders?${params.toString()}`);
            if (data && Array.isArray(data.data)) {
                setOrders(data.data);
                setPagination({
                    currentPage: data.current_page || 1,
                    lastPage: data.last_page || 1,
                    total: data.total ?? data.data.length,
                    perPage: data.per_page || perPage,
                    from: data.from ?? (data.data.length > 0 ? 1 : 0),
                    to: data.to ?? data.data.length,
                });
            } else if (Array.isArray(data)) {
                setOrders(data);
                setPagination({
                    currentPage: 1,
                    lastPage: 1,
                    total: data.length,
                    perPage: data.length,
                    from: data.length > 0 ? 1 : 0,
                    to: data.length,
                });
            }
        } catch {
            // handle error
        } finally {
            setLoading(false);
        }
    };

    const handlePageChange = (newPage: number) => {
        if (newPage < 1 || (pagination.lastPage > 0 && newPage > pagination.lastPage)) return;
        setPage(newPage);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const openEditModal = (order: Order) => {
        if (!isAdmin) return;
        setEditingOrder(order);
        setNewStatus((order.payment_status as any) || 'pending');
        setStatusReason(order.notes || '');
    };

    const handleUpdateStatus = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingOrder) return;

        if (newStatus === editingOrder.payment_status) {
            setEditingOrder(null);
            return;
        }

        if (editingOrder.payment_status === 'paid' && newStatus !== 'paid') {
            const labelMap: Record<OrderPaymentStatus, string> = {
                paid: 'APPROVED',
                failed: 'REJECTED',
                pending: 'PENDING',
                cancelled: 'CANCELLED',
                refunded: 'REFUNDED',
            };
            const label = labelMap[newStatus] || newStatus.toUpperCase();
            const confirmed = window.confirm(
                `⚠️ Attention: Changing status from APPROVED to ${label} will IMMEDIATELY REVOKE the student's course access.\n\nAre you sure you want to proceed?`
            );
            if (!confirmed) return;
        }

        setProcessingId(editingOrder.id);
        try {
            const { data } = await apiClient.post(`/admin/orders/${editingOrder.id}/status`, {
                payment_status: newStatus,
                reason: statusReason
            });
            setOrders(prev => prev.map(o => o.id === editingOrder.id ? data.order : o));
            if (viewOrder && viewOrder.id === editingOrder.id) {
                setViewOrder(data.order);
            }
            setEditingOrder(null);
            alert(data.message || 'Order status updated successfully.');
        } catch (err: any) {
            alert(err.response?.data?.message || 'Failed to update order status.');
        } finally {
            setProcessingId(null);
        }
    };

    const renderStatusBadge = (status: string) => {
        if (status === 'paid') {
            return (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 inline-flex items-center gap-1.5 select-none">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    <span>Approved</span>
                </span>
            );
        }
        if (status === 'pending') {
            return (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 inline-flex items-center gap-1.5 select-none">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                    <span>Pending</span>
                </span>
            );
        }
        if (status === 'cancelled') {
            return (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 inline-flex items-center gap-1.5 select-none">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-500"></span>
                    <span>Cancelled</span>
                </span>
            );
        }
        if (status === 'refunded') {
            return (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 inline-flex items-center gap-1.5 select-none">
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
                    <span>Refunded</span>
                </span>
            );
        }
        return (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 inline-flex items-center gap-1.5 select-none">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                <span>Rejected</span>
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

    return (
        <div className="space-y-6 max-w-7xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-black text-slate-900 tracking-tight">Orders &amp; Payments Management</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Manage live site payments and review archived WooCommerce orders from beta.novonex.tech
                    </p>
                </div>

                {/* Source Tabs (Legacy WooCommerce Revenue tab strictly Admin-only) */}
                {isAdmin && (
                    <div className="inline-flex items-center p-1 bg-slate-100 rounded-2xl border border-slate-200/80 self-start">
                        <button
                            type="button"
                            onClick={() => switchTab('live')}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                activeTab === 'live'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <ShoppingCart className="w-3.5 h-3.5 text-sky-600" />
                            <span>Live Orders</span>
                            <span className="px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-700 text-[10px] font-black">
                                {pagination.total}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => switchTab('legacy')}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                activeTab === 'legacy'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <Database className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Old Site (WooCommerce)</span>
                            {legacyOrderCount !== null && (
                                <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-black">
                                    {legacyOrderCount.toLocaleString()}
                                </span>
                            )}
                        </button>
                    </div>
                )}
            </div>

            {isAdmin && activeTab === 'legacy' ? (
                <LegacyWooOrdersTab
                    onSummaryLoaded={(s) => setLegacyOrderCount(s.total_orders)}
                />
            ) : (
                <>

            {/* Filter & Controls Bar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col lg:flex-row items-center justify-between gap-4">
                <div className="relative w-full lg:max-w-md">
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search order number, student, phone, coupon, or course..."
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                    />
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                </div>

                <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                    {/* Status Filter */}
                    <select
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value);
                            setPage(1);
                        }}
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
                    >
                        <option value="">All Statuses</option>
                        <option value="pending">Pending</option>
                        <option value="paid">Approved</option>
                        <option value="failed">Rejected</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="refunded">Refunded</option>
                    </select>

                    {/* Sort Order */}
                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                        <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <select
                            value={sort}
                            onChange={(e) => {
                                setSort(e.target.value);
                                setPage(1);
                            }}
                            className="bg-transparent text-xs sm:text-sm font-semibold text-slate-700 focus:outline-hidden cursor-pointer"
                            title="Sort Order"
                        >
                            <option value="latest">Newest First</option>
                            <option value="oldest">Oldest First (From Beginning)</option>
                        </select>
                    </div>

                    {/* Per Page */}
                    <select
                        value={perPage}
                        onChange={(e) => {
                            setPerPage(Number(e.target.value));
                            setPage(1);
                        }}
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
                        title="Items per page"
                    >
                        <option value={15}>15 per page</option>
                        <option value={30}>30 per page</option>
                        <option value={50}>50 per page</option>
                        <option value={100}>100 per page</option>
                    </select>
                </div>
            </div>

            {/* Bulk Feedback Alert */}
            {bulkFeedback && (
                <div
                    className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 ${
                        bulkFeedback.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                >
                    <div className="flex items-center gap-2">
                        {bulkFeedback.type === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                        <span>{bulkFeedback.message}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setBulkFeedback(null)}
                        className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {/* Bulk Actions Bar (Admin only) */}
            {isAdmin && selectedIds.length > 0 && (
                <div className="bg-slate-900 text-white p-3.5 sm:px-5 rounded-2xl shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span className="px-2.5 py-1 rounded-lg bg-sky-500 text-white text-xs font-black tabular-nums">
                            {selectedIds.length} Selected
                        </span>
                        <button
                            type="button"
                            onClick={() => setSelectedIds([])}
                            className="text-xs font-semibold text-slate-300 hover:text-white underline cursor-pointer"
                        >
                            Clear Selection
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => openBulkActionModal('paid')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
                        >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => openBulkActionModal('failed')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
                        >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Not Approve</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => openBulkActionModal('pending')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
                        >
                            <Clock className="w-3.5 h-3.5" />
                            <span>Pending</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => openBulkActionModal('cancelled')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-700 hover:bg-slate-600 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
                        >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Cancelled</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => openBulkActionModal('refunded')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Refunded</span>
                        </button>
                    </div>
                </div>
            )}

            {/* Orders Table */}
            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-100">
                            <tr>
                                {isAdmin && (
                                    <th className="py-4 pl-6 pr-2 w-10">
                                        <input
                                            ref={selectAllRef}
                                            type="checkbox"
                                            checked={allVisibleSelected}
                                            onChange={toggleSelectAll}
                                            disabled={orders.length === 0}
                                            aria-label="Select all orders on this page"
                                            className="w-4 h-4 rounded-sm border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer disabled:opacity-40"
                                        />
                                    </th>
                                )}
                                <th className="py-4 px-4">Order Number</th>
                                <th className="py-4 px-4">Student</th>
                                <th className="py-4 px-4">Courses / Items</th>
                                <th className="py-4 px-4">Amount</th>
                                <th className="py-4 px-4">Method & TrxID</th>
                                <th className="py-4 px-4">Status</th>
                                <th className="py-4 px-6 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                            {loading ? (
                                <tr>
                                    <td colSpan={isAdmin ? 8 : 7} className="py-12 text-center text-slate-400">
                                        Loading orders...
                                    </td>
                                </tr>
                            ) : orders.length === 0 ? (
                                <tr>
                                    <td colSpan={isAdmin ? 8 : 7} className="py-12 text-center text-slate-400">
                                        No orders found.
                                    </td>
                                </tr>
                            ) : (
                                orders.map((order) => {
                                    const payment = order.latest_payment;
                                    const hasMultipleItems = Boolean(order.items && order.items.length > 1);
                                    const isSelected = isAdmin && selectedIds.includes(order.id);

                                    return (
                                        <tr
                                            key={order.id}
                                            className={`transition-colors ${
                                                isSelected ? 'bg-sky-50/70 hover:bg-sky-50' : 'hover:bg-slate-50/60'
                                            }`}
                                        >
                                            {isAdmin && (
                                                <td className="py-4 pl-6 pr-2">
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() => toggleSelectOrder(order.id)}
                                                        aria-label={`Select order ${order.order_number}`}
                                                        className="w-4 h-4 rounded-sm border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                                                    />
                                                </td>
                                            )}
                                            <td className="py-4 px-4 font-mono font-bold text-slate-900">
                                                {order.order_number}
                                            </td>

                                            <td className="py-4 px-4">
                                                <div className="font-bold text-slate-900">{order.user?.name}</div>
                                                <div className="text-[11px] text-slate-400 font-mono">{order.user?.phone}</div>
                                            </td>

                                            {/* Course / Items purchased */}
                                            <td className="py-4 px-4 max-w-[240px]">
                                                {hasMultipleItems ? (
                                                    <div className="space-y-1">
                                                        <div
                                                            className="font-bold text-slate-900 truncate"
                                                            title={order.items!.map(i => i.course?.title || `Course #${i.course_id}`).join(', ')}
                                                        >
                                                            {order.items![0]?.course?.title || order.course?.title}
                                                        </div>
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 font-bold text-[10px] border border-sky-200/60 shadow-2xs">
                                                                <Layers className="w-3 h-3 text-sky-500" />
                                                                <span>+{order.items!.length - 1} more ({order.items!.length} courses)</span>
                                                            </span>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div
                                                        className="truncate font-bold text-slate-900"
                                                        title={order.course?.title || order.items?.[0]?.course?.title || 'Unknown Course'}
                                                    >
                                                        {order.course?.title || order.items?.[0]?.course?.title || 'Unknown Course'}
                                                    </div>
                                                )}
                                            </td>

                                            <td className="py-4 px-4">
                                                <div className="font-bold text-slate-900">{formatBDT(order.final_amount)}</div>
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {order.coupon_code && (
                                                        <span
                                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 font-mono text-[10px] font-bold"
                                                            title={`Coupon ${order.coupon_code} (-${formatBDT(order.coupon_discount || 0)})`}
                                                        >
                                                            <Tag className="w-2.5 h-2.5 shrink-0" />
                                                            <span>{order.coupon_code}</span>
                                                            {(order.coupon_discount || 0) > 0 && (
                                                                <span className="font-sans">(-{formatBDT(order.coupon_discount || 0)})</span>
                                                            )}
                                                        </span>
                                                    )}
                                                    {((order.points_redeemed || 0) > 0 || (order.points_discount || 0) > 0) && (
                                                        <span
                                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80 text-[10px] font-bold"
                                                            title={`Reward Points Redeemed: ${order.points_redeemed || 0} pts (-${formatBDT(order.points_discount || 0)})`}
                                                        >
                                                            <Gem className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                                                            <span>{order.points_redeemed || 0} pts</span>
                                                            {(order.points_discount || 0) > 0 && (
                                                                <span>(-{formatBDT(order.points_discount || 0)})</span>
                                                            )}
                                                        </span>
                                                    )}
                                                    {order.affiliate_code && (order.affiliate_discount || 0) > 0 && (
                                                        <span
                                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/80 font-mono text-[10px] font-bold"
                                                            title={`Referral Code: ${order.affiliate_code} (-${formatBDT(order.affiliate_discount || 0)})`}
                                                        >
                                                            <Users className="w-2.5 h-2.5 shrink-0" />
                                                            <span>{order.affiliate_code} (-{formatBDT(order.affiliate_discount || 0)})</span>
                                                        </span>
                                                    )}
                                                    {(order.dynamic_offer_discount || 0) > 0 && (
                                                        <span
                                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200/80 text-[10px] font-bold"
                                                            title={`Offer: ${order.dynamic_offer_title || 'Dynamic Offer'} (-${formatBDT(order.dynamic_offer_discount || 0)})`}
                                                        >
                                                            <Sparkles className="w-2.5 h-2.5 shrink-0" />
                                                            <span>Offer (-{formatBDT(order.dynamic_offer_discount || 0)})</span>
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="py-4 px-4">
                                                <div className="font-semibold text-slate-800 uppercase text-[11px]">
                                                    {order.payment_method.replace('manual_', '')}
                                                </div>
                                                <div className="font-mono text-[10px] text-sky-600 font-bold">
                                                    {payment?.transaction_ref || 'N/A'}
                                                </div>
                                            </td>

                                            {/* Read-only Status badge */}
                                            <td className="py-4 px-4">
                                                {renderStatusBadge(order.payment_status)}
                                            </td>

                                            {/* Actions column: View and Edit only */}
                                            <td className="py-4 px-6 text-right">
                                                <div className="inline-flex items-center justify-end gap-2">
                                                    <button
                                                        onClick={() => setViewOrder(order)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg text-xs transition-colors cursor-pointer"
                                                        title="View Details"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                        <span>View</span>
                                                    </button>

                                                    {isAdmin && (
                                                        <button
                                                            onClick={() => openEditModal(order)}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold rounded-lg text-xs transition-colors cursor-pointer"
                                                            title="Edit Order Status"
                                                        >
                                                            <Edit3 className="w-3.5 h-3.5" />
                                                            <span>Edit</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Bar */}
                {pagination.total > 0 && (
                    <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-600">
                        <div className="flex items-center gap-2">
                            <span>
                                Showing <strong className="text-slate-900 font-semibold">{pagination.from || 0}</strong> to{' '}
                                <strong className="text-slate-900 font-semibold">{pagination.to || 0}</strong> of{' '}
                                <strong className="text-slate-900 font-semibold">{pagination.total}</strong> orders
                                {pagination.lastPage > 1 && (
                                    <span className="text-slate-400 ml-1">
                                        (Page {pagination.currentPage} of {pagination.lastPage})
                                    </span>
                                )}
                            </span>
                        </div>

                        {pagination.lastPage > 1 && (
                            <div className="flex items-center gap-1.5 flex-wrap justify-center">
                                {/* First Page button (Ekdom Prothom Theke) */}
                                <button
                                    onClick={() => handlePageChange(1)}
                                    disabled={pagination.currentPage <= 1 || loading}
                                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                    title="First Page (প্রথম পেইজ)"
                                >
                                    <ChevronsLeft className="w-4 h-4" />
                                </button>

                                {/* Prev Page button */}
                                <button
                                    onClick={() => handlePageChange(pagination.currentPage - 1)}
                                    disabled={pagination.currentPage <= 1 || loading}
                                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                    title="Previous Page (পূর্ববর্তী পেইজ)"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>

                                {/* Page numbers */}
                                {getPageNumbers().map((p, idx) => {
                                    if (p === '...') {
                                        return (
                                            <span key={`ellipsis-${idx}`} className="px-2 py-1 text-slate-400 font-bold select-none">
                                                ...
                                            </span>
                                        );
                                    }
                                    const pageNum = Number(p);
                                    const isActive = pageNum === pagination.currentPage;
                                    return (
                                        <button
                                            key={pageNum}
                                            onClick={() => handlePageChange(pageNum)}
                                            disabled={loading}
                                            className={`min-w-[32px] h-8 px-2 rounded-lg font-bold text-xs transition-colors cursor-pointer ${
                                                isActive
                                                    ? 'bg-sky-600 text-white shadow-xs'
                                                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                                            }`}
                                        >
                                            {pageNum}
                                        </button>
                                    );
                                })}

                                {/* Next Page button */}
                                <button
                                    onClick={() => handlePageChange(pagination.currentPage + 1)}
                                    disabled={pagination.currentPage >= pagination.lastPage || loading}
                                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                    title="Next Page (পরবর্তী পেইজ)"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>

                                {/* Last Page button */}
                                <button
                                    onClick={() => handlePageChange(pagination.lastPage)}
                                    disabled={pagination.currentPage >= pagination.lastPage || loading}
                                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                    title="Last Page (শেষ পেইজ)"
                                >
                                    <ChevronsRight className="w-4 h-4" />
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* View Order Modal */}
            <Modal
                isOpen={Boolean(viewOrder)}
                onClose={() => setViewOrder(null)}
                title="Order Details"
                maxWidth="md"
            >
                {viewOrder && (
                    <div className="space-y-4 text-xs text-slate-700">
                        {/* Basic Info */}
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                            <div className="flex justify-between font-mono font-bold text-slate-900 border-b border-slate-200 pb-2">
                                <span>Order Number:</span>
                                <span>{viewOrder.order_number}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Student:</span>
                                <span className="font-bold text-slate-800">{viewOrder.user?.name}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Phone Number:</span>
                                <span className="font-mono">{viewOrder.user?.phone}</span>
                            </div>
                            <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                                <span className="text-slate-500">Status:</span>
                                {renderStatusBadge(viewOrder.payment_status)}
                            </div>
                        </div>

                        {/* Purchased Courses / Items Breakdown */}
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
                            <div className="flex items-center justify-between font-bold text-slate-900 border-b border-slate-200/80 pb-2">
                                <span className="flex items-center gap-1.5 text-xs text-slate-900 font-bold">
                                    <BookOpen className="w-4 h-4 text-sky-600" />
                                    <span>Purchased Courses ({viewOrder.items && viewOrder.items.length > 0 ? viewOrder.items.length : 1})</span>
                                </span>
                                <span className="text-[11px] font-mono text-slate-400 font-normal">
                                    {viewOrder.items && viewOrder.items.length > 1 ? 'Net Share (Ratio)' : 'Price / Net'}
                                </span>
                            </div>
                            <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                                {viewOrder.items && viewOrder.items.length > 0 ? (
                                    viewOrder.items.map((item, idx) => {
                                        const itemPrice = Number(item.price || item.course?.price || 0);
                                        const hasAlloc = typeof item.allocated_net_price === 'number';
                                        const netShare = hasAlloc ? item.allocated_net_price! : itemPrice;
                                        const showDiscounted = hasAlloc && Math.abs(netShare - itemPrice) > 0.009;
                                        return (
                                            <div key={item.id || idx} className="flex justify-between items-center py-2 px-3 bg-white rounded-xl border border-slate-200/70 shadow-2xs gap-2">
                                                <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                                    <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                                                        {idx + 1}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-slate-800 text-xs truncate">
                                                            {item.course?.title || `Course #${item.course_id}`}
                                                        </div>
                                                        {viewOrder.items!.length > 1 && typeof item.allocation_ratio === 'number' && (
                                                            <div className="text-[10px] text-slate-400 font-semibold">
                                                                Share: {item.allocation_ratio}% of course net
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <div className="font-mono font-bold text-sky-700 text-xs">
                                                        {formatBDT(netShare)}
                                                    </div>
                                                    {showDiscounted && (
                                                        <div className="font-mono text-[10px] text-slate-400 line-through">
                                                            {formatBDT(itemPrice)}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="flex justify-between items-center py-2 px-3 bg-white rounded-xl border border-slate-200/70 shadow-2xs">
                                        <span className="font-bold text-slate-800 text-xs">
                                            {viewOrder.course?.title || 'Unknown Course'}
                                        </span>
                                        <span className="font-mono font-bold text-slate-900 text-xs">
                                            {formatBDT(viewOrder.final_amount)}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Payment & Discount Breakdown */}
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                            <h4 className="font-bold text-slate-900 uppercase text-[11px] border-b border-slate-200/80 pb-1.5">
                                Price &amp; Discount Breakdown
                            </h4>

                            <div className="flex justify-between">
                                <span className="text-slate-500">Regular Price:</span>
                                <span className="font-semibold text-slate-800">{formatBDT(viewOrder.original_price)}</span>
                            </div>

                            {(viewOrder.discount_amount || 0) > 0 && (
                                <div className="flex justify-between text-emerald-600">
                                    <span>Course Sale Discount:</span>
                                    <span className="font-semibold">- {formatBDT(viewOrder.discount_amount)}</span>
                                </div>
                            )}

                            {(viewOrder.coupon_code || (viewOrder.coupon_discount || 0) > 0) && (
                                <div className="flex justify-between items-center text-indigo-700 bg-indigo-50/80 border border-indigo-200/70 rounded-xl px-2.5 py-1.5">
                                    <span className="flex items-center gap-1.5 font-bold">
                                        <Tag className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                        <span>Coupon Used:</span>
                                        {viewOrder.coupon_code && (
                                            <span className="font-mono px-1.5 py-0.5 rounded bg-white border border-indigo-200 text-indigo-800 text-[11px]">
                                                {viewOrder.coupon_code}
                                            </span>
                                        )}
                                    </span>
                                    <span className="font-bold">- {formatBDT(viewOrder.coupon_discount || 0)}</span>
                                </div>
                            )}

                            {((viewOrder.points_redeemed || 0) > 0 || (viewOrder.points_discount || 0) > 0) && (
                                <div className="flex justify-between items-center text-amber-800 bg-amber-50/90 border border-amber-200/80 rounded-xl px-2.5 py-1.5">
                                    <span className="flex items-center gap-1.5 font-bold">
                                        <Gem className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                        <span>Reward Points Used:</span>
                                        <span className="px-1.5 py-0.5 rounded bg-white border border-amber-200 text-amber-800 text-[11px]">
                                            {viewOrder.points_redeemed || 0} pts
                                        </span>
                                    </span>
                                    <span className="font-bold">- {formatBDT(viewOrder.points_discount || 0)}</span>
                                </div>
                            )}

                            {(viewOrder.affiliate_code || (viewOrder.affiliate_discount || 0) > 0) && (
                                <div className="flex justify-between items-center text-sky-800 bg-sky-50/80 border border-sky-200/70 rounded-xl px-2.5 py-1.5">
                                    <span className="flex items-center gap-1.5 font-bold">
                                        <Users className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                        <span>Referral Code:</span>
                                        {viewOrder.affiliate_code && (
                                            <span className="font-mono px-1.5 py-0.5 rounded bg-white border border-sky-200 text-sky-800 text-[11px]">
                                                {viewOrder.affiliate_code}
                                            </span>
                                        )}
                                    </span>
                                    <span className="font-bold">- {formatBDT(viewOrder.affiliate_discount || 0)}</span>
                                </div>
                            )}

                            {(viewOrder.dynamic_offer_title || (viewOrder.dynamic_offer_discount || 0) > 0) && (
                                <div className="flex justify-between items-center text-purple-800 bg-purple-50/80 border border-purple-200/70 rounded-xl px-2.5 py-1.5">
                                    <span className="flex items-center gap-1.5 font-bold min-w-0 pr-2">
                                        <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                                        <span className="truncate">Offer: {viewOrder.dynamic_offer_title || 'Dynamic Offer'}</span>
                                    </span>
                                    <span className="font-bold shrink-0">- {formatBDT(viewOrder.dynamic_offer_discount || 0)}</span>
                                </div>
                            )}

                            {(viewOrder.nexpilot_price || 0) > 0 && (
                                <div className="flex justify-between text-slate-700">
                                    <span>NexPilot AI Add-on:</span>
                                    <span className="font-semibold">+ {formatBDT(viewOrder.nexpilot_price || 0)}</span>
                                </div>
                            )}

                            {!viewOrder.coupon_code &&
                                !(viewOrder.coupon_discount || 0) &&
                                !(viewOrder.points_redeemed || 0) &&
                                !(viewOrder.points_discount || 0) &&
                                !viewOrder.affiliate_code &&
                                !(viewOrder.dynamic_offer_discount || 0) && (
                                    <div className="text-[11px] text-slate-400 italic">
                                        No coupon, reward points, or promo discount applied.
                                    </div>
                                )}

                            <div className="flex justify-between font-bold text-slate-900 text-sm border-t border-slate-200 pt-2">
                                <span>Final Payable:</span>
                                <span className="text-sky-600">{formatBDT(viewOrder.final_amount)}</span>
                            </div>
                        </div>

                        {/* Trx Info */}
                        <div className="p-4 bg-sky-50/50 rounded-2xl border border-sky-200 space-y-2">
                            <h4 className="font-bold text-sky-950 uppercase text-[11px]">Payment Transaction Details</h4>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Method:</span>
                                <span className="font-bold uppercase">{viewOrder.payment_method.replace('manual_', '')}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Sender Phone:</span>
                                <span className="font-mono font-bold text-slate-800">{viewOrder.latest_payment?.sender_phone || 'N/A'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Transaction ID:</span>
                                <span className="font-mono font-bold text-sky-700 text-sm">{viewOrder.latest_payment?.transaction_ref || 'N/A'}</span>
                            </div>
                            {viewOrder.notes && (
                                <div className="border-t border-sky-200/60 pt-2 text-[11px]">
                                    <span className="text-slate-500">Admin Notes: </span>
                                    <span className="text-slate-700">{viewOrder.notes}</span>
                                </div>
                            )}
                        </div>

                        {/* Modal Footer with Edit Status */}
                        <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200">
                            <button
                                type="button"
                                onClick={() => setViewOrder(null)}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                            >
                                Close
                            </button>
                            {isAdmin && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const target = viewOrder;
                                        setViewOrder(null);
                                        openEditModal(target);
                                    }}
                                    className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Edit Status</span>
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            {/* Edit Order Status Modal (Admin only) */}
            {isAdmin && (
            <Modal
                isOpen={Boolean(editingOrder)}
                onClose={() => setEditingOrder(null)}
                title={`Edit Order Status - #${editingOrder?.order_number}`}
                maxWidth="md"
            >
                {editingOrder && (
                    <form onSubmit={handleUpdateStatus} className="space-y-4 text-xs text-slate-700">
                        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                            <div className="flex justify-between font-bold text-slate-900">
                                <span>Student: {editingOrder.user?.name}</span>
                                <span className="text-sky-600">{formatBDT(editingOrder.final_amount)}</span>
                            </div>

                            {/* Multi-course breakdown in Edit Modal */}
                            <div className="text-[11px] text-slate-600">
                                {editingOrder.items && editingOrder.items.length > 1 ? (
                                    <div className="space-y-1">
                                        <span className="text-slate-500 font-medium">Courses ({editingOrder.items.length}):</span>
                                        <div className="space-y-0.5 max-h-24 overflow-y-auto pl-1">
                                            {editingOrder.items.map((it, idx) => (
                                                <div key={it.id || idx} className="font-semibold text-slate-800 truncate">
                                                    • {it.course?.title || `Course #${it.course_id}`}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div>
                                        <span className="text-slate-500">Course: </span>
                                        <strong className="text-slate-800 font-bold">
                                            {editingOrder.course?.title || editingOrder.items?.[0]?.course?.title || 'Course Package'}
                                        </strong>
                                    </div>
                                )}
                            </div>

                            <div className="text-[11px] text-slate-600 flex items-center gap-1.5 pt-1.5 border-t border-slate-200">
                                <span>Current Status:</span>
                                {renderStatusBadge(editingOrder.payment_status)}
                            </div>

                            {(editingOrder.coupon_code || (editingOrder.points_redeemed || 0) > 0 || (editingOrder.affiliate_discount || 0) > 0 || (editingOrder.dynamic_offer_discount || 0) > 0) && (
                                <div className="flex flex-wrap gap-1.5 pt-1.5 border-t border-slate-200">
                                    {editingOrder.coupon_code && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] font-bold">
                                            <Tag className="w-3 h-3" />
                                            <span>Coupon: {editingOrder.coupon_code} (-{formatBDT(editingOrder.coupon_discount || 0)})</span>
                                        </span>
                                    )}
                                    {(editingOrder.points_redeemed || 0) > 0 && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                            <Gem className="w-3 h-3 text-amber-600" />
                                            <span>Points: {editingOrder.points_redeemed} pts (-{formatBDT(editingOrder.points_discount || 0)})</span>
                                        </span>
                                    )}
                                    {editingOrder.affiliate_code && (editingOrder.affiliate_discount || 0) > 0 && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 font-mono text-[10px] font-bold">
                                            <Users className="w-3 h-3" />
                                            <span>Ref: {editingOrder.affiliate_code} (-{formatBDT(editingOrder.affiliate_discount || 0)})</span>
                                        </span>
                                    )}
                                    {(editingOrder.dynamic_offer_discount || 0) > 0 && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
                                            <Sparkles className="w-3 h-3" />
                                            <span>{editingOrder.dynamic_offer_title || 'Offer'} (-{formatBDT(editingOrder.dynamic_offer_discount || 0)})</span>
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>

                        <div>
                            <label className="block font-bold text-slate-800 mb-2">Select New Status</label>
                            <div className="space-y-2">
                                <label
                                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                                        newStatus === 'paid'
                                            ? 'border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500'
                                            : 'border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="order_status"
                                        value="paid"
                                        checked={newStatus === 'paid'}
                                        onChange={() => setNewStatus('paid')}
                                        className="mt-0.5 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                    />
                                    <div>
                                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                                            <span>Approved (Active Course Access)</span>
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">
                                            Confirms payment and activates/restores course enrollment for all courses in this order.
                                        </div>
                                    </div>
                                </label>

                                <label
                                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                                        newStatus === 'failed'
                                            ? 'border-rose-500 bg-rose-50/50 ring-1 ring-rose-500'
                                            : 'border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="order_status"
                                        value="failed"
                                        checked={newStatus === 'failed'}
                                        onChange={() => setNewStatus('failed')}
                                        className="mt-0.5 text-rose-600 focus:ring-rose-500 cursor-pointer"
                                    />
                                    <div>
                                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                                            <span>Rejected (Revoke Course Access)</span>
                                        </div>
                                        <div className="text-[11px] text-rose-600 font-semibold mt-0.5">
                                            Immediately revokes the student's access to all courses in this order.
                                        </div>
                                    </div>
                                </label>

                                <label
                                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                                        newStatus === 'pending'
                                            ? 'border-amber-500 bg-amber-50/50 ring-1 ring-amber-500'
                                            : 'border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="order_status"
                                        value="pending"
                                        checked={newStatus === 'pending'}
                                        onChange={() => setNewStatus('pending')}
                                        className="mt-0.5 text-amber-600 focus:ring-amber-500 cursor-pointer"
                                    />
                                    <div>
                                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                                            <span>Pending</span>
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">
                                            Sets order to pending. Student course access is revoked until approved.
                                        </div>
                                    </div>
                                </label>

                                <label
                                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                                        newStatus === 'cancelled'
                                            ? 'border-slate-600 bg-slate-100/70 ring-1 ring-slate-600'
                                            : 'border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="order_status"
                                        value="cancelled"
                                        checked={newStatus === 'cancelled'}
                                        onChange={() => setNewStatus('cancelled')}
                                        className="mt-0.5 text-slate-700 focus:ring-slate-600 cursor-pointer"
                                    />
                                    <div>
                                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-slate-500"></span>
                                            <span>Cancelled (Revoke Course Access)</span>
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">
                                            Cancels this order and immediately revokes the student's course access.
                                        </div>
                                    </div>
                                </label>

                                <label
                                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                                        newStatus === 'refunded'
                                            ? 'border-purple-500 bg-purple-50/60 ring-1 ring-purple-500'
                                            : 'border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="order_status"
                                        value="refunded"
                                        checked={newStatus === 'refunded'}
                                        onChange={() => setNewStatus('refunded')}
                                        className="mt-0.5 text-purple-600 focus:ring-purple-500 cursor-pointer"
                                    />
                                    <div>
                                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                                            <span>Refunded (Revoke Course Access)</span>
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">
                                            Marks this order as refunded and immediately revokes the student's course access.
                                        </div>
                                    </div>
                                </label>
                            </div>
                        </div>

                        {editingOrder.payment_status === 'paid' && newStatus !== 'paid' && (
                            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-[11px] flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                <span><strong>Warning:</strong> Changing status to {getStatusMeta(newStatus).shortLabel} will immediately revoke the student's course access.</span>
                            </div>
                        )}

                        <div>
                            <label className="block font-bold text-slate-800 mb-1">Reason / Note (Optional)</label>
                            <input
                                type="text"
                                value={statusReason}
                                onChange={(e) => setStatusReason(e.target.value)}
                                placeholder="e.g. Invalid TrxID, Refund issued, Fake payment proof..."
                                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setEditingOrder(null)}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={processingId === editingOrder.id}
                                className="px-5 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl text-xs shadow-md transition-colors disabled:opacity-50 cursor-pointer"
                            >
                                {processingId === editingOrder.id ? 'Updating...' : 'Save & Update Status'}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>
            )}

            {/* Bulk Order Status Confirmation Modal (Admin only) */}
            {isAdmin && (
            <Modal
                isOpen={Boolean(bulkModalStatus)}
                onClose={() => !bulkProcessing && setBulkModalStatus(null)}
                title={bulkModalStatus ? `Bulk Action: ${getStatusMeta(bulkModalStatus).label}` : 'Bulk Action'}
                maxWidth="md"
            >
                {bulkModalStatus && (
                    <form onSubmit={handleConfirmBulkAction} className="space-y-4 text-xs text-slate-700">
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-700">Selected Orders:</span>
                                <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 font-black">
                                    {selectedIds.length} order(s)
                                </span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-700">New Status:</span>
                                {renderStatusBadge(bulkModalStatus)}
                            </div>
                            <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                                {getStatusMeta(bulkModalStatus).description}
                            </p>
                        </div>

                        {bulkModalStatus !== 'paid' && selectedApprovedCount > 0 && (
                            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-[11px] flex items-start gap-2">
                                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                <span>
                                    <strong>Warning:</strong> {selectedApprovedCount} of the selected order(s) are currently <strong>Approved</strong>. Proceeding will immediately revoke those students&apos; course access.
                                </span>
                            </div>
                        )}

                        <div>
                            <label className="block font-bold text-slate-800 mb-1">Reason / Note (Optional)</label>
                            <input
                                type="text"
                                value={bulkReason}
                                onChange={(e) => setBulkReason(e.target.value)}
                                placeholder="e.g. Verified in bulk, Invalid TrxID, Refunded..."
                                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                disabled={bulkProcessing}
                                onClick={() => setBulkModalStatus(null)}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={bulkProcessing}
                                className={`px-5 py-2 font-bold rounded-xl text-xs shadow-md transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer ${getStatusMeta(bulkModalStatus).btnClass}`}
                            >
                                {bulkProcessing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>
                                    {bulkProcessing
                                        ? 'Processing...'
                                        : `Confirm ${getStatusMeta(bulkModalStatus).shortLabel} (${selectedIds.length})`}
                                </span>
                            </button>
                        </div>
                    </form>
                )}
            </Modal>
            )}
                </>
            )}
        </div>
    );
};
