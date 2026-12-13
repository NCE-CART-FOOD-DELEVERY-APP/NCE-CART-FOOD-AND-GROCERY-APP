import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  Bike,
  CheckCircle2,
  KeyRound,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  PhoneCall,
  Power,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  dispatchOrderByRider,
  saveRiderAccount,
  updateRiderOnlineState,
  updateRiderOrderTracking,
  verifyDeliveryCodeAndComplete,
} from '../services/marketplaceService';
import type { Order, RiderLocation, RiderVehicleType } from '../types';
import { formatINR, formatTimestampWithTime, lookupPincode } from '../utils/format';
import { detectCurrentLocation } from '../utils/location';
import { LiveDeliveryMap } from './LiveDeliveryMap';
import { ProductImage } from './ProductImage';

const VEHICLE_TYPES: RiderVehicleType[] = ['Bike', 'Scooter', 'EV Scooter', 'Cycle'];

function formatTelHref(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `tel:+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `tel:+${digits}`;
  return `tel:+${digits}`;
}

export const RiderPortalView: React.FC = () => {
  const {
    user,
    userProfile,
    myRider,
    myRiderLoaded,
    riderAvailableOrders,
    riderMyOrders,
    claimingRiderOrderId,
    acceptOrderAsRider,
    requestBrowserNotificationPermission,
    goBack,
    setShowAuthModal,
    notify,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'queue' | 'deliveries' | 'profile'>('queue');
  const [deliveriesFilter, setDeliveriesFilter] = useState<'active' | 'history'>('active');

  // Registration / profile form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleType, setVehicleType] = useState<RiderVehicleType>('Bike');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [isOnline, setIsOnline] = useState(true);
  const [savingRider, setSavingRider] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);

  // Delivery actions + Live GPS sharing state
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [codPaidFlags, setCodPaidFlags] = useState<Record<string, boolean>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [sharingGpsOrderId, setSharingGpsOrderId] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastGpsPushAtRef = useRef<number>(0);
  const riderMyOrdersRef = useRef<Order[]>(riderMyOrders);
  const myRiderRef = useRef(myRider);

  useEffect(() => {
    riderMyOrdersRef.current = riderMyOrders;
  }, [riderMyOrders]);

  useEffect(() => {
    myRiderRef.current = myRider;
  }, [myRider]);

  useEffect(() => {
    if (myRider) {
      setFullName(myRider.fullName);
      setPhone(myRider.phone);
      setVehicleType(myRider.vehicleType);
      setVehicleNumber(myRider.vehicleNumber || '');
      setCity(myRider.city);
      setPincode(myRider.pincode);
      setIsOnline(myRider.isOnline);
    } else if (user) {
      setFullName((prev) => prev || userProfile?.displayName || user.displayName || '');
      setPhone((prev) => prev || userProfile?.phone || '');
      setPincode((prev) => prev || userProfile?.defaultPincode || '');
      setCity((prev) => prev || userProfile?.defaultCity || '');
    }
  }, [myRider, user, userProfile]);

  const stopGpsSharing = () => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = null;
    setSharingGpsOrderId(null);
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!sharingGpsOrderId) return;
    const tracked = riderMyOrders.find((o) => o.id === sharingGpsOrderId);
    const isTrackableStatus =
      tracked &&
      (tracked.status === 'Packed' ||
        tracked.status === 'Shipped' ||
        tracked.status === 'Out for Delivery');
    if (!myRider || myRider.status !== 'Active' || !isTrackableStatus) {
      stopGpsSharing();
    }
  }, [myRider, riderMyOrders, sharingGpsOrderId]);

  const activeDeliveries = useMemo(
    () =>
      riderMyOrders.filter(
        (o) => o.status !== 'Delivered' && o.status !== 'Cancelled' && o.status !== 'Return Requested'
      ),
    [riderMyOrders]
  );

  const pastDeliveries = useMemo(
    () =>
      riderMyOrders.filter(
        (o) => o.status === 'Delivered' || o.status === 'Cancelled' || o.status === 'Return Requested'
      ),
    [riderMyOrders]
  );

  const visibleDeliveries = deliveriesFilter === 'active' ? activeDeliveries : pastDeliveries;

  const startLiveGpsForOrder = (orderId: string) => {
    if (!myRiderRef.current || myRiderRef.current.status !== 'Active') {
      notify('Live GPS sharing requires an active rider account.', 'error');
      return;
    }
    const targetOrder = riderMyOrdersRef.current.find((o) => o.id === orderId);
    if (
      !targetOrder ||
      (targetOrder.status !== 'Packed' &&
        targetOrder.status !== 'Shipped' &&
        targetOrder.status !== 'Out for Delivery')
    ) {
      notify('Live GPS sharing is only available for active deliveries.', 'error');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      notify('Browser geolocation is unavailable on this device.', 'error');
      return;
    }
    stopGpsSharing();
    setSharingGpsOrderId(orderId);
    lastGpsPushAtRef.current = 0;

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const currentOrder = riderMyOrdersRef.current.find((o) => o.id === orderId);
        if (
          !myRiderRef.current ||
          myRiderRef.current.status !== 'Active' ||
          !currentOrder ||
          (currentOrder.status !== 'Packed' &&
            currentOrder.status !== 'Shipped' &&
            currentOrder.status !== 'Out for Delivery')
        ) {
          stopGpsSharing();
          return;
        }
        const now = Date.now();
        if (now - lastGpsPushAtRef.current < 7000) return;
        lastGpsPushAtRef.current = now;
        const loc: RiderLocation = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          updatedAt: new Date(now).toISOString(),
        };
        void updateRiderOrderTracking(orderId, loc).catch(() => {
          // ignore transient GPS network failure
        });
      },
      (err) => {
        stopGpsSharing();
        notify(`GPS sharing stopped: ${err.message}`, 'error');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    );
    notify('Sharing live GPS location with customer map!');
  };

  const handleSaveRiderForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanName = fullName.trim();
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanPin = pincode.replace(/\D/g, '');
    const cleanCity = city.trim();

    if (cleanName.length < 2) {
      notify('Enter rider full name (min 2 characters)', 'error');
      return;
    }
    if (!/^[6-9][0-9]{9}$/.test(cleanPhone)) {
      notify('Enter a valid 10-digit Indian mobile number starting with 6–9', 'error');
      return;
    }
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      notify('Enter a valid 6-digit Indian pincode', 'error');
      return;
    }
    if (cleanCity.length < 2) {
      notify('Enter your operating city', 'error');
      return;
    }

    setSavingRider(true);
    try {
      const isNew = !myRider;
      await saveRiderAccount(
        user.uid,
        user.email || 'rider@ncecart.in',
        {
          fullName: cleanName,
          phone: cleanPhone,
          vehicleType,
          vehicleNumber: vehicleNumber.trim() || undefined,
          city: cleanCity,
          pincode: cleanPin,
          isOnline,
        },
        isNew
      );
      setActiveTab('queue');
      notify(isNew ? 'Rider account registered! Pickup queue unlocked.' : 'Rider profile updated.');
    } catch {
      notify('Could not save rider profile. Please check details.', 'error');
    } finally {
      setSavingRider(false);
    }
  };

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-12 pb-24 space-y-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-[#15803D]">
            NCE CART Express Fleet
          </span>
        </div>

        <section className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 text-center space-y-5 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-[#15803D] flex items-center justify-center mx-auto">
            <Bike className="w-7 h-7" />
          </div>
          <div className="space-y-2 max-w-lg mx-auto">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-900">
              Delivery Rider Partner Portal
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Sign in to register as an NCE CART express delivery partner. Accept ready kitchen pickups, broadcast live GPS location to the customer map, and verify doorstep 4-digit PINs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="px-6 py-3 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-bold rounded-xl cursor-pointer transition-colors"
          >
            Sign in with Google to Join Fleet
          </button>
        </section>
      </main>
    );
  }

  if (!myRiderLoaded) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#15803D] mx-auto" />
        <p className="text-sm font-semibold text-zinc-600">Loading Rider Partner Portal...</p>
      </main>
    );
  }

  const renderRiderForm = (isEditingExisting: boolean) => (
    <section className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-8 shadow-xs space-y-6">
      <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#15803D] flex items-center justify-center shrink-0">
            <Bike className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-zinc-900">
              {isEditingExisting ? 'Update Delivery Rider Profile' : 'Delivery Rider Registration'}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
              Start accepting packed orders for express delivery and real-time GPS tracking.
            </p>
          </div>
        </div>
        {isEditingExisting && (
          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer shrink-0"
          >
            Back to Queue
          </button>
        )}
      </div>

      <form onSubmit={handleSaveRiderForm} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">Full Name *</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Vikram Singh"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">
              10-Digit Mobile *
            </label>
            <input
              type="tel"
              required
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="9876543210"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            />
          </div>

          <div className="sm:col-span-2">
            <span className="block text-xs font-bold text-zinc-700 mb-2">Vehicle Type *</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {VEHICLE_TYPES.map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => setVehicleType(vt)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    vehicleType === vt
                      ? 'border-[#15803D] bg-emerald-50 text-[#15803D]'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                  }`}
                >
                  {vt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">
              Vehicle Plate Number (Optional)
            </label>
            <input
              type="text"
              maxLength={24}
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
              placeholder="KA01AB1234"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              disabled={detectingGps}
              onClick={async () => {
                setDetectingGps(true);
                try {
                  const detected = await detectCurrentLocation();
                  if (detected.pincode) setPincode(detected.pincode);
                  if (detected.city) setCity(detected.city);
                  notify(
                    detected.pincode
                      ? `Zone detected: ${detected.city || detected.pincode}`
                      : 'GPS detected — confirm city and pincode.'
                  );
                } catch (err) {
                  notify(
                    err instanceof Error ? err.message : 'Unable to detect GPS zone.',
                    'error'
                  );
                } finally {
                  setDetectingGps(false);
                }
              }}
              className="w-full h-11 px-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {detectingGps ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LocateFixed className="w-4 h-4" />
              )}
              Detect Zone via GPS
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">Zone Pincode *</label>
            <input
              type="text"
              required
              maxLength={6}
              value={pincode}
              onChange={(e) => {
                const pin = e.target.value.replace(/\D/g, '').slice(0, 6);
                setPincode(pin);
                const loc = lookupPincode(pin);
                if (loc) setCity(loc.city);
              }}
              placeholder="560001"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1.5">Operating City *</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Bengaluru"
              className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            />
          </div>
        </div>

        <label className="flex items-center gap-3 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
          <input
            type="checkbox"
            checked={isOnline}
            onChange={(e) => setIsOnline(e.target.checked)}
            className="w-4 h-4 accent-[#15803D]"
          />
          <div>
            <p className="text-xs font-bold text-zinc-900">On Duty · Available for Express Pickups</p>
            <p className="text-[11px] text-zinc-600">
              See all Packed &amp; ready-to-pick orders across NCE CART kitchens.
            </p>
          </div>
        </label>

        <button
          type="submit"
          disabled={savingRider}
          className="w-full h-12 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {savingRider ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Saving Rider Profile...
            </>
          ) : isEditingExisting ? (
            'Save Rider Changes'
          ) : (
            'Join Fleet & View Pickups'
          )}
        </button>
      </form>
    </section>
  );

  if (!myRider) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-6 pb-24 space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-[#15803D]">
            Signed in as {user.email}
          </span>
        </div>
        {renderRiderForm(false)}
      </main>
    );
  }

  const renderAssignedOrderCard = (o: Order) => {
    const canTrackGps =
      o.status === 'Packed' || o.status === 'Shipped' || o.status === 'Out for Delivery';
    const isFinished = !canTrackGps;
    const isSharingGps = sharingGpsOrderId === o.id;
    const totalUnits = o.items.reduce((s, it) => s + it.quantity, 0);

    return (
      <article key={o.id} className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="bg-zinc-50 border-b border-zinc-200 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-bold text-zinc-900">#{o.id.slice(-8)}</span>
              <span className="px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-[#FC8019] text-[10px] font-bold">
                {o.status}
              </span>
              {o.acceptedByShopName && (
                <span className="inline-flex items-center gap-1 text-zinc-600 font-semibold">
                  <Store className="w-3.5 h-3.5 text-[#FC8019]" />
                  Pickup: {o.acceptedByShopName}
                </span>
              )}
            </div>
            <p className="text-zinc-500 tabular-nums">
              {totalUnits} {totalUnits === 1 ? 'item' : 'items'} · {formatINR(o.finalAmount)} (
              {o.paymentMethod}: {o.paymentStatus})
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {formatTelHref(o.shippingAddress.phone) && (
              <a
                href={formatTelHref(o.shippingAddress.phone)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                Call Customer
              </a>
            )}
            {canTrackGps && myRider.status === 'Active' && (
              <button
                type="button"
                onClick={() => (isSharingGps ? stopGpsSharing() : startLiveGpsForOrder(o.id))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                  isSharingGps
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white border-zinc-300 text-zinc-800 hover:bg-zinc-50'
                }`}
              >
                <Navigation className="w-3.5 h-3.5" />
                {isSharingGps ? 'Live GPS Active (Stop)' : 'Share Live GPS'}
              </button>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-1 text-zinc-600">
              <p className="font-bold text-zinc-900 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#E23744]" />
                Drop to {o.shippingAddress.fullName} ({o.shippingAddress.addressType})
              </p>
              <p>
                {o.shippingAddress.street}
                {o.shippingAddress.landmark ? ` (Near ${o.shippingAddress.landmark})` : ''},{' '}
                {o.shippingAddress.city} - {o.shippingAddress.pincode}
              </p>
            </div>

            {!isFinished && (o.status === 'Packed' || o.status === 'Shipped') && (
              <button
                type="button"
                disabled={busyOrderId === o.id}
                onClick={async () => {
                  setBusyOrderId(o.id);
                  try {
                    const code = await dispatchOrderByRider(o, o.riderLocation);
                    startLiveGpsForOrder(o.id);
                    notify(
                      code
                        ? `Dispatched #${o.id.slice(-8)}! 4-digit PIN sent to customer.`
                        : `Order #${o.id.slice(-8)} is Out for Delivery!`
                    );
                  } catch {
                    notify('Could not mark Out for Delivery.', 'error');
                  } finally {
                    setBusyOrderId(null);
                  }
                }}
                className="px-4 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
              >
                <Bike className="w-4 h-4" />
                Out for Delivery (Send PIN)
              </button>
            )}
          </div>

          {!isFinished && o.status === 'Out for Delivery' && !o.deliveryCodeVerified && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const entered = (pinInputs[o.id] || '').trim();
                if (o.deliveryCode && entered.length !== 4) {
                  notify('Enter the customer’s 4-digit delivery PIN', 'error');
                  return;
                }
                setBusyOrderId(o.id);
                try {
                  const collectCod =
                    o.paymentMethod === 'COD' &&
                    o.paymentStatus === 'Pending' &&
                    (codPaidFlags[o.id] ?? true);
                  if (sharingGpsOrderId === o.id) stopGpsSharing();
                  await verifyDeliveryCodeAndComplete(o, entered, collectCod);
                  notify(`Order #${o.id.slice(-8)} delivered successfully!`);
                } catch (err) {
                  notify(
                    err instanceof Error ? err.message : 'Incorrect 4-digit delivery PIN.',
                    'error'
                  );
                } finally {
                  setBusyOrderId(null);
                }
              }}
              className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-bold text-zinc-900 inline-flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5 text-[#FC8019]" />
                  Doorstep PIN:
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinInputs[o.id] || ''}
                  onChange={(e) =>
                    setPinInputs((prev) => ({
                      ...prev,
                      [o.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                    }))
                  }
                  placeholder="4-digit PIN"
                  className="w-32 h-9 px-3 rounded-xl border border-zinc-300 bg-white font-mono text-sm font-extrabold tracking-[0.2em] text-center"
                />
                {o.paymentMethod === 'COD' && o.paymentStatus === 'Pending' && (
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={codPaidFlags[o.id] ?? true}
                      onChange={(e) =>
                        setCodPaidFlags((prev) => ({ ...prev, [o.id]: e.target.checked }))
                      }
                      className="accent-[#15803D]"
                    />
                    <span>Collected Cash {formatINR(o.finalAmount)}</span>
                  </label>
                )}
              </div>

              <button
                type="submit"
                disabled={busyOrderId === o.id}
                className="h-9 px-4 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Verify PIN &amp; Complete Delivery
              </button>
            </form>
          )}

          {!isFinished && (
            <LiveDeliveryMap
              order={o}
              activeStageIndex={o.status === 'Out for Delivery' ? 3 : o.status === 'Shipped' ? 2 : 1}
              isSimulated={false}
            />
          )}
        </div>
      </article>
    );
  };

  return (
    <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 pb-24 space-y-6">
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="mt-0.5 p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-zinc-900">
                Rider: {myRider.fullName}
              </h1>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                  myRider.status === 'Active'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {myRider.status}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
              {myRider.vehicleType}
              {myRider.vehicleNumber ? ` (${myRider.vehicleNumber})` : ''} · {myRider.city} (
              {myRider.pincode}) · +91 {myRider.phone}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={togglingOnline || myRider.status !== 'Active'}
            onClick={async () => {
              setTogglingOnline(true);
              try {
                await updateRiderOnlineState(myRider.id, !myRider.isOnline);
                notify(!myRider.isOnline ? 'You are now On Duty' : 'Switched to Off Duty', 'info');
              } catch {
                notify('Could not update duty state', 'error');
              } finally {
                setTogglingOnline(false);
              }
            }}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
              myRider.isOnline
                ? 'bg-emerald-50 border-emerald-300 text-[#15803D]'
                : 'bg-zinc-100 border-zinc-300 text-zinc-700'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {myRider.isOnline ? 'On Duty · Accepting Pickups' : 'Off Duty'}
          </button>

          <button
            type="button"
            onClick={() => void requestBrowserNotificationPermission()}
            className="min-h-[40px] px-3 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5 text-[#FC8019]" />
            Browser Alerts
          </button>
        </div>
      </div>

      {myRider.status === 'Suspended' && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-rose-800">
          <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <p>
            Your delivery partner account is temporarily suspended by NCE CART administration.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`p-4 rounded-2xl border text-left cursor-pointer flex items-center justify-between gap-3 ${
            activeTab === 'queue'
              ? 'border-[#FC8019] bg-orange-50/75 ring-2 ring-orange-100'
              : 'border-zinc-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-orange-100 text-[#FC8019] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-zinc-900">Pickup Queue</p>
              <p className="text-xs text-zinc-500">Ready orders to claim</p>
            </div>
          </div>
          <span className="font-display text-xl font-extrabold text-[#FC8019] tabular-nums">
            {myRider.status === 'Active' ? riderAvailableOrders.length : 0}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('deliveries')}
          className={`p-4 rounded-2xl border text-left cursor-pointer flex items-center justify-between gap-3 ${
            activeTab === 'deliveries'
              ? 'border-[#15803D] bg-emerald-50/75 ring-2 ring-emerald-100'
              : 'border-zinc-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
              <Bike className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-zinc-900">My Deliveries</p>
              <p className="text-xs text-zinc-500">Active &amp; completed drops</p>
            </div>
          </div>
          <span className="font-display text-xl font-extrabold text-[#15803D] tabular-nums">
            {activeDeliveries.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`p-4 rounded-2xl border text-left cursor-pointer flex items-center justify-between gap-3 ${
            activeTab === 'profile'
              ? 'border-zinc-900 bg-zinc-100/80 ring-2 ring-zinc-200'
              : 'border-zinc-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-zinc-100 text-zinc-700 flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-zinc-900">Rider Profile</p>
              <p className="text-xs text-zinc-500">Vehicle, zone &amp; phone</p>
            </div>
          </div>
        </button>
      </div>

      {activeTab === 'queue' && (
        <div className="space-y-4">
          {myRider.status !== 'Active' ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-sm text-zinc-500">
              Pickup queue is disabled while suspended.
            </div>
          ) : riderAvailableOrders.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-2">
              <Bike className="w-10 h-10 text-zinc-300 mx-auto" />
              <p className="font-display text-lg font-bold text-zinc-900">
                No unassigned pickups right now
              </p>
              <p className="text-xs text-zinc-500">
                When kitchens mark orders Packed or Shipped, they appear here for immediate pickup.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {riderAvailableOrders.map((o) => {
                const units = o.items.reduce((s, it) => s + it.quantity, 0);
                const claiming = claimingRiderOrderId === o.id;
                return (
                  <article
                    key={o.id}
                    className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold uppercase">
                            Ready for Pickup ({o.status})
                          </span>
                          <span className="font-mono text-xs font-bold text-zinc-800">
                            #{o.id.slice(-8)}
                          </span>
                          <span className="text-xs text-zinc-500">
                            · {formatTimestampWithTime(o.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-zinc-900">
                          {o.acceptedByShopName || 'NCE Kitchen'} → {o.shippingAddress.city} (
                          {o.shippingAddress.pincode})
                        </p>
                        <p className="text-xs text-zinc-600">
                          {units} {units === 1 ? 'item' : 'items'} · {formatINR(o.finalAmount)} (
                          {o.paymentMethod}) · Drop to {o.shippingAddress.street}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={claiming}
                        onClick={async () => {
                          const ok = await acceptOrderAsRider(o.id);
                          if (ok) {
                            setActiveTab('deliveries');
                            setDeliveriesFilter('active');
                          }
                        }}
                        className="min-h-[44px] px-5 bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {claiming ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        {claiming ? 'Claiming...' : 'Accept Pickup'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'deliveries' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 p-1 bg-zinc-200/70 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setDeliveriesFilter('active')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                deliveriesFilter === 'active' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
              }`}
            >
              Active Deliveries ({activeDeliveries.length})
            </button>
            <button
              type="button"
              onClick={() => setDeliveriesFilter('history')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                deliveriesFilter === 'history' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
              }`}
            >
              Completed ({pastDeliveries.length})
            </button>
          </div>

          {visibleDeliveries.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-sm text-zinc-500">
              {deliveriesFilter === 'active'
                ? 'Claim an order from Pickup Queue to start delivering.'
                : 'No completed deliveries yet.'}
            </div>
          ) : (
            <div className="space-y-4">{visibleDeliveries.map(renderAssignedOrderCard)}</div>
          )}
        </div>
      )}

      {activeTab === 'profile' && renderRiderForm(true)}
    </main>
  );
};
