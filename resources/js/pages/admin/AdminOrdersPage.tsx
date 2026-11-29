import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiClient, formatBDT } from '../../api/client';
import { Order } from '../../types';
import {
    ShoppingCart,
    Search,
    CheckCircle2,
    XCircle,
    Clock,
    Eye,
    AlertCircle,
    Filter,
    ShieldCheck,
    Edit3
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';

export const AdminOrdersPage: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState(searchParams.get('search') || '');
    const [statusFilter, setStatusFilter] = useState(searchParams.get('payment_status') || '');

    // View Modal
    const [viewOrder, setViewOrder] = useState<Order | null>(null);
    const [processingId, setProcessingId] = useState<number | null>(null);

    // Edit Status Modal
    const [editingOrder, setEditingOrder] = useState<Order | null>(null);
    const [newStatus, setNewStatus] = useState<'paid' | 'pending' | 'failed'>('paid');
    const [statusReason, setStatusReason] = useState<string>('');

    useEffect(() => {
        fetchOrders();
    }, [search, statusFilter]);

    const fetchOrders = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (search) params.append('search', search);
            if (statusFilter) params.append('payment_status', statusFilter);

            const { data } = await apiClient.get(`/admin/orders?${params.toString()}`);
            setOrders(data.data || []);
        } catch {
            // handle error
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmPayment = async (orderId: number) => {
        if (!window.confirm('Are you sure you want to approve this order? This will activate the student\'s course enrollment.')) return;

        setProcessingId(orderId);
        try {
            const { data } = await apiClient.post(`/admin/orders/${orderId}/confirm-payment`);
            setOrders(prev => prev.map(o => o.id === orderId ? data.order : o));
            if (viewOrder && viewOrder.id === orderId) {
                setViewOrder(data.order);
            }
            if (editingOrder && editingOrder.id === orderId) {
                setEditingOrder(null);
            }
            alert(data.message || 'Payment has been approved and course enrollment is active.');
        } catch (err: any) {
            alert(err.response?.data?.message || 'Failed to approve payment.');
        } finally {
            setProcessingId(null);
        }
    };

    const handleRejectPayment = async (orderId: number) => {
        const order = orders.find(o => o.id === orderId) || (viewOrder?.id === orderId ? viewOrder : null);
        const warning = order?.payment_status === 'paid'
            ? '⚠️ This order is currently ACCEPTED / PAID.\n\nRejecting it will IMMEDIATELY REVOKE the student\'s course access!\n\nAre you sure you want to proceed?'
            : 'Are you sure you want to reject this order?';

        if (!window.confirm(warning)) return;

        const reason = window.prompt('Enter reason for rejecting payment (optional):', order?.notes || '');
        if (reason === null) return;

        setProcessingId(orderId);
        try {
            const { data } = await apiClient.post(`/admin/orders/${orderId}/reject-payment`, { reason });
            setOrders(prev => prev.map(o => o.id === orderId ? data.order : o));
            if (viewOrder && viewOrder.id === orderId) {
                setViewOrder(data.order);
            }
            if (editingOrder && editingOrder.id === orderId) {
                setEditingOrder(null);
            }
            alert(data.message || 'Payment rejected and student course access has been revoked.');
        } catch (err: any) {
            alert(err.response?.data?.message || 'Failed to reject payment.');
        } finally {
            setProcessingId(null);
        }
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
            const confirmed = window.confirm(
                `⚠️ Attention: Changing status from PAID to ${newStatus.toUpperCase()} will IMMEDIATELY REVOKE the student's course access.\n\nAre you sure you want to proceed?`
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

    return (
        <div className="space-y-6 max-w-7xl">
            <div>
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">Orders & Payments Management</h2>
                <p className="text-xs text-slate-500 mt-0.5">Verify manual mobile payments (bKash/Nagad/Rocket), approve enrollments, and update order statuses</p>
            </div>

            {/* Filter Bar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="relative w-full sm:max-w-md">
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Order number, student name or phone..."
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                    />
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700"
                    >
                        <option value="">All Payment Statuses</option>
                        <option value="pending">Pending Verification</option>
                        <option value="paid">Paid & Active</option>
                        <option value="failed">Rejected / Failed</option>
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
                                <th className="py-4 px-4">Course</th>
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
                                    return (
                                        <tr key={order.id} className="hover:bg-slate-50/60 transition-colors">
                                            <td className="py-4 px-6 font-mono font-bold text-slate-900">
                                                {order.order_number}
                                            </td>

                                            <td className="py-4 px-4">
                                                <div className="font-bold text-slate-900">{order.user?.name}</div>
                                                <div className="text-[11px] text-slate-400 font-mono">{order.user?.phone}</div>
                                            </td>

                                            <td className="py-4 px-4 max-w-[180px] truncate">
                                                {order.course?.title}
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

                                            <td className="py-4 px-4">
                                                {order.payment_status === 'paid' ? (
                                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                                        <span>Paid</span>
                                                    </span>
                                                ) : order.payment_status === 'pending' ? (
                                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-800 inline-flex items-center gap-1">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                                                        <span>Pending</span>
                                                    </span>
                                                ) : (
                                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-800 inline-flex items-center gap-1">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                                        <span>Failed</span>
                                                    </span>
                                                )}
                                            </td>

                                            <td className="py-4 px-6 text-right">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <button
                                                        onClick={() => setViewOrder(order)}
                                                        className="p-1.5 hover:bg-slate-100 text-slate-600 rounded-lg transition-colors cursor-pointer"
                                                        title="View Details"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>

                                                    <button
                                                        onClick={() => openEditModal(order)}
                                                        className="p-1.5 hover:bg-sky-50 text-sky-600 rounded-lg transition-colors cursor-pointer"
                                                        title="Edit Order Status"
                                                    >
                                                        <Edit3 className="w-4 h-4" />
                                                    </button>

                                                    {order.payment_status === 'pending' ? (
                                                        <>
                                                            <button
                                                                onClick={() => handleConfirmPayment(order.id)}
                                                                disabled={processingId === order.id}
                                                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                                                                title="Approve payment & activate enrollment"
                                                            >
                                                                Approve
                                                            </button>
                                                            <button
                                                                onClick={() => handleRejectPayment(order.id)}
                                                                disabled={processingId === order.id}
                                                                className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold rounded-lg text-xs disabled:opacity-50 transition-colors cursor-pointer"
                                                                title="Reject payment"
                                                            >
                                                                Reject
                                                            </button>
                                                        </>
                                                    ) : order.payment_status === 'paid' ? (
                                                        <button
                                                            onClick={() => handleRejectPayment(order.id)}
                                                            disabled={processingId === order.id}
                                                            className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-lg text-xs disabled:opacity-50 transition-colors cursor-pointer"
                                                            title="Reject order & revoke student course access"
                                                        >
                                                            Reject
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={() => handleConfirmPayment(order.id)}
                                                            disabled={processingId === order.id}
                                                            className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold rounded-lg text-xs disabled:opacity-50 transition-colors cursor-pointer"
                                                            title="Re-approve payment & restore access"
                                                        >
                                                            Approve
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
                            <div className="flex justify-between">
                                <span className="text-slate-500">Course Name:</span>
                                <span className="font-bold text-slate-800">{viewOrder.course?.title}</span>
                            </div>
                            <div className="flex justify-between items-center pt-1">
                                <span className="text-slate-500">Payment Status:</span>
                                {viewOrder.payment_status === 'paid' ? (
                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800">
                                        Paid & Active
                                    </span>
                                ) : viewOrder.payment_status === 'pending' ? (
                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-800">
                                        Pending Verification
                                    </span>
                                ) : (
                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-800">
                                        Rejected / Failed
                                    </span>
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

                        {/* Action Buttons in View Modal */}
                        {viewOrder.payment_status === 'pending' ? (
                            <div className="flex gap-2.5 pt-2">
                                <button
                                    onClick={() => handleConfirmPayment(viewOrder.id)}
                                    disabled={processingId === viewOrder.id}
                                    className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                    Approve Payment & Enroll
                                </button>
                                <button
                                    onClick={() => handleRejectPayment(viewOrder.id)}
                                    disabled={processingId === viewOrder.id}
                                    className="py-2.5 px-5 bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                    Reject
                                </button>
                                <button
                                    onClick={() => openEditModal(viewOrder)}
                                    className="py-2.5 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                                    title="Edit status"
                                >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Edit</span>
                                </button>
                            </div>
                        ) : viewOrder.payment_status === 'paid' ? (
                            <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200">
                                <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                    <span>Active & Enrolled</span>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => openEditModal(viewOrder)}
                                        className="py-2 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors flex items-center gap-1 cursor-pointer"
                                    >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        <span>Edit Status</span>
                                    </button>
                                    <button
                                        onClick={() => handleRejectPayment(viewOrder.id)}
                                        disabled={processingId === viewOrder.id}
                                        className="py-2 px-3.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                                        title="Reject order and revoke student course access"
                                    >
                                        <XCircle className="w-3.5 h-3.5" />
                                        <span>Reject & Revoke Access</span>
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200">
                                <div className="flex items-center gap-1.5 text-rose-700 font-bold">
                                    <XCircle className="w-4 h-4 text-rose-600" />
                                    <span>Payment Rejected</span>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => openEditModal(viewOrder)}
                                        className="py-2 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors flex items-center gap-1 cursor-pointer"
                                    >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        <span>Edit Status</span>
                                    </button>
                                    <button
                                        onClick={() => handleConfirmPayment(viewOrder.id)}
                                        disabled={processingId === viewOrder.id}
                                        className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                                        title="Re-approve payment and restore student course access"
                                    >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Re-approve & Enroll</span>
                                    </button>
                                </div>
                            </div>
                        )}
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
                        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                            <div className="flex justify-between font-bold text-slate-900">
                                <span>Student: {editingOrder.user?.name}</span>
                                <span className="text-sky-600">{formatBDT(editingOrder.final_amount)}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                                Course: {editingOrder.course?.title || 'Course Package'}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                                Current Status: <strong className="capitalize text-slate-800">{editingOrder.payment_status}</strong>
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
                                            <span>Paid / Approved (Active Access)</span>
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">
                                            Confirms payment and activates/restores course enrollment for the student.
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
                                            <span>Rejected / Cancelled (Revoke Access)</span>
                                        </div>
                                        <div className="text-[11px] text-rose-600 font-semibold mt-0.5">
                                            Immediately revokes the student's access to this course.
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
                                            <span>Pending Verification</span>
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
                                <span><strong>Warning:</strong> Changing to {newStatus} will remove this course from the student's account immediately.</span>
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
