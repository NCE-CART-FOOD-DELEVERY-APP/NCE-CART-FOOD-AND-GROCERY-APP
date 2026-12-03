import React, { useState } from 'react';
import { ArrowLeft, Check, Package, RotateCcw, XCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { updateOrderByCustomer } from '../services/marketplaceService';
import type { Order, OrderStatus } from '../types';
import { formatDateTime, formatINR } from '../utils/format';
import { ProductImage } from './ProductImage';

const TRACKING_STAGES: OrderStatus[] = [
  'Ordered',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export const OrdersView: React.FC = () => {
  const { user, orders, navigateTo, goBack, setShowAuthModal, notify } = useStore();
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-14 text-center">
        <Package className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
        <h1 className="font-display text-2xl font-extrabold text-zinc-900">Sign in to track your orders</h1>
        <p className="text-sm text-zinc-500 mt-1 mb-6">
          Track live kitchen &amp; rider delivery status, view GST bills, or manage returns.
        </p>
        <button
          type="button"
          onClick={() => setShowAuthModal(true)}
          className="px-6 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl cursor-pointer"
        >
          Sign in with Google
        </button>
      </main>
    );
  }

  const handleCustomerAction = async (order: Order, nextStatus: 'Cancelled' | 'Return Requested') => {
    setBusyOrderId(order.id);
    try {
      const note =
        nextStatus === 'Cancelled'
          ? 'Cancelled by customer prior to dispatch'
          : 'Return pickup requested by customer';
      await updateOrderByCustomer(order, nextStatus, note);
      notify(nextStatus === 'Cancelled' ? 'Order cancelled' : 'Return request submitted');
    } catch {
      notify('Could not update order status', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <main className="max-w-[1200px] mx-auto px-4 lg:px-8 py-8 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="mt-1 p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-900">
              My Orders ({orders.length})
            </h1>
            <p className="text-sm text-zinc-500 mt-0.5">
              Live order tracking and past deliveries for {user.email}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigateTo('catalog', { category: 'All', query: '' })}
          className="text-sm font-bold text-[#FC8019] hover:underline cursor-pointer"
        >
          Order Again
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-12 text-center">
          <Package className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-zinc-900">No orders placed yet</h2>
          <p className="text-sm text-zinc-500 mt-1 mb-6">
            When you place a food or grocery order on NCE CART, live delivery tracking will appear here.
          </p>
          <button
            type="button"
            onClick={() => navigateTo('catalog', { category: 'All', query: '' })}
            className="px-6 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl cursor-pointer"
          >
            Explore Menu
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => {
            const isCancelled = order.status === 'Cancelled';
            const isReturnRequested = order.status === 'Return Requested';
            const stageIdx = TRACKING_STAGES.indexOf(order.status);
            const canCancel = order.status === 'Ordered' || order.status === 'Packed';
            const canReturn = order.status === 'Delivered';

            return (
              <article key={order.id} className="bg-white border border-zinc-200/90 rounded-2xl overflow-hidden">
                {/* Header */}
                <div className="bg-[#F8F8F8] border-b border-zinc-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                    <div>
                      <span className="text-zinc-500 block">Order ID</span>
                      <span className="font-mono font-bold text-zinc-900">{order.id}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Placed On</span>
                      <span className="font-semibold text-zinc-800">{formatDateTime(order.createdAt)}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Total Paid</span>
                      <span className="font-bold text-zinc-900 tabular-nums">
                        {formatINR(order.finalAmount)} · {order.paymentMethod}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Delivering To</span>
                      <span className="font-semibold text-zinc-800">
                        {order.shippingAddress.city} ({order.shippingAddress.pincode})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2.5 py-1 rounded-lg font-bold ${
                        isCancelled
                          ? 'bg-rose-50 text-[#E23744]'
                          : isReturnRequested
                            ? 'bg-amber-50 text-amber-800'
                            : order.status === 'Delivered'
                              ? 'bg-emerald-50 text-[#15803D]'
                              : 'bg-orange-50 text-[#FC8019]'
                      }`}
                    >
                      {order.status}
                    </span>
                  </div>
                </div>

                {/* Tracking Timeline */}
                <div className="px-6 py-5 border-b border-zinc-100">
                  {isCancelled || isReturnRequested ? (
                    <div className="text-xs font-medium text-zinc-700 bg-[#F8F8F8] rounded-xl px-4 py-3">
                      {isCancelled
                        ? 'This order was cancelled prior to kitchen/store dispatch. Prepaid amounts are refunded within 3–5 business days.'
                        : 'Freshness replacement or refund has been requested. Our support team will resolve this shortly.'}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-zinc-500">
                        <span>Delivery Progress</span>
                        <span>Estimated Arrival: <strong className="text-zinc-900">{order.estimatedDelivery}</strong></span>
                      </div>
                      <div className="grid grid-cols-5 gap-2">
                        {TRACKING_STAGES.map((stage, idx) => {
                          const completed = stageIdx >= idx;
                          return (
                            <div key={stage} className="flex flex-col items-center text-center gap-1.5">
                              <div className="w-full flex items-center">
                                <div className={`h-1 flex-1 ${idx === 0 ? 'opacity-0' : completed ? 'bg-[#15803D]' : 'bg-zinc-200'}`} />
                                <div
                                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold ${
                                    completed
                                      ? 'bg-[#15803D] text-white'
                                      : 'bg-zinc-200 text-zinc-500'
                                  }`}
                                >
                                  {completed ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                                </div>
                                <div className={`h-1 flex-1 ${idx === TRACKING_STAGES.length - 1 ? 'opacity-0' : stageIdx > idx ? 'bg-[#15803D]' : 'bg-zinc-200'}`} />
                              </div>
                              <span className={`text-[11px] leading-tight ${completed ? 'font-bold text-zinc-900' : 'text-zinc-400'}`}>
                                {stage}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Items & Actions */}
                <div className="p-6 space-y-4">
                  <div className="divide-y divide-zinc-100">
                    {order.items.map((item, i) => (
                      <div key={i} className="py-3 first:pt-0 last:pb-0 flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => navigateTo('product', { productId: item.productId })}
                          className="w-16 h-14 rounded-xl bg-zinc-100 overflow-hidden shrink-0 cursor-pointer"
                        >
                          <ProductImage
                            src={item.image}
                            alt={item.title}
                            title={item.title}
                            className="w-full h-full object-cover"
                          />
                        </button>
                        <div className="flex-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => navigateTo('product', { productId: item.productId })}
                            className="text-sm font-bold text-zinc-900 hover:text-[#FC8019] text-left truncate block cursor-pointer"
                          >
                            {item.title}
                          </button>
                          <p className="text-xs text-zinc-500">
                            {item.brand}
                            {item.variantLabel ? ` · ${item.variantLabel}` : ''} · Qty: {item.quantity}
                          </p>
                        </div>
                        <p className="text-sm font-bold text-zinc-900 tabular-nums shrink-0">
                          {formatINR(item.price * item.quantity)}
                        </p>
                      </div>
                    ))}
                  </div>

                  {(canCancel || canReturn) && (
                    <div className="pt-3 border-t border-zinc-100 flex justify-end gap-3">
                      {canCancel && (
                        <button
                          type="button"
                          disabled={busyOrderId === order.id}
                          onClick={() => handleCustomerAction(order, 'Cancelled')}
                          className="px-4 py-2 border border-rose-200 text-[#E23744] hover:bg-rose-50 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel Order
                        </button>
                      )}
                      {canReturn && (
                        <button
                          type="button"
                          disabled={busyOrderId === order.id}
                          onClick={() => handleCustomerAction(order, 'Return Requested')}
                          className="px-4 py-2 border border-orange-300 text-[#FC8019] hover:bg-orange-50 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Request Replacement
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
};
