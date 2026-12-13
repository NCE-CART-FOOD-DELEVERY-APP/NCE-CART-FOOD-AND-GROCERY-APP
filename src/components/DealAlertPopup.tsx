import React from 'react';
import {
  ArrowRight,
  BellRing,
  Bike,
  CheckCircle2,
  KeyRound,
  Loader2,
  ShoppingBag,
  Store,
  Tag,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../utils/format';

export const DealAlertPopup: React.FC = () => {
  const {
    isAdmin,
    isActiveShopPartner,
    myShop,
    activeView,
    liveAdminOrderAlert,
    liveShopOrderAlert,
    claimingOrderId,
    acceptOrderAsShop,
    dismissLiveAdminOrderAlert,
    openAdminOrderNotification,
    openShopOrderNotification,
    liveDeliveryAlert,
    dismissLiveDeliveryAlert,
    markDeliveryNotificationRead,
    navigateTo,
    liveDealAlert,
    dismissLiveDealAlert,
    openDealNotification,
  } = useStore();

  if (activeView === 'checkout') {
    return null;
  }

  if (isActiveShopPartner && liveShopOrderAlert && activeView !== 'shop' && !isAdmin) {
    const unitCount = liveShopOrderAlert.items.reduce((sum, item) => sum + item.quantity, 0);
    const isClaiming = claimingOrderId === liveShopOrderAlert.id;
    return (
      <aside
        role="status"
        aria-live="polite"
        className="fixed top-20 right-4 left-4 sm:left-auto sm:w-96 z-40 no-print"
      >
        <div className="bg-white rounded-2xl shadow-2xl border border-orange-300 overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-[#FC8019] via-[#E23744] to-[#15803D]" />
          <div className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="w-7 h-7 rounded-lg bg-orange-100 text-[#FC8019] flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" />
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#FC8019] text-white text-[10px] font-bold uppercase tracking-wide">
                  New Shop Broadcast Order
                </span>
              </div>

              <button
                type="button"
                onClick={() => dismissLiveAdminOrderAlert(liveShopOrderAlert.id)}
                aria-label="Dismiss incoming shop order alert"
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="font-display text-sm font-extrabold text-zinc-900 leading-snug">
                Order #{liveShopOrderAlert.id.slice(-8)} · {liveShopOrderAlert.shippingAddress.fullName}
              </h3>
              <p className="text-xs text-zinc-600 leading-relaxed mt-1">
                {unitCount} {unitCount === 1 ? 'item' : 'items'} ·{' '}
                <strong className="text-zinc-900">{formatINR(liveShopOrderAlert.finalAmount)}</strong>{' '}
                ({liveShopOrderAlert.paymentMethod}) · {liveShopOrderAlert.shippingAddress.city}
              </p>
              {myShop && (
                <p className="text-[11px] text-[#15803D] font-semibold mt-0.5">
                  Accept first to lock &amp; control for {myShop.shopName}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
              <button
                type="button"
                onClick={() => openShopOrderNotification(liveShopOrderAlert.id)}
                className="text-xs font-bold text-[#FC8019] hover:underline cursor-pointer"
              >
                View Items
              </button>
              <button
                type="button"
                disabled={isClaiming}
                onClick={() => void acceptOrderAsShop(liveShopOrderAlert.id)}
                className="px-3.5 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {isClaiming ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Accepting...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Accept &amp; Control</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  if (isAdmin && liveAdminOrderAlert) {
    const unitCount = liveAdminOrderAlert.items.reduce((sum, item) => sum + item.quantity, 0);
    return (
      <aside
        role="status"
        aria-live="polite"
        className="fixed top-20 right-4 left-4 sm:left-auto sm:w-96 z-40 no-print"
      >
        <div className="bg-white rounded-2xl shadow-2xl border border-orange-300 overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-[#FC8019] via-[#E23744] to-[#15803D]" />
          <div className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="w-7 h-7 rounded-lg bg-orange-100 text-[#FC8019] flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4" />
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#FC8019] text-white text-[10px] font-bold uppercase tracking-wide">
                  {liveAdminOrderAlert.status === 'Ordered'
                    ? 'New Incoming Order'
                    : liveAdminOrderAlert.status}
                </span>
              </div>

              <button
                type="button"
                onClick={() => dismissLiveAdminOrderAlert(liveAdminOrderAlert.id)}
                aria-label="Dismiss incoming order alert"
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="font-display text-sm font-extrabold text-zinc-900 leading-snug">
                Order #{liveAdminOrderAlert.id.slice(-8)} · {liveAdminOrderAlert.shippingAddress.fullName}
              </h3>
              <p className="text-xs text-zinc-600 leading-relaxed mt-1">
                {unitCount} {unitCount === 1 ? 'item' : 'items'} ·{' '}
                <strong className="text-zinc-900">{formatINR(liveAdminOrderAlert.finalAmount)}</strong>{' '}
                ({liveAdminOrderAlert.paymentMethod}) · {liveAdminOrderAlert.shippingAddress.city}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => dismissLiveAdminOrderAlert(liveAdminOrderAlert.id)}
                className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 cursor-pointer"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => openAdminOrderNotification(liveAdminOrderAlert.id)}
                className="px-3.5 py-2 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Open &amp; Control Order</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  if (activeView === 'admin' || activeView === 'shop') {
    return null;
  }

  if (liveDeliveryAlert) {
    const digits = liveDeliveryAlert.deliveryCode.split('');
    return (
      <aside
        role="status"
        aria-live="polite"
        className="fixed top-20 right-4 left-4 sm:left-auto sm:w-96 z-40 no-print"
      >
        <div className="bg-white rounded-2xl shadow-2xl border border-emerald-200 overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-[#15803D] via-[#FC8019] to-indigo-600" />
          <div className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="w-7 h-7 rounded-lg bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
                  <Bike className="w-4 h-4" />
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#15803D] text-white text-[10px] font-bold uppercase tracking-wide">
                  Rider Out for Delivery
                </span>
              </div>

              <button
                type="button"
                onClick={() => dismissLiveDeliveryAlert(liveDeliveryAlert.id)}
                aria-label="Dismiss delivery code alert"
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="font-display text-sm font-extrabold text-zinc-900 leading-snug flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#FC8019]" />
                4-Digit Delivery Verification PIN
              </h3>
              <p className="text-xs text-zinc-600 leading-relaxed mt-1">
                Order <span className="font-mono font-bold text-zinc-800">{liveDeliveryAlert.orderId}</span>{' '}
                ({liveDeliveryAlert.itemCount} {liveDeliveryAlert.itemCount === 1 ? 'unit' : 'units'} ·{' '}
                {formatINR(liveDeliveryAlert.finalAmount)}) is on the way. Share this PIN with your rider at handover:
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 bg-emerald-50/80 border border-emerald-200 rounded-xl px-3.5 py-2.5">
              <div className="flex items-center gap-1.5" aria-label={`Delivery PIN ${liveDeliveryAlert.deliveryCode}`}>
                {digits.map((digit, idx) => (
                  <span
                    key={`${liveDeliveryAlert.id}_d_${idx}`}
                    className="w-8 h-9 rounded-lg bg-white border border-emerald-300 shadow-2xs flex items-center justify-center font-mono text-lg font-extrabold text-zinc-900 tabular-nums"
                  >
                    {digit}
                  </span>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  markDeliveryNotificationRead(liveDeliveryAlert.id);
                  dismissLiveDeliveryAlert(liveDeliveryAlert.id);
                  navigateTo('orders');
                }}
                className="px-3.5 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <span>Track Order</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  if (!liveDealAlert) {
    return null;
  }

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed top-20 right-4 left-4 sm:left-auto sm:w-96 z-40 no-print"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-orange-200 overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-[#FC8019] via-[#E23744] to-[#15803D]" />
        <div className="p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-7 h-7 rounded-lg bg-orange-100 text-[#FC8019] flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </span>
              {liveDealAlert.badge ? (
                <span className="px-2 py-0.5 rounded-md bg-[#FC8019] text-white text-[10px] font-bold uppercase tracking-wide">
                  {liveDealAlert.badge}
                </span>
              ) : (
                <span className="text-xs font-bold text-[#FC8019] uppercase tracking-wide">
                  Live Deal Alert
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => dismissLiveDealAlert(liveDealAlert.id)}
              aria-label="Dismiss deal alert"
              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <h3 className="font-display text-sm font-extrabold text-zinc-900 leading-snug">
              {liveDealAlert.title}
            </h3>
            <p className="text-xs text-zinc-600 leading-relaxed mt-1">
              {liveDealAlert.message}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
            {liveDealAlert.promoCode ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-900 text-white font-mono text-[11px] font-bold">
                <Tag className="w-3 h-3 text-[#FC8019]" />
                {liveDealAlert.promoCode}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => dismissLiveDealAlert(liveDealAlert.id)}
                className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 cursor-pointer"
              >
                Dismiss
              </button>
            )}

            <button
              type="button"
              onClick={() => openDealNotification(liveDealAlert)}
              className="ml-auto px-3.5 py-2 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>{liveDealAlert.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
