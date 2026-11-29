import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiClient, formatBDT } from '../../api/client';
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
    Layers
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';

interface PaginationMeta {
    currentPage: number;
    lastPage: number;
    total: number;
    perPage: number;
    from: number;
    to: number;
}

export const AdminOrdersPage: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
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
    const [newStatus, setNewStatus] = useState<'paid' | 'pending' | 'failed'>('paid');
    const [statusReason, setStatusReason] = useState<string>('');

    // Debounce search input
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search);
            setPage(1);
        }, 350);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        fetchOrders();
    }, [debouncedSearch, statusFilter, sort, perPage, page]);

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
            const label = newStatus === 'failed' ? 'REJECTED' : 'PENDING';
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
            <div>
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">Orders & Payments Management</h2>
                <p className="text-xs text-slate-500 mt-0.5">Manage manual payments, browse all orders with pagination, and update order statuses</p>
            </div>

            {/* Filter & Controls Bar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col lg:flex-row items-center justify-between gap-4">
                <div className="relative w-full lg:max-w-md">
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search order number, student, phone, or course..."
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

            {/* Orders Table */}
            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-100">
                            <tr>
                                <th className="py-4 px-6">Order Number</th>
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
                                    <td colSpan={7} className="py-12 text-center text-slate-400">
                                        Loading orders...
                                    </td>
                                </tr>
                            ) : orders.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-12 text-center text-slate-400">
                                        No orders found.
                                    </td>
                                </tr>
                            ) : (
                                orders.map((order) => {
                                    const payment = order.latest_payment;
                                    const hasMultipleItems = Boolean(order.items && order.items.length > 1);

                                    return (
                                        <tr key={order.id} className="hover:bg-slate-50/60 transition-colors">
                                            <td className="py-4 px-6 font-mono font-bold text-slate-900">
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
                                                <span className="font-bold text-slate-900">{formatBDT(order.final_amount)}</span>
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

                                                    <button
                                                        onClick={() => openEditModal(order)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold rounded-lg text-xs transition-colors cursor-pointer"
                                                        title="Edit Order Status"
                                                    >
                                                        <Edit3 className="w-3.5 h-3.5" />
                                                        <span>Edit</span>
                                                    </button>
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
                                <span className="text-[11px] font-mono text-slate-400 font-normal">Original Price</span>
                            </div>
                            <div className="space-y-2 max-h-52 overflow-y-auto pr-0.5">
                                {viewOrder.items && viewOrder.items.length > 0 ? (
                                    viewOrder.items.map((item, idx) => (
                                        <div key={item.id || idx} className="flex justify-between items-center py-2 px-3 bg-white rounded-xl border border-slate-200/70 shadow-2xs">
                                            <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                                <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                                                    {idx + 1}
                                                </span>
                                                <div className="truncate">
                                                    <div className="font-bold text-slate-800 text-xs truncate">
                                                        {item.course?.title || `Course #${item.course_id}`}
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="font-mono font-bold text-slate-900 text-xs shrink-0">
                                                {formatBDT(item.price || item.course?.price || 0)}
                                            </span>
                                        </div>
                                    ))
                                ) : (
                                    <div className="flex justify-between items-center py-2 px-3 bg-white rounded-xl border border-slate-200/70 shadow-2xs">
                                        <span className="font-bold text-slate-800 text-xs">
                                            {viewOrder.course?.title || 'Unknown Course'}
                                        </span>
                                        <span className="font-mono font-bold text-slate-900 text-xs">
                                            {formatBDT(viewOrder.course?.price || viewOrder.original_price)}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Payment Breakdown */}
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                            <div className="flex justify-between">
                                <span className="text-slate-500">Regular Price:</span>
                                <span>{formatBDT(viewOrder.original_price)}</span>
                            </div>
                            <div className="flex justify-between text-emerald-600">
                                <span>Discount:</span>
                                <span>- {formatBDT(viewOrder.discount_amount)}</span>
                            </div>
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
                        </div>
                    </div>
                )}
            </Modal>

            {/* Edit Order Status Modal */}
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
                            </div>
                        </div>

                        {editingOrder.payment_status === 'paid' && newStatus !== 'paid' && (
                            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-[11px] flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                <span><strong>Warning:</strong> Changing status to {newStatus === 'failed' ? 'Rejected' : 'Pending'} will immediately revoke the student's course access.</span>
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
        </div>
    );
};
