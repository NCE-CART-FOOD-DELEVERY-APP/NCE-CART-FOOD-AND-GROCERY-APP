import React, { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Clock, MapPin, Navigation } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { submitServiceWaitlistRequest } from '../services/marketplaceService';

interface ServiceWaitlistCardProps {
  pincode: string;
  city?: string;
  closedShopNames?: string[];
  compact?: boolean;
  onChangePincodeClick?: () => void;
  className?: string;
}

export const ServiceWaitlistCard: React.FC<ServiceWaitlistCardProps> = ({
  pincode,
  city,
  closedShopNames = [],
  compact = false,
  onChangePincodeClick,
  className = '',
}) => {
  const { user, userProfile, serviceableZones, setDeliveryPincode, openOverlay, notify } =
    useStore();

  const [email, setEmail] = useState(user?.email || userProfile?.email || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [submitting, setSubmitting] = useState(false);
  const [submittedForKey, setSubmittedForKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!email && (user?.email || userProfile?.email)) {
      setEmail(user?.email || userProfile?.email || '');
    }
  }, [user?.email, userProfile?.email, email]);

  useEffect(() => {
    if (!phone && userProfile?.phone) {
      setPhone(userProfile.phone);
    }
  }, [userProfile?.phone, phone]);

  const cleanPin = pincode.replace(/\D/g, '').slice(0, 6);
  const hasSubmittedThisPin = submittedForKey === cleanPin && /^[1-9][0-9]{5}$/.test(cleanPin);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      setErrorMsg('Enter a valid 6-digit Indian pincode first.');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone && !/^[6-9][0-9]{9}$/.test(cleanPhone)) {
      setErrorMsg('Mobile number must be 10 digits starting with 6–9 (or leave blank).');
      return;
    }

    setSubmitting(true);
    try {
      await submitServiceWaitlistRequest({
        pincode: cleanPin,
        city,
        email: cleanEmail,
        phone: cleanPhone || undefined,
        userId: user?.uid,
      });
      setSubmittedForKey(cleanPin);
      notify(`Saved! We will inform ${cleanEmail} when service starts in ${cleanPin}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save notification request.';
      setErrorMsg(msg);
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-[#F59E0B]/40 bg-gradient-to-br from-[#FFFBEB] via-white to-[#FFF7ED] text-[#1C1917] shadow-sm ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      } ${className}`}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
            {closedShopNames.length > 0 ? (
              <Clock className="h-5 w-5" />
            ) : (
              <MapPin className="h-5 w-5" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#F59E0B]/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#B45309]">
                Pincode {cleanPin || '------'}
                {city && city !== 'India' ? ` · ${city}` : ''}
              </span>
              {closedShopNames.length > 0 && (
                <span className="rounded-md bg-[#E7E5E4] px-2 py-0.5 text-[11px] font-semibold text-[#57534E]">
                  Kitchen temporarily paused
                </span>
              )}
            </div>
            <h3 className={`mt-1.5 font-bold text-[#1C1917] ${compact ? 'text-sm' : 'text-base sm:text-lg'}`}>
              No service available here. We will inform you when we will be available.
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              {closedShopNames.length > 0
                ? `${closedShopNames.slice(0, 2).join(', ')} ${
                    closedShopNames.length > 2 ? `+${closedShopNames.length - 2} more` : ''
                  } serve${closedShopNames.length === 1 ? 's' : ''} this area, but ${
                    closedShopNames.length === 1 ? 'is' : 'are'
                  } currently closed. Leave your email below and we will notify you as soon as ordering opens.`
                : 'Orders can only be placed where an active, open partner restaurant is available. Leave your email below so we can notify you the moment we launch in your pincode.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => (onChangePincodeClick ? onChangePincodeClick() : openOverlay('pincode'))}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-[#E7E5E4] bg-white px-3.5 py-2 text-xs font-bold text-[#1C1917] shadow-xs transition hover:border-[#0B6E4F] hover:text-[#0B6E4F]"
        >
          <Navigation className="h-3.5 w-3.5" />
          Change Pincode
        </button>
      </div>

      {hasSubmittedThisPin ? (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-[#0B6E4F]/30 bg-[#ECFDF5] px-4 py-3 text-xs font-semibold text-[#065F46]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0B6E4F]" />
          <span>
            Request registered for <strong>{cleanPin}</strong>! We will notify{' '}
            <strong>{email.trim().toLowerCase()}</strong> as soon as service is available here.
          </span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter email for launch alert *"
              className="sm:col-span-5 rounded-xl border border-[#D6D3D1] bg-white px-3.5 py-2.5 text-xs font-medium text-[#1C1917] outline-none focus:border-[#0B6E4F]"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="Mobile (optional, 10 digits)"
              maxLength={10}
              className="sm:col-span-3 rounded-xl border border-[#D6D3D1] bg-white px-3.5 py-2.5 text-xs font-medium text-[#1C1917] outline-none focus:border-[#0B6E4F]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="sm:col-span-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B6E4F] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#08553D] disabled:opacity-60"
            >
              <BellRing className="h-3.5 w-3.5" />
              {submitting ? 'Saving...' : 'Inform Me When Available'}
            </button>
          </div>
          {errorMsg && <p className="text-xs font-semibold text-[#DC2626]">{errorMsg}</p>}
        </form>
      )}

      {serviceableZones.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#FDE68A] pt-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
            Live Restaurant Pincodes:
          </span>
          {serviceableZones.slice(0, 5).map((z) => (
            <button
              key={z.pincode}
              type="button"
              onClick={() => setDeliveryPincode(z.pincode, { city: z.city })}
              className="rounded-lg border border-[#D1FAE5] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#065F46] transition hover:bg-[#D1FAE5]"
            >
              {z.pincode} · {z.city} ({z.shopCount} open)
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
