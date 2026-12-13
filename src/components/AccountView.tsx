import React, { useEffect, useState } from 'react';
import { ArrowLeft, Bike, CheckCircle2, Loader2, LocateFixed, MapPin, Plus, Sparkles, Store, Trash2, User as UserIcon } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { deleteAddress, saveAddress, updateUserProfile } from '../services/marketplaceService';
import type { AddressType, DietaryPreference, GenderType } from '../types';
import { lookupPincode, sanitizeId } from '../utils/format';
import { detectCurrentLocation } from '../utils/location';

export const AccountView: React.FC = () => {
  const {
    user,
    userProfile,
    myShop,
    shopOpenOrders,
    myRider,
    riderAvailableOrders,
    addresses,
    setDeliveryPincode,
    navigateTo,
    goBack,
    setShowAuthModal,
    setShowCompleteProfileModal,
    needsProfileCompletion,
    refreshUserProfile,
    notify,
  } = useStore();

  const [displayName, setDisplayName] = useState(userProfile?.displayName || user?.displayName || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [alternatePhone, setAlternatePhone] = useState(userProfile?.alternatePhone || '');
  const [dateOfBirth, setDateOfBirth] = useState(userProfile?.dateOfBirth || '');
  const [gender, setGender] = useState<GenderType>(userProfile?.gender || 'Prefer not to say');
  const [dietaryPreference, setDietaryPreference] = useState<DietaryPreference>(
    userProfile?.dietaryPreference || 'All'
  );
  const [deliveryInstructions, setDeliveryInstructions] = useState(
    userProfile?.deliveryInstructions || ''
  );
  const [defaultPincode, setDefaultPincode] = useState(userProfile?.defaultPincode || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [addrForm, setAddrForm] = useState({
    fullName: '',
    phone: '',
    pincode: '',
    street: '',
    landmark: '',
    city: '',
    state: '',
    addressType: 'Home' as AddressType,
    deliveryInstructions: '',
  });

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName || user?.displayName || '');
      setPhone(userProfile.phone || '');
      setAlternatePhone(userProfile.alternatePhone || '');
      setDateOfBirth(userProfile.dateOfBirth || '');
      setGender(userProfile.gender || 'Prefer not to say');
      setDietaryPreference(userProfile.dietaryPreference || 'All');
      setDeliveryInstructions(userProfile.deliveryInstructions || '');
      setDefaultPincode(userProfile.defaultPincode || '');
    }
  }, [userProfile, user?.displayName]);

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-14 text-center">
        <UserIcon className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-slate-900">Sign in to manage your account</h1>
        <button
          type="button"
          onClick={() => setShowAuthModal(true)}
          className="mt-5 px-6 py-2.5 bg-[#FC8019] text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Sign in with Google
        </button>
      </main>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      notify('Full name must be at least 2 characters', 'error');
      return;
    }
    if (!/^[6-9][0-9]{9}$/.test(phone.trim())) {
      notify('Enter a valid 10-digit Indian mobile number starting with 6–9', 'error');
      return;
    }
    if (alternatePhone.trim() && !/^[6-9][0-9]{9}$/.test(alternatePhone.trim())) {
      notify('Alternate mobile must be a valid 10-digit Indian number', 'error');
      return;
    }
    if (defaultPincode && !/^[1-9][0-9]{5}$/.test(defaultPincode.trim())) {
      notify('Default pincode must be a valid 6-digit Indian pincode', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      const loc = defaultPincode ? lookupPincode(defaultPincode) : null;
      const cleanName = displayName.trim();
      const cleanPhone = phone.trim();
      const cleanAlt = alternatePhone.trim();
      const cleanDob = dateOfBirth.trim();
      const cleanInstr = deliveryInstructions.trim();
      const cleanPin = defaultPincode.trim();
      const completed = Boolean(cleanPhone && addresses.length > 0);

      await updateUserProfile(user.uid, {
        displayName: cleanName,
        phone: cleanPhone,
        alternatePhone: cleanAlt,
        dateOfBirth: cleanDob,
        gender,
        dietaryPreference,
        deliveryInstructions: cleanInstr,
        defaultPincode: cleanPin,
        defaultCity: loc?.city || '',
        profileCompleted: completed,
      });
      if (loc) setDeliveryPincode(loc.pincode);
      refreshUserProfile({
        ...(userProfile || { uid: user.uid, email: user.email || '', displayName: cleanName }),
        displayName: cleanName,
        phone: cleanPhone,
        alternatePhone: cleanAlt || undefined,
        dateOfBirth: cleanDob || undefined,
        gender,
        dietaryPreference,
        deliveryInstructions: cleanInstr || undefined,
        defaultPincode: cleanPin || undefined,
        defaultCity: loc?.city,
        profileCompleted: completed,
      });
      notify('Identity & delivery profile updated');
    } catch {
      notify('Could not update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[6-9][0-9]{9}$/.test(addrForm.phone.trim())) {
      notify('Enter a valid 10-digit Indian mobile number', 'error');
      return;
    }
    if (!/^[1-9][0-9]{5}$/.test(addrForm.pincode.trim())) {
      notify('Enter a valid 6-digit pincode', 'error');
      return;
    }
    const id = sanitizeId(`addr_${Date.now()}`);
    await saveAddress(
      user.uid,
      {
        id,
        fullName: addrForm.fullName.trim(),
        phone: addrForm.phone.trim(),
        pincode: addrForm.pincode.trim(),
        street: addrForm.street.trim(),
        landmark: addrForm.landmark.trim() || undefined,
        city: addrForm.city.trim(),
        state: addrForm.state.trim(),
        addressType: addrForm.addressType,
        deliveryInstructions: addrForm.deliveryInstructions.trim() || undefined,
        isDefault: addresses.length === 0,
      },
      true
    );
    setShowAddForm(false);
    setAddrForm({
      fullName: '',
      phone: '',
      pincode: '',
      street: '',
      landmark: '',
      city: '',
      state: '',
      addressType: 'Home',
      deliveryInstructions: '',
    });
    notify('Delivery address saved');
  };

  return (
    <main className="max-w-5xl mx-auto px-4 lg:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            My Identity & Delivery Profile
          </h1>
        </div>
        {!needsProfileCompletion && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg w-fit">
            <CheckCircle2 className="w-4 h-4" />
            Delivery Profile Complete
          </span>
        )}
      </div>

      {needsProfileCompletion && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-amber-950 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-600" />
              Complete your mobile number & primary delivery address
            </p>
            <p className="text-xs text-amber-900">
              Finish your identity and doorstep delivery setup once for 1-tap express grocery and meal orders.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCompleteProfileModal(true)}
            className="px-4 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-semibold rounded-xl shrink-0 cursor-pointer"
          >
            Complete Guided Setup
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-orange-50/75 border border-orange-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#FC8019] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-slate-900">
                {myShop
                  ? `Shop Partner: ${myShop.shopName} (${myShop.status})`
                  : 'Own a Restaurant or Shop?'}
              </p>
              <p className="text-xs text-slate-600">
                {myShop
                  ? `${myShop.shopType} · ${myShop.isOpen ? 'Open for live order broadcasts' : 'Currently paused'}${myShop.isOpen && myShop.status === 'Active' && shopOpenOrders.length > 0 ? ` · ${shopOpenOrders.length} incoming alerts` : ''}`
                  : 'Register your restaurant or grocery shop to manage menu items and fulfill live orders.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('shop')}
            className="px-4 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-xl shrink-0 cursor-pointer"
          >
            {myShop ? 'Open Shop Dashboard' : 'Register Your Shop'}
          </button>
        </div>

        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
              <Bike className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-slate-900">
                {myRider
                  ? `Rider Partner: ${myRider.fullName} (${myRider.status})`
                  : 'Deliver With NCE CART?'}
              </p>
              <p className="text-xs text-slate-600">
                {myRider
                  ? `${myRider.vehicleType} · ${myRider.isOnline ? 'On Duty' : 'Off Duty'}${myRider.status === 'Active' && riderAvailableOrders.length > 0 ? ` · ${riderAvailableOrders.length} pickups nearby` : ''}`
                  : 'Claim nearby ready pickups, stream live GPS tracking, and complete doorstep PIN deliveries.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('rider')}
            className="px-4 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl shrink-0 cursor-pointer"
          >
            {myRider ? 'Open Rider Portal' : 'Join as Rider'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Profile Form */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-orange-50 text-[#FC8019] flex items-center justify-center font-bold">
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-bold text-slate-900 truncate">{displayName || 'Shopper'}</p>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Mobile *</label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="9876543210"
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Alternate Mobile</label>
                <input
                  type="tel"
                  maxLength={10}
                  value={alternatePhone}
                  onChange={(e) => setAlternatePhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="Optional"
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth</label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as GenderType)}
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                >
                  <option value="Prefer not to say">Prefer not to say</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Dietary Preference</label>
                <select
                  value={dietaryPreference}
                  onChange={(e) => setDietaryPreference(e.target.value as DietaryPreference)}
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                >
                  <option value="All">All Items</option>
                  <option value="Veg">Veg</option>
                  <option value="Vegan">Vegan</option>
                  <option value="Non-Veg">Non-Veg</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Pincode</label>
                <input
                  type="text"
                  maxLength={6}
                  value={defaultPincode}
                  onChange={(e) => setDefaultPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="560001"
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Rider Delivery Instructions
              </label>
              <input
                type="text"
                maxLength={200}
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                placeholder="e.g., Leave at security gate or call on arrival"
                className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full h-10 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              {savingProfile ? 'Saving...' : 'Save Identity Profile'}
            </button>
          </form>
        </section>

        {/* Saved Addresses */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#FC8019]" />
              Saved Delivery Addresses ({addresses.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                if (!showAddForm) {
                  setAddrForm((prev) => ({
                    ...prev,
                    fullName: prev.fullName || displayName,
                    phone: prev.phone || phone,
                    deliveryInstructions: prev.deliveryInstructions || deliveryInstructions,
                  }));
                }
                setShowAddForm((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FC8019] hover:underline cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {showAddForm ? 'Close Form' : 'Add Address'}
            </button>
          </div>

          {showAddForm && (
            <form onSubmit={handleCreateAddress} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <button
                type="button"
                disabled={detectingGps}
                onClick={async () => {
                  setDetectingGps(true);
                  try {
                    const detected = await detectCurrentLocation();
                    setAddrForm((p) => ({
                      ...p,
                      pincode: detected.pincode || p.pincode,
                      city: detected.city || p.city,
                      state: detected.state || p.state,
                      street: detected.street || p.street,
                      landmark: detected.landmark || p.landmark,
                    }));
                    if (detected.pincode) {
                      setDeliveryPincode(detected.pincode, {
                        city: detected.city,
                        state: detected.state,
                      });
                    }
                    notify(
                      detected.pincode
                        ? `Detected location: ${detected.city || detected.pincode}`
                        : 'Location detected! Please verify your 6-digit pincode.',
                      detected.pincode ? 'success' : 'info'
                    );
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Unable to detect GPS location.', 'error');
                  } finally {
                    setDetectingGps(false);
                  }
                }}
                className="w-full h-9 px-3 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FC8019] rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {detectingGps ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Detecting GPS Location...
                  </>
                ) : (
                  <>
                    <LocateFixed className="w-3.5 h-3.5" />
                    Detect Current Location (GPS)
                  </>
                )}
              </button>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="Recipient Full Name"
                  value={addrForm.fullName}
                  onChange={(e) => setAddrForm((p) => ({ ...p, fullName: e.target.value }))}
                  className="h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm"
                />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  placeholder="10-Digit Mobile"
                  value={addrForm.phone}
                  onChange={(e) => setAddrForm((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))}
                  className="h-9 px-3 bg-white border border-slate-300 rounded-lg font-mono text-sm"
                />
                <input
                  type="text"
                  required
                  maxLength={6}
                  placeholder="6-Digit Pincode"
                  value={addrForm.pincode}
                  onChange={(e) => {
                    const pin = e.target.value.replace(/\D/g, '');
                    const loc = lookupPincode(pin);
                    setAddrForm((p) => ({
                      ...p,
                      pincode: pin,
                      city: loc ? loc.city : p.city,
                      state: loc ? loc.state : p.state,
                    }));
                  }}
                  className="h-9 px-3 bg-white border border-slate-300 rounded-lg font-mono text-sm"
                />
                <select
                  value={addrForm.addressType}
                  onChange={(e) => setAddrForm((p) => ({ ...p, addressType: e.target.value as AddressType }))}
                  className="h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  <option value="Home">Home</option>
                  <option value="Work">Work</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <input
                type="text"
                required
                minLength={5}
                placeholder="Flat / House No., Building, Street, Locality"
                value={addrForm.street}
                onChange={(e) => setAddrForm((p) => ({ ...p, street: e.target.value }))}
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm"
              />
              <input
                type="text"
                maxLength={120}
                placeholder="Nearby Landmark (Optional)"
                value={addrForm.landmark}
                onChange={(e) => setAddrForm((p) => ({ ...p, landmark: e.target.value }))}
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="City"
                  value={addrForm.city}
                  onChange={(e) => setAddrForm((p) => ({ ...p, city: e.target.value }))}
                  className="h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="State"
                  value={addrForm.state}
                  onChange={(e) => setAddrForm((p) => ({ ...p, state: e.target.value }))}
                  className="h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <input
                type="text"
                maxLength={200}
                placeholder="Rider Delivery Instructions (Optional)"
                value={addrForm.deliveryInstructions}
                onChange={(e) => setAddrForm((p) => ({ ...p, deliveryInstructions: e.target.value }))}
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-[#FC8019] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Save Address
              </button>
            </form>
          )}

          {addresses.length === 0 ? (
            <p className="text-sm text-slate-500">
              No saved addresses yet. Add a delivery address for faster one-click express checkout.
            </p>
          ) : (
            <div className="space-y-3">
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="border border-slate-200 rounded-xl p-4 flex items-start justify-between gap-4"
                >
                  <div className="text-sm">
                    <p className="font-bold text-slate-900">
                      {addr.fullName} · <span className="text-xs font-semibold text-[#FC8019]">{addr.addressType}</span>
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      {addr.street}
                      {addr.landmark ? ` (Near ${addr.landmark})` : ''}, {addr.city}, {addr.state} —{' '}
                      <span className="font-mono">{addr.pincode}</span>
                    </p>
                    <p className="text-xs text-slate-500 font-mono mt-1">Mobile: +91 {addr.phone}</p>
                    {addr.deliveryInstructions && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        Note: {addr.deliveryInstructions}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Delete address"
                    onClick={async () => {
                      await deleteAddress(user.uid, addr.id);
                      notify('Address removed', 'info');
                    }}
                    className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

