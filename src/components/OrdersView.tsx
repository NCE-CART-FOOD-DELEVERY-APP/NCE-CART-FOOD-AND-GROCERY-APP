import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  KeyRound,
  MapPin,
  Package,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { updateOrderByCustomer } from '../services/marketplaceService';
import type { Order, OrderStatus } from '../types';
import { formatINR, formatTimestampWithTime } from '../utils/format';
import { DeliveryProgressBar } from './DeliveryProgressBar';
import { OrderFeedbackPanel } from './OrderFeedbackPanel';
import { ProductImage } from './ProductImage';

type OrderFilterTab = 'all' | 'active' | 'past' | 'cancelled';

const PAST_STATUSES = new Set<OrderStatus>(['Delivered', 'Cancelled', 'Return Requested']);

function getStatusTimestamp(order: Order): { label: string; value: string } {
  const history = order.statusHistory || [];
  if (order.status === 'Delivered') {
    const deliveredStep = [...history].reverse().find((s) => s.status === 'Delivered');
    return {
      label: 'Delivered On',
      value: formatTimestampWithTime(deliveredStep?.timestamp || order.updatedAt || order.createdAt),
    };
  }
  if (order.status === 'Cancelled') {
    const cancelledStep = [...history].reverse().find((s) => s.status === 'Cancelled');
    return {
      label: 'Cancelled On',
      value: formatTimestampWithTime(cancelledStep?.timestamp || order.updatedAt || order.createdAt),
    };
  }
  if (order.status === 'Return Requested') {
    const returnStep = [...history].reverse().find((s) => s.status === 'Return Requested');
    return {
      label: 'Return Requested',
      value: formatTimestampWithTime(returnStep?.timestamp || order.updatedAt || order.createdAt),
    };
  }
  return {
    label: 'Est. Delivery',
    value: order.estimatedDelivery,
  };
}

function getStatusMeta(status: OrderStatus): {
  colorClass: string;
  icon: React.ComponentType<{ className?: string }>;
} {
  switch (status) {
    case 'Delivered':
      return { colorClass: 'text-[#15803D]', icon: CheckCircle2 };
    case 'Cancelled':
      return { colorClass: 'text-[#E23744]', icon: XCircle };
    case 'Return Requested':
      return { colorClass: 'text-amber-700', icon: RotateCcw };
    case 'Out for Delivery':
    case 'Shipped':
      return { colorClass: 'text-[#FC8019]', icon: Truck };
    default:
      return { colorClass: 'text-[#FC8019]', icon: Clock };
  }
}

export const OrdersView: React.FC = () => {
  const { user, orders, products, addManyToCart, navigateTo, goBack, setShowAuthModal, notify } =
    useStore();
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<OrderFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});

  const tabCounts = useMemo(() => {
    const active = orders.filter((o) => !PAST_STATUSES.has(o.status)).length;
    const past = orders.filter((o) => o.status === 'Delivered').length;
    const cancelled = orders.filter(
      (o) => o.status === 'Cancelled' || o.status === 'Return Requested'
    ).length;
    return { all: orders.length, active, past, cancelled };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (activeTab === 'active' && PAST_STATUSES.has(order.status)) return false;
      if (activeTab === 'past' && order.status !== 'Delivered') return false;
      if (
        activeTab === 'cancelled' &&
        order.status !== 'Cancelled' &&
        order.status !== 'Return Requested'
      ) {
        return false;
      }

      if (q) {
        const matchesId = order.id.toLowerCase().includes(q);
        const matchesCity = order.shippingAddress.city.toLowerCase().includes(q);
        const matchesStatus = order.status.toLowerCase().includes(q);
        const matchesItem = order.items.some(
          (item) =>
            item.title.toLowerCase().includes(q) || item.brand.toLowerCase().includes(q)
        );
        if (!matchesId && !matchesCity && !matchesStatus && !matchesItem) {
          return false;
        }
      }

      return true;
    });
  }, [orders, activeTab, searchQuery]);

  const activeOrdersList = useMemo(
    () => filteredOrders.filter((o) => !PAST_STATUSES.has(o.status)),
    [filteredOrders]
  );

  const pastOrdersList = useMemo(
    () => filteredOrders.filter((o) => PAST_STATUSES.has(o.status)),
    [filteredOrders]
  );

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-14 text-center space-y-4">
        <div className="flex justify-start">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
        <Package className="w-12 h-12 text-zinc-300 mx-auto" />
        <h1 className="font-display text-2xl font-extrabold text-zinc-900">
          Sign in to track your orders
        </h1>
        <p className="text-sm text-zinc-500 max-w-md mx-auto">
          Track live kitchen &amp; rider delivery status, review past order timestamps, view bills, or reorder favorites.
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

  const toggleDetails = (orderId: string) => {
    setExpandedOrderIds((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  };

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

  const handleReorder = async (order: Order) => {
    setReorderingId(order.id);
    try {
      const reorderEntries: Array<{
        product: (typeof products)[number];
        variantLabel?: string;
        price: number;
        mrp: number;
        quantity: number;
      }> = [];
      const unavailableTitles: string[] = [];

      for (const item of order.items) {
        const matched = products.find((p) => p.id === item.productId);
        if (!matched) {
          unavailableTitles.push(item.title);
          continue;
        }

        const matchedVariant = item.variantLabel
          ? matched.variants?.find((v) => {
              const combined = [v.colorName, v.optionLabel].filter(Boolean).join(' · ');
              return (
                combined.toLowerCase() === item.variantLabel!.toLowerCase() ||
                v.optionLabel.toLowerCase() === item.variantLabel!.toLowerCase()
              );
            })
          : matched.variants?.[0];

        const availableStock = matchedVariant ? matchedVariant.stock : matched.stock;
        if (availableStock <= 0) {
          unavailableTitles.push(item.title);
          continue;
        }

        const priceDelta = matchedVariant?.priceDelta || 0;
        const currentPrice = Math.max(1, matched.price + priceDelta);
        const currentMrp = Math.max(currentPrice, matched.mrp + priceDelta);
        const resolvedVariantLabel = matchedVariant
          ? [matchedVariant.colorName, matchedVariant.optionLabel].filter(Boolean).join(' · ')
          : item.variantLabel;
        const qty = Math.min(10, Math.min(availableStock, Math.max(1, Math.floor(item.quantity || 1))));

        reorderEntries.push({
          product: matched,
          variantLabel: resolvedVariantLabel,
          price: currentPrice,
          mrp: currentMrp,
          quantity: qty,
        });
      }

      if (reorderEntries.length === 0) {
        notify('These items are currently out of stock', 'info');
        return;
      }

      await addManyToCart(reorderEntries);

      const totalUnits = reorderEntries.reduce((sum, entry) => sum + entry.quantity, 0);
      if (unavailableTitles.length > 0) {
        notify(
          `Added ${totalUnits} available ${totalUnits === 1 ? 'item' : 'items'} to your cart (${unavailableTitles.length} unavailable)`,
          'info'
        );
      } else {
        notify(
          `Added ${totalUnits} ${totalUnits === 1 ? 'item' : 'items'} from Order #${order.id.slice(-6)} to your cart`
        );
      }
      navigateTo('cart');
    } catch {
      notify('Could not add past order items to your cart. Please try again.', 'error');
    } finally {
      setReorderingId(null);
    }
  };

  const renderOrderCard = (order: Order) => {
    const canCancel = order.status === 'Ordered' || order.status === 'Packed';
    const canReturn = order.status === 'Delivered';
    const canReorder = PAST_STATUSES.has(order.status) && order.items.length > 0;
    const isExpanded = Boolean(expandedOrderIds[order.id]);
    const statusTiming = getStatusTimestamp(order);
    const statusMeta = getStatusMeta(order.status);
    const StatusIcon = statusMeta.icon;
    const totalItemQty = order.items.reduce((sum, item) => sum + item.quantity, 0);
    const statusSteps = order.statusHistory || [];

    return (
      <article
        key={order.id}
        className="bg-white border border-zinc-200/90 rounded-2xl overflow-hidden"
      >
        {/* Header Metadata Strip */}
        <div className="bg-[#F8F8F8] border-b border-zinc-200 px-5 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3 flex-1">
            <div>
              <span className="text-zinc-500 block">Order ID</span>
              <span className="font-mono font-bold text-zinc-900 break-all">{order.id}</span>
            </div>
            <div>
              <span className="text-zinc-500 block">Placed On</span>
              <span className="font-semibold text-zinc-800 tabular-nums">
                {formatTimestampWithTime(order.createdAt)}
              </span>
            </div>
            <div>
              <span className="text-zinc-500 block">{statusTiming.label}</span>
              <span className="font-semibold text-zinc-800 tabular-nums">{statusTiming.value}</span>
            </div>
            <div>
              <span className="text-zinc-500 block">Total Paid</span>
              <span className="font-bold text-zinc-900 tabular-nums">
                {formatINR(order.finalAmount)} · {order.paymentMethod} ({order.paymentStatus})
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-zinc-200/70 shrink-0 flex-wrap">
            {order.acceptedByShopName && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-[#FC8019] text-[11px] font-bold">
                <Store className="w-3.5 h-3.5 shrink-0" />
                Accepted by {order.acceptedByShopName}
              </span>
            )}
            {order.status === 'Delivered' && order.deliveryCodeVerified && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[#15803D] text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                PIN Verified
              </span>
            )}
            <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${statusMeta.colorClass}`}>
              <StatusIcon className="w-4 h-4 shrink-0" />
              <span>{order.status}</span>
            </span>
          </div>
        </div>

        {/* Visual Progress Bar */}
        <div className="px-5 sm:px-6 py-5 border-b border-zinc-100">
          <DeliveryProgressBar order={order} />
        </div>

        {/* 4-Digit Rider Delivery Verification PIN Banner */}
        {order.status === 'Out for Delivery' && order.deliveryCode && !order.deliveryCodeVerified && (
          <div className="mx-5 sm:mx-6 mt-5 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50/90 via-white to-orange-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
                <Bike className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#15803D] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#FC8019]" />
                  4-Digit Rider Delivery PIN
                </p>
                <p className="text-xs text-zinc-600 mt-0.5 leading-relaxed">
                  Share this 4-digit code with your NCE CART rider only when you receive your order at the doorstep.
                </p>
              </div>
            </div>

            <div
              className="flex items-center gap-2 shrink-0 self-start sm:self-center"
              aria-label={`Delivery verification PIN ${order.deliveryCode}`}
            >
              {order.deliveryCode.split('').map((digit, idx) => (
                <span
                  key={`${order.id}_pin_${idx}`}
                  className="w-10 h-11 rounded-xl bg-white border-2 border-emerald-300 shadow-xs flex items-center justify-center font-mono text-xl font-extrabold text-zinc-900 tabular-nums"
                >
                  {digit}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Individual Items Breakdown */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span className="font-semibold text-zinc-700">
              Items Ordered ({totalItemQty} {totalItemQty === 1 ? 'unit' : 'units'})
            </span>
            <span>
              Delivering to {order.shippingAddress.city} ({order.shippingAddress.pincode})
            </span>
          </div>

          <div className="divide-y divide-zinc-100">
            {order.items.map((item, i) => {
              const lineTotal = item.price * item.quantity;
              const lineMrp = item.mrp * item.quantity;
              return (
                <div key={`${item.productId}_${i}`} className="py-3 first:pt-1 last:pb-1 flex items-center gap-4">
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
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">
                      {item.brand}
                      {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                    </p>
                    <p className="text-xs text-zinc-600 mt-0.5 font-mono tabular-nums">
                      {formatINR(item.price)} × {item.quantity}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-sm font-bold text-zinc-900">{formatINR(lineTotal)}</p>
                    {lineMrp > lineTotal && (
                      <p className="text-xs text-zinc-400 line-through">{formatINR(lineMrp)}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Expandable Delivery Timestamps Log, Address & Receipt */}
          {isExpanded && (
            <div className="pt-4 border-t border-zinc-200/80 grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
              {/* Status & Delivery Timestamps Log */}
              <div className="lg:col-span-5 space-y-2.5">
                <h3 className="font-bold text-zinc-900 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#FC8019]" />
                  Delivery &amp; Status Timestamps
                </h3>
                {statusSteps.length === 0 ? (
                  <p className="text-zinc-500">Order placed on {formatTimestampWithTime(order.createdAt)}.</p>
                ) : (
                  <ol className="space-y-2.5">
                    {statusSteps.map((step, idx) => (
                      <li key={`${step.status}_${idx}`} className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-zinc-900">{step.status}</p>
                          {step.note && <p className="text-zinc-500 mt-0.5">{step.note}</p>}
                        </div>
                        <span className="text-zinc-500 font-mono text-[11px] whitespace-nowrap shrink-0 tabular-nums">
                          {formatTimestampWithTime(step.timestamp)}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {/* Delivery Address */}
              <div className="lg:col-span-4 space-y-2 border-t lg:border-t-0 lg:border-l border-zinc-100 pt-4 lg:pt-0 lg:pl-6">
                <h3 className="font-bold text-zinc-900 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#E23744]" />
                  Delivery Address ({order.shippingAddress.addressType})
                </h3>
                <div className="text-zinc-600 space-y-1 leading-relaxed">
                  <p className="font-semibold text-zinc-900">
                    {order.shippingAddress.fullName} · {order.shippingAddress.phone}
                  </p>
                  <p>{order.shippingAddress.street}</p>
                  {order.shippingAddress.landmark && (
                    <p className="text-zinc-500">Landmark: {order.shippingAddress.landmark}</p>
                  )}
                  <p>
                    {order.shippingAddress.city}, {order.shippingAddress.state} -{' '}
                    <span className="font-mono">{order.shippingAddress.pincode}</span>
                  </p>
                  {order.shippingAddress.deliveryInstructions && (
                    <p className="text-zinc-500">
                      Note: {order.shippingAddress.deliveryInstructions}
                    </p>
                  )}
                </div>
              </div>

              {/* Bill Summary */}
              <div className="lg:col-span-3 space-y-2 border-t lg:border-t-0 lg:border-l border-zinc-100 pt-4 lg:pt-0 lg:pl-6 tabular-nums">
                <h3 className="font-bold text-zinc-900 flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-[#15803D]" />
                  Bill Summary
                </h3>
                <div className="space-y-1.5 text-zinc-600">
                  <div className="flex justify-between">
                    <span>Item Total (MRP)</span>
                    <span>{formatINR(order.totalMrp)}</span>
                  </div>
                  {order.productDiscount > 0 && (
                    <div className="flex justify-between text-[#15803D]">
                      <span>Menu Savings</span>
                      <span>−{formatINR(order.productDiscount)}</span>
                    </div>
                  )}
                  {order.couponDiscount > 0 && (
                    <div className="flex justify-between text-[#15803D]">
                      <span>Coupon {order.couponCode ? `(${order.couponCode})` : ''}</span>
                      <span>−{formatINR(order.couponDiscount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Delivery Fee</span>
                    <span>{order.deliveryCharge === 0 ? 'Free' : formatINR(order.deliveryCharge)}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-zinc-200 font-bold text-zinc-900 text-sm">
                    <span>Total Paid</span>
                    <span>{formatINR(order.finalAmount)}</span>
                  </div>
                  {order.razorpayPaymentId && (
                    <div className="pt-1 text-[11px] text-zinc-500 font-mono break-all">
                      Payment Ref / UTR: {order.razorpayPaymentId}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <OrderFeedbackPanel order={order} />

          {/* Action Footer */}
          <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => toggleDetails(order.id)}
              aria-expanded={isExpanded}
              className="text-xs font-bold text-zinc-700 hover:text-[#FC8019] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {isExpanded ? (
                <>
                  <ChevronUp className="w-4 h-4" />
                  Hide Timestamps &amp; Bill
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4" />
                  View Timestamps, Address &amp; Bill
                </>
              )}
            </button>

            <div className="flex items-center gap-2.5 flex-wrap">
              {canCancel && (
                <button
                  type="button"
                  disabled={busyOrderId === order.id}
                  onClick={() => handleCustomerAction(order, 'Cancelled')}
                  className="px-4 py-2 border border-rose-200 text-[#E23744] hover:bg-rose-50 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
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
                  className="px-4 py-2 border border-orange-300 text-[#FC8019] hover:bg-orange-50 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Request Replacement
                </button>
              )}
              {canReorder && (
                <button
                  type="button"
                  disabled={reorderingId === order.id}
                  onClick={() => void handleReorder(order)}
                  aria-label={`Reorder items from order ${order.id}`}
                  title="Add all items from this order to your cart"
                  className="px-4 py-2 bg-[#FC8019] hover:bg-[#E86F0C] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {reorderingId === order.id ? 'Adding to Cart...' : 'Reorder'}
                </button>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <main className="max-w-[1200px] mx-auto px-4 lg:px-8 py-8 pb-24 space-y-6">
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
              Live delivery tracking and complete order history for {user.email}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigateTo('catalog', { category: 'All', query: '' })}
          className="text-sm font-bold text-[#FC8019] hover:underline cursor-pointer whitespace-nowrap"
        >
          Order Again
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-12 text-center">
          <Package className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-zinc-900">No orders placed yet</h2>
          <p className="text-sm text-zinc-500 mt-1 mb-6">
            When you place a food or grocery order on NCE CART, live delivery tracking and past order details will appear here.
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
        <>
          {/* Filter Tabs & Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-xl w-fit flex-wrap">
              {(
                [
                  { id: 'all', label: `All (${tabCounts.all})` },
                  { id: 'active', label: `Active (${tabCounts.active})` },
                  { id: 'past', label: `Delivered (${tabCounts.past})` },
                  { id: 'cancelled', label: `Cancelled & Returns (${tabCounts.cancelled})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    activeTab === tab.id
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative flex items-center bg-white border border-zinc-200 focus-within:border-[#FC8019] rounded-xl sm:w-72">
              <Search className="w-4 h-4 text-zinc-400 ml-3 shrink-0 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by order ID or dish..."
                aria-label="Search orders"
                className="w-full h-9 pl-2.5 pr-8 bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear order search"
                  className="absolute right-1.5 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-2">
              <p className="text-base font-bold text-zinc-900">No matching orders found</p>
              <p className="text-xs text-zinc-500">
                Try switching the order filter tab or clearing your search query.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('all');
                  setSearchQuery('');
                }}
                className="mt-2 px-4 py-2 bg-zinc-900 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                Show All Orders
              </button>
            </div>
          ) : activeTab === 'all' && activeOrdersList.length > 0 && pastOrdersList.length > 0 ? (
            <div className="space-y-8">
              <section aria-labelledby="active-orders-heading" className="space-y-4">
                <h2
                  id="active-orders-heading"
                  className="font-display text-lg font-bold text-zinc-900"
                >
                  Active Orders ({activeOrdersList.length})
                </h2>
                <div className="space-y-5">{activeOrdersList.map(renderOrderCard)}</div>
              </section>

              <section aria-labelledby="past-orders-heading" className="space-y-4">
                <h2
                  id="past-orders-heading"
                  className="font-display text-lg font-bold text-zinc-900"
                >
                  Past Orders ({pastOrdersList.length})
                </h2>
                <div className="space-y-5">{pastOrdersList.map(renderOrderCard)}</div>
              </section>
            </div>
          ) : (
            <div className="space-y-5">{filteredOrders.map(renderOrderCard)}</div>
          )}
        </>
      )}
    </main>
  );
};
