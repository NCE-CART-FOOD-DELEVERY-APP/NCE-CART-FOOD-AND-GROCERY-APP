import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  Eye,
  EyeOff,
  Megaphone,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  deleteDealNotificationById,
  saveDealNotification,
  toggleDealNotificationActive,
} from '../services/marketplaceService';
import { CATEGORIES, type CategoryName, type DealNotification } from '../types';
import { formatTimestampWithTime, sanitizeId } from '../utils/format';

type NotificationDraft = Omit<DealNotification, 'createdAt' | 'updatedAt'>;

interface NotificationTemplate {
  label: string;
  badge: string;
  title: string;
  message: string;
  promoCode: string;
  ctaLabel: string;
  targetCategory: CategoryName | 'All';
  dealsOnly: boolean;
}

const DEAL_TEMPLATES: NotificationTemplate[] = [
  {
    label: 'Biryani & Hot Meals 10% Off',
    badge: 'FLASH DEAL',
    title: 'Flat 10% Off Hot Biryani & Meals!',
    message:
      'Craving Hyderabadi Dum Biryani or Paneer specials? Apply NCE10 right now for instant 10% savings delivered in 20 mins.',
    promoCode: 'NCE10',
    ctaLabel: 'Order Biryani Deals',
    targetCategory: 'Biryani / Rice / Pulao',
    dealsOnly: false,
  },
  {
    label: 'Fresh Grocery ₹50 Cashback',
    badge: 'FRESH DROP',
    title: 'Save ₹50 on Farm-Fresh Produce & Dairy',
    message:
      'Stock up on fresh fruits, veggies & A2 milk! Use code FRESH50 on baskets ₹399+ and save ₹50 instantly.',
    promoCode: 'FRESH50',
    ctaLabel: 'Shop Fresh Produce',
    targetCategory: 'Fresh Produce',
    dealsOnly: false,
  },
  {
    label: 'Free Express Delivery Hour',
    badge: 'FREE DELIVERY',
    title: 'Zero Delivery Fee — Limited Time Alert!',
    message:
      'Skip the ₹49 delivery fee on any food or grocery order right now! Tap below to auto-apply FREESHIP at checkout.',
    promoCode: 'FREESHIP',
    ctaLabel: 'Claim Free Delivery',
    targetCategory: 'All',
    dealsOnly: true,
  },
  {
    label: 'Deal of the Day Specials',
    badge: 'TODAY ONLY',
    title: 'Today’s Top Price Drops Are Live!',
    message:
      'Handpicked bestsellers and chef combos at extra markdowns today. Grab your favourites before stocks sell out.',
    promoCode: 'NCE10',
    ctaLabel: 'View Today’s Deals',
    targetCategory: 'All',
    dealsOnly: true,
  },
];

const QUICK_PROMO_CHIPS = [
  { code: 'NCE10', hint: '10% Off' },
  { code: 'FRESH50', hint: '₹50 Off ₹399+' },
  { code: 'FREESHIP', hint: 'Free Delivery' },
  { code: 'WELCOME500', hint: '₹500 Off ₹2,999+' },
];

export const AdminNotificationManager: React.FC = () => {
  const { dealNotifications, dealNotificationsLoading, notify } = useStore();

  const [editing, setEditing] = useState<NotificationDraft | null>(null);
  const [isNew, setIsNew] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const liveCount = dealNotifications.filter((n) => n.isActive).length;

  const openNewNotification = (tpl?: NotificationTemplate) => {
    setIsNew(true);
    setEditing({
      id: `deal_notif_${Date.now()}`,
      badge: tpl?.badge ?? 'SPECIAL OFFER',
      title: tpl?.title ?? '',
      message: tpl?.message ?? '',
      promoCode: tpl?.promoCode ?? '',
      ctaLabel: tpl?.ctaLabel ?? 'Grab Deal',
      targetCategory: tpl?.targetCategory ?? 'All',
      dealsOnly: tpl?.dealsOnly ?? true,
      isActive: true,
    });
  };

  const openEditNotification = (notif: DealNotification) => {
    setIsNew(false);
    setEditing({
      id: notif.id,
      badge: notif.badge ?? '',
      title: notif.title,
      message: notif.message,
      promoCode: notif.promoCode ?? '',
      ctaLabel: notif.ctaLabel,
      targetCategory: notif.targetCategory,
      dealsOnly: Boolean(notif.dealsOnly),
      isActive: Boolean(notif.isActive),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;

    const title = editing.title.trim();
    const message = editing.message.trim();
    const ctaLabel = editing.ctaLabel.trim();

    if (title.length < 3 || title.length > 100) {
      notify('Notification headline must be between 3 and 100 characters', 'error');
      return;
    }
    if (message.length < 5 || message.length > 300) {
      notify('Notification message must be between 5 and 300 characters', 'error');
      return;
    }
    if (ctaLabel.length < 2 || ctaLabel.length > 40) {
      notify('Button label must be between 2 and 40 characters', 'error');
      return;
    }

    setSaving(true);
    try {
      await saveDealNotification(
        {
          ...editing,
          id: sanitizeId(editing.id),
          badge: editing.badge?.trim().slice(0, 32),
          title,
          message,
          promoCode: editing.promoCode?.trim().toUpperCase().slice(0, 24),
          ctaLabel,
        },
        isNew
      );
      notify(
        isNew
          ? editing.isActive
            ? 'Deal alert sent live to all shoppers!'
            : 'Deal alert saved as draft (paused)'
          : 'Deal notification updated'
      );
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Control Bar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#FC8019]" />
            Deal Alerts &amp; Shopper Notifications
          </h2>
          <p className="text-sm text-slate-600">
            {liveCount > 0
              ? `${liveCount} active deal alert${liveCount > 1 ? 's' : ''} showing right now in customers’ Notification Bell & live Deal Popup.`
              : 'Send instant deal alerts to attract customers—every live alert pops up for active shoppers and stays in their Bell Center.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => openNewNotification()}
          className="px-4 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-xl inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Send Deal Notification
        </button>
      </section>

      {/* 1-Click Deal Alert Templates */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-[#FC8019]" />
          Quick Deal Templates (click to customize &amp; broadcast immediately)
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {DEAL_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => openNewNotification(tpl)}
              className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-[#FC8019] hover:bg-orange-50/40 transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-orange-100 text-[#FC8019] text-[10px] font-bold uppercase tracking-wide">
                  {tpl.badge}
                </span>
                {tpl.promoCode && (
                  <span className="font-mono text-[11px] font-bold text-emerald-700">
                    {tpl.promoCode}
                  </span>
                )}
              </div>
              <p className="text-sm font-bold text-slate-900 leading-snug">{tpl.label}</p>
              <p className="text-xs text-slate-500 line-clamp-2">{tpl.message}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Published & Paused Notifications List */}
      {dealNotificationsLoading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          Loading deal notifications...
        </div>
      ) : dealNotifications.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <BellRing className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <p className="text-base font-bold text-slate-900">No deal notifications sent yet</p>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Use a quick template above or click <strong>Send Deal Notification</strong> to broadcast flash discounts, promo codes, or free delivery alerts to shoppers.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {dealNotifications.map((n) => (
            <article
              key={n.id}
              className={`bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                n.isActive ? 'border-slate-200' : 'border-slate-200 opacity-75'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                        n.isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {n.isActive ? 'Live to Shoppers' : 'Paused'}
                    </span>
                    {n.badge && (
                      <span className="px-2 py-0.5 rounded-md bg-orange-50 text-[#FC8019] border border-orange-200 text-[11px] font-bold uppercase tracking-wide">
                        {n.badge}
                      </span>
                    )}
                    {n.promoCode && (
                      <span className="px-2 py-0.5 rounded-md bg-zinc-900 text-white font-mono text-[11px] font-bold">
                        {n.promoCode}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatTimestampWithTime(n.createdAt)}
                  </span>
                </div>

                <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                  {n.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>

                <div className="text-[11px] text-slate-500 pt-1 flex items-center gap-2 flex-wrap">
                  <span>
                    CTA: <strong className="text-slate-800">{n.ctaLabel}</strong>
                  </span>
                  <span>·</span>
                  <span>
                    Opens:{' '}
                    <strong className="text-slate-800">
                      {n.targetCategory}
                      {n.dealsOnly ? ' (Deals)' : ''}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={busyId === n.id}
                  onClick={async () => {
                    setBusyId(n.id);
                    try {
                      await toggleDealNotificationActive(n.id, !n.isActive);
                      notify(
                        n.isActive
                          ? 'Deal alert paused for shoppers'
                          : 'Deal alert is now live for shoppers'
                      );
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    n.isActive
                      ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                  }`}
                >
                  {n.isActive ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Live
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Paused
                    </>
                  )}
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditNotification(n)}
                    className="px-3 py-2 text-xs font-semibold text-slate-700 hover:text-[#FC8019] hover:bg-orange-50 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>

                  {confirmDeleteId === n.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busyId === n.id}
                        onClick={async () => {
                          setBusyId(n.id);
                          try {
                            await deleteDealNotificationById(n.id);
                            setConfirmDeleteId(null);
                            notify('Deal notification deleted', 'info');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-2.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(n.id)}
                      className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      aria-label={`Delete ${n.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Compose / Edit Deal Notification Modal */}
      {editing && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setEditing(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-orange-100 text-[#FC8019] flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </span>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {isNew ? 'Send Live Deal Notification' : 'Edit Deal Notification'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close notification composer"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live Shopper Alert Preview */}
            <div className="rounded-xl border border-orange-200 bg-gradient-to-br from-orange-50/90 via-white to-amber-50/70 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#FC8019] flex items-center gap-1">
                  <BellRing className="w-3.5 h-3.5" />
                  Live Customer Alert Preview
                </span>
                {editing.badge?.trim() && (
                  <span className="px-2 py-0.5 rounded bg-[#FC8019] text-white text-[10px] font-bold uppercase">
                    {editing.badge.trim()}
                  </span>
                )}
              </div>
              <p className="font-display text-sm font-extrabold text-slate-900">
                {editing.title.trim() || 'Your deal headline will appear here'}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {editing.message.trim() ||
                  'Write a punchy offer message telling shoppers what discount or combo is live right now.'}
              </p>
              <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                {editing.promoCode?.trim() ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-900 text-white font-mono text-[11px] font-bold">
                    <Tag className="w-3 h-3 text-[#FC8019]" />
                    Code: {editing.promoCode.trim().toUpperCase()}
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">No promo code attached</span>
                )}
                <span className="px-3 py-1.5 rounded-lg bg-[#FC8019] text-white text-xs font-bold">
                  {editing.ctaLabel.trim() || 'Grab Deal'} →
                </span>
              </div>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Alert Tag / Badge (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={editing.badge || ''}
                    onChange={(e) => setEditing({ ...editing, badge: e.target.value })}
                    placeholder="e.g., FLASH DEAL or WEEKEND OFFER"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Promo Code to Auto-Apply (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={editing.promoCode || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, promoCode: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g., NCE10, FRESH50, FREESHIP"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm uppercase"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {QUICK_PROMO_CHIPS.map((chip) => (
                      <button
                        key={chip.code}
                        type="button"
                        onClick={() => setEditing({ ...editing, promoCode: chip.code })}
                        className="px-2 py-0.5 rounded bg-slate-100 hover:bg-orange-50 hover:text-[#FC8019] text-[10px] font-semibold text-slate-700 cursor-pointer"
                      >
                        {chip.code} ({chip.hint})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Notification Headline
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={100}
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    placeholder="e.g., Flat 10% Off Tonight’s Biryani & Paneer Combos!"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Deal Message
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    maxLength={300}
                    value={editing.message}
                    onChange={(e) => setEditing({ ...editing, message: e.target.value })}
                    placeholder="Tell customers about the offer, savings, and fast delivery..."
                    className="w-full p-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Action Button Label
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    value={editing.ctaLabel}
                    onChange={(e) => setEditing({ ...editing, ctaLabel: e.target.value })}
                    placeholder="e.g., Grab Deal"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Opens Category When Tapped
                  </label>
                  <select
                    value={editing.targetCategory}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        targetCategory: e.target.value as CategoryName | 'All',
                      })
                    }
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="All">All Menu &amp; Grocery</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-6 flex-wrap pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editing.isActive)}
                    onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                    className="accent-[#FC8019]"
                  />
                  Send Live Now (shows in Bell &amp; Popup)
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editing.dealsOnly)}
                    onChange={(e) => setEditing({ ...editing, dealsOnly: e.target.checked })}
                    className="accent-[#FC8019]"
                  />
                  Filter to Deal of the Day items on click
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-[#FC8019] hover:bg-[#E86F0C] disabled:opacity-60 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {saving ? 'Sending...' : isNew ? 'Broadcast Deal Alert' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
