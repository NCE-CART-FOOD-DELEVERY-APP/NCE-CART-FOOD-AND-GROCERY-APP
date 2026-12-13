import React, { useEffect } from 'react';
import { FileText, Mail, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { APP_SUPPORT_EMAIL, type LegalTab } from '../types';

const LEGAL_TABS: Array<{
  id: LegalTab;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'privacy', label: 'Privacy Policy', Icon: ShieldCheck },
  { id: 'terms', label: 'Terms of Service', Icon: FileText },
  { id: 'refund', label: 'Refunds & Cancellations', Icon: RefreshCw },
];

export const LegalModal: React.FC = () => {
  const { activeOverlay, closeOverlay, legalTab, openLegalModal } = useStore();
  const isOpen = activeOverlay === 'legal';

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeOverlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeOverlay]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nce-legal-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeOverlay();
      }}
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-zinc-200 overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-3 bg-white">
          <div>
            <h2 id="nce-legal-modal-title" className="font-display text-lg font-extrabold text-zinc-900">
              NCE CART Legal &amp; Customer Policies
            </h2>
            <p className="text-xs text-zinc-500">
              Last updated Dec 2026 · Support:{' '}
              <a
                href={`mailto:${APP_SUPPORT_EMAIL}`}
                className="font-semibold text-[#FC8019] hover:underline"
              >
                {APP_SUPPORT_EMAIL}
              </a>
            </p>
          </div>
          <button
            type="button"
            onClick={closeOverlay}
            aria-label="Close legal modal"
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Policy Tabs */}
        <div className="px-6 py-2.5 bg-zinc-50 border-b border-zinc-200 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {LEGAL_TABS.map(({ id, label, Icon }) => {
            const active = legalTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => openLegalModal(id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-zinc-900 text-white'
                    : 'bg-white border border-zinc-200 text-zinc-700 hover:border-[#FC8019]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Policy Content */}
        <div className="p-6 overflow-y-auto space-y-4 text-sm text-zinc-700 leading-relaxed">
          {legalTab === 'privacy' && (
            <>
              <h3 className="font-display text-base font-bold text-zinc-900">
                Privacy Policy — How NCE CART Protects Your Data
              </h3>
              <p>
                NCE CART collects only the information needed to fulfill your food &amp; grocery orders:
                your name, verified Google/email account identifier, phone number, delivery addresses,
                and order history.
              </p>
              <div className="space-y-2">
                <p className="font-semibold text-zinc-900">1. Location &amp; Live Tracking</p>
                <p className="text-xs text-zinc-600">
                  Your delivery pincode and street address are shared solely with the kitchen partner and
                  assigned delivery rider handling your active order. When using live delivery maps or
                  city detection, browser geolocation is used only with your explicit permission.
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-zinc-900">2. Payments &amp; Security</p>
                <p className="text-xs text-zinc-600">
                  Online payments (UPI, Cards, NetBanking) are processed via PCI-DSS compliant Razorpay
                  checkout. NCE CART never stores your raw card numbers, CVV, or UPI PINs on our
                  servers.
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-zinc-900">3. Google Maps Platform Notice</p>
                <p className="text-xs text-zinc-600">
                  Interactive delivery route maps and ETA calculations may use Google Maps Platform
                  services, subject to{' '}
                  <a
                    href="https://maps.google.com/help/terms_maps/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#FC8019] font-semibold hover:underline"
                  >
                    Google Maps/Google Earth Additional Terms of Service
                  </a>{' '}
                  and the{' '}
                  <a
                    href="https://policies.google.com/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#FC8019] font-semibold hover:underline"
                  >
                    Google Privacy Policy
                  </a>
                  .
                </p>
              </div>
            </>
          )}

          {legalTab === 'terms' && (
            <>
              <h3 className="font-display text-base font-bold text-zinc-900">
                Terms of Service — Ordering, Partners &amp; Doorstep PIN
              </h3>
              <p>
                By placing an order or registering as a Shop Partner or Delivery Rider on NCE CART, you
                agree to accurate pricing, safe food handling, and verified handoff standards.
              </p>
              <div className="space-y-2">
                <p className="font-semibold text-zinc-900">1. Order Acceptance &amp; Delivery PIN</p>
                <p className="text-xs text-zinc-600">
                  Once your order is dispatched (&ldquo;Out for Delivery&rdquo;), a unique 4-digit
                  Delivery PIN is generated in your Orders &amp; Notifications tray. Share this PIN with
                  your delivery rider only after inspecting your package at the doorstep.
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-zinc-900">2. Kitchen &amp; Rider Partners</p>
                <p className="text-xs text-zinc-600">
                  Partner restaurants and cloud kitchens must maintain valid FSSAI/GST compliance, keep
                  menu stock updated, and fulfill accepted orders promptly. Delivery riders must carry
                  valid driving credentials and update live delivery progress accurately.
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-zinc-900">3. Map Services</p>
                <p className="text-xs text-zinc-600">
                  Estimated arrival times and road routes displayed on the live map are indicative and
                  subject to traffic, weather, and{' '}
                  <a
                    href="https://maps.google.com/help/terms_maps/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#FC8019] font-semibold hover:underline"
                  >
                    Google Maps Terms of Service
                  </a>
                  .
                </p>
              </div>
            </>
          )}

          {legalTab === 'refund' && (
            <>
              <h3 className="font-display text-base font-bold text-zinc-900">
                Cancellation &amp; Instant Freshness Refund Policy
              </h3>
              <p>
                NCE CART stands behind every meal and grocery item delivered to your doorstep.
              </p>
              <div className="space-y-2">
                <p className="font-semibold text-zinc-900">1. Order Cancellations</p>
                <p className="text-xs text-zinc-600">
                  You can cancel an order directly from <strong>My Orders</strong> while it is in
                  Ordered or Packed status. Prepaid orders cancelled prior to kitchen dispatch are
                  marked for full refund to your original payment source within 3–5 business days.
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-zinc-900">2. Quality Issues &amp; Missing Items</p>
                <p className="text-xs text-zinc-600">
                  If any grocery item arrives damaged, spoiled, or missing, use the{' '}
                  <strong>Report Quality Issue / Request Refund</strong> control on your delivered order
                  or write to{' '}
                  <a
                    href={`mailto:${APP_SUPPORT_EMAIL}`}
                    className="font-semibold text-[#FC8019] hover:underline"
                  >
                    {APP_SUPPORT_EMAIL}
                  </a>{' '}
                  with your Order ID for fast resolution.
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-zinc-900">3. Cash on Delivery (COD)</p>
                <p className="text-xs text-zinc-600">
                  COD orders require exact cash or UPI scan at doorstep handoff when providing your
                  4-digit delivery PIN. Eligible post-delivery refunds on COD orders are settled via UPI.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-3">
          <a
            href={`mailto:${APP_SUPPORT_EMAIL}?subject=NCE%20CART%20Support%20Inquiry`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-[#FC8019]"
          >
            <Mail className="w-3.5 h-3.5 text-[#FC8019]" />
            Contact {APP_SUPPORT_EMAIL}
          </a>
          <button
            type="button"
            onClick={closeOverlay}
            className="px-4 py-2 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-lg cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
