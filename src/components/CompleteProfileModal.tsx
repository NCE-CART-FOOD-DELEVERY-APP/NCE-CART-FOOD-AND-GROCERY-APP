import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  LocateFixed,
  MapPin,
  Phone,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { saveAddress, updateUserProfile } from '../services/marketplaceService';
import type { AddressType, DietaryPreference, GenderType } from '../types';
import { lookupPincode, sanitizeId } from '../utils/format';
import { detectCurrentLocation } from '../utils/location';

const QUICK_INSTRUCTIONS = [
  'Call on arrival',
  'Leave at security gate',
  'Ring doorbell once',
  'Avoid plastic cutlery',
];

export const CompleteProfileModal: React.FC = () => {
  const {
    user,
    userProfile,
    addresses,
    deliveryLocation,
    setDeliveryPincode,
    showCompleteProfileModal,
    setShowCompleteProfileModal,
    profileStep: step,
    setProfileStep: setStep,
    goBack,
    refreshUserProfile,
    notify,
  } = useStore();

  const [saving, setSaving] = useState(false);

  // Step 1: Identity & Contact
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<GenderType>('Prefer not to say');
  const [dietaryPreference, setDietaryPreference] = useState<DietaryPreference>('All');

  // Step 2: Delivery Address & Instructions
  const [addressType, setAddressType] = useState<AddressType>('Home');
  const [pincode, setPincode] = useState(deliveryLocation.pincode);
  const [street, setStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState(deliveryLocation.city);
  const [stateName, setStateName] = useState(deliveryLocation.state);
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [detectingGps, setDetectingGps] = useState(false);

  useEffect(() => {
    if (!showCompleteProfileModal || !user) return;
    const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];
    setDisplayName(userProfile?.displayName || user.displayName || '');
    setPhone(userProfile?.phone || defaultAddr?.phone || '');
    setAlternatePhone(userProfile?.alternatePhone || '');
    setDateOfBirth(userProfile?.dateOfBirth || '');
    setGender(userProfile?.gender || 'Prefer not to say');
    setDietaryPreference(userProfile?.dietaryPreference || 'All');

    setAddressType(defaultAddr?.addressType || 'Home');
    const pin = defaultAddr?.pincode || userProfile?.defaultPincode || deliveryLocation.pincode;
    const loc = lookupPincode(pin);
    setPincode(pin);
    setStreet(defaultAddr?.street || '');
    setLandmark(defaultAddr?.landmark || '');
    setCity(defaultAddr?.city || loc?.city || deliveryLocation.city);
    setStateName(defaultAddr?.state || loc?.state || deliveryLocation.state);
    setDeliveryInstructions(
      defaultAddr?.deliveryInstructions || userProfile?.deliveryInstructions || ''
    );
  }, [showCompleteProfileModal, user, userProfile, addresses, deliveryLocation]);

  if (!showCompleteProfileModal || !user) return null;

  const pinLookup = lookupPincode(pincode);

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      notify('Please enter your full name (at least 2 characters)', 'error');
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
    setStep(2);
  };

  const handleDetectGps = async () => {
    setDetectingGps(true);
    try {
      const detected = await detectCurrentLocation();
      if (detected.pincode) {
        setPincode(detected.pincode);
        setDeliveryPincode(detected.pincode, {
          city: detected.city,
          state: detected.state,
        });
      }
      if (detected.city) setCity(detected.city);
      if (detected.state) setStateName(detected.state);
      if (detected.street) setStreet(detected.street);
      if (detected.landmark) setLandmark(detected.landmark);
      if (!detected.pincode) {
        notify('Location detected! Please verify your 6-digit pincode and street.', 'info');
      } else {
        notify(`Detected location: ${detected.city || detected.pincode}`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to detect GPS location.', 'error');
    } finally {
      setDetectingGps(false);
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      notify('Enter a valid 6-digit Indian pincode', 'error');
      return;
    }
    if (street.trim().length < 5) {
      notify('Enter your complete flat, building, and street address', 'error');
      return;
    }
    if (city.trim().length < 2 || stateName.trim().length < 2) {
      notify('Enter valid city and state names', 'error');
      return;
    }

    setSaving(true);
    try {
      const cleanName = displayName.trim().slice(0, 100);
      const cleanPhone = phone.trim();
      const cleanAltPhone = alternatePhone.trim();
      const cleanPincode = pincode.trim();
      const cleanCity = city.trim().slice(0, 80);
      const cleanState = stateName.trim().slice(0, 80);
      const cleanStreet = street.trim().slice(0, 250);
      const cleanLandmark = landmark.trim().slice(0, 120);
      const cleanInstructions = deliveryInstructions.trim().slice(0, 200);

      await updateUserProfile(user.uid, {
        displayName: cleanName,
        phone: cleanPhone,
        alternatePhone: cleanAltPhone,
        dateOfBirth: dateOfBirth.trim(),
        gender,
        dietaryPreference,
        deliveryInstructions: cleanInstructions,
        defaultPincode: cleanPincode,
        defaultCity: cleanCity,
        profileCompleted: true,
      });

      const existingDefault = addresses.find((a) => a.isDefault) || addresses[0];
      const addrId = existingDefault ? existingDefault.id : sanitizeId(`addr_${Date.now()}`);
      await saveAddress(
        user.uid,
        {
          id: addrId,
          fullName: cleanName,
          phone: cleanPhone,
          pincode: cleanPincode,
          street: cleanStreet,
          landmark: cleanLandmark || undefined,
          city: cleanCity,
          state: cleanState,
          addressType,
          deliveryInstructions: cleanInstructions || undefined,
          isDefault: true,
        },
        !existingDefault
      );

      refreshUserProfile({
        ...(userProfile || {
          uid: user.uid,
          email: user.email || '',
          displayName: cleanName,
        }),
        displayName: cleanName,
        phone: cleanPhone,
        ...(cleanAltPhone ? { alternatePhone: cleanAltPhone } : { alternatePhone: undefined }),
        ...(dateOfBirth.trim() ? { dateOfBirth: dateOfBirth.trim() } : { dateOfBirth: undefined }),
        gender,
        dietaryPreference,
        ...(cleanInstructions
          ? { deliveryInstructions: cleanInstructions }
          : { deliveryInstructions: undefined }),
        defaultPincode: cleanPincode,
        defaultCity: cleanCity,
        profileCompleted: true,
      });

      setDeliveryPincode(cleanPincode);
      setShowCompleteProfileModal(false);
      notify('Profile & delivery address saved! Express delivery unlocked.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save profile details';
      notify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setShowCompleteProfileModal(false);
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl border border-slate-200 my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-zinc-900 text-white px-6 py-5 relative shrink-0">
          <button
            type="button"
            onClick={() => setShowCompleteProfileModal(false)}
            aria-label="Finish later"
            className="absolute top-4 right-4 p-1.5 rounded-lg text-zinc-300 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 pr-8">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Google Account'}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-cover border-2 border-[#FC8019] shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#FC8019] text-white font-bold flex items-center justify-center shrink-0">
                {(user.displayName || 'N').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#FC8019] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Google Account Connected
              </p>
              <h2 className="font-display text-xl font-bold leading-snug">
                Complete Identity & Delivery Profile
              </h2>
              <p className="text-xs text-zinc-300 truncate">{user.email}</p>
            </div>
          </div>

          {/* Progress Stepper */}
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                if (step === 2) goBack();
              }}
              className={`px-3 py-2 rounded-lg flex items-center gap-2 transition-colors cursor-pointer ${
                step === 1
                  ? 'bg-white text-[#FC8019]'
                  : 'bg-white/15 text-zinc-300 hover:bg-white/20'
              }`}
            >
              <UserIcon className="w-3.5 h-3.5 shrink-0" />
              <span>1. Identity & Mobile</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (/^[6-9][0-9]{9}$/.test(phone.trim()) && displayName.trim().length >= 2) {
                  setStep(2);
                }
              }}
              className={`px-3 py-2 rounded-lg flex items-center gap-2 transition-colors cursor-pointer ${
                step === 2
                  ? 'bg-white text-[#FC8019]'
                  : 'bg-white/15 text-zinc-300 hover:bg-white/20'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>2. Delivery Address</span>
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-6 overflow-y-auto">
          {step === 1 ? (
            <form onSubmit={handleNextStep} className="space-y-4">
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                Add your verified mobile number and preferences so delivery riders can reach you smoothly for 15–25 min orders.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name (for Identity & Packaging Label) *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Primary Mobile Number *
                  </label>
                  <div className="flex">
                    <span className="h-10 px-2.5 bg-slate-100 border border-r-0 border-slate-300 rounded-l-lg text-xs font-mono font-semibold text-slate-600 flex items-center">
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="9876543210"
                      className="flex-1 h-10 px-3 border border-slate-300 rounded-r-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019] min-w-0"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Alternate / Backup Number
                  </label>
                  <div className="flex">
                    <span className="h-10 px-2.5 bg-slate-100 border border-r-0 border-slate-300 rounded-l-lg text-xs font-mono font-semibold text-slate-600 flex items-center">
                      +91
                    </span>
                    <input
                      type="tel"
                      maxLength={10}
                      value={alternatePhone}
                      onChange={(e) => setAlternatePhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="Optional backup number"
                      className="flex-1 h-10 px-3 border border-slate-300 rounded-r-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019] min-w-0"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date of Birth (Optional)
                  </label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Gender (Optional)
                  </label>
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Food & Grocery Dietary Preference
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['All', 'Veg', 'Vegan', 'Non-Veg'] as const).map((pref) => (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => setDietaryPreference(pref)}
                      className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                        dietaryPreference === pref
                          ? 'border-[#FC8019] bg-orange-50 text-[#FC8019]'
                          : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {pref === 'All' ? 'All Items' : pref}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setShowCompleteProfileModal(false)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Skip for now
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl inline-flex items-center gap-2 cursor-pointer"
                >
                  Next: Delivery Address
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleCompleteSubmit} className="space-y-4">
              <button
                type="button"
                disabled={detectingGps}
                onClick={handleDetectGps}
                className="w-full h-10 px-4 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FC8019] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {detectingGps ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Detecting GPS Location...
                  </>
                ) : (
                  <>
                    <LocateFixed className="w-4 h-4" />
                    Detect Current Location (GPS)
                  </>
                )}
              </button>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Save Address As *
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Home', 'Work', 'Other'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setAddressType(type)}
                        className={`h-10 rounded-lg border text-xs font-semibold cursor-pointer ${
                          addressType === type
                            ? 'border-[#FC8019] bg-orange-50 text-[#FC8019]'
                            : 'border-slate-300 text-slate-600'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    6-Digit Pincode *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => {
                      const pin = e.target.value.replace(/\D/g, '');
                      setPincode(pin);
                      const loc = lookupPincode(pin);
                      if (loc) {
                        setCity(loc.city);
                        setStateName(loc.state);
                      }
                    }}
                    placeholder="560001"
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  />
                  {pinLookup && (
                    <p className="mt-1 text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Express {pinLookup.estimatedMinutes} mins in {pinLookup.city}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Flat / House No., Floor, Building, Street & Locality *
                </label>
                <input
                  type="text"
                  required
                  minLength={5}
                  maxLength={250}
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="Flat 402, Palm Grove Residency, 100 Feet Road, Indiranagar"
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nearby Landmark (Helps Rider Locate Faster)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g., Opposite Indiranagar Metro Pillar 42"
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Delivery Instructions for Rider (Optional)
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {QUICK_INSTRUCTIONS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setDeliveryInstructions(chip)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                        deliveryInstructions === chip
                          ? 'border-[#FC8019] bg-orange-50 text-[#FC8019]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  maxLength={200}
                  value={deliveryInstructions}
                  onChange={(e) => setDeliveryInstructions(e.target.value)}
                  placeholder="Any gate code, drop-off preference, or call instruction"
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                />
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl px-3.5 py-2.5">
                <Phone className="w-3.5 h-3.5 text-[#FC8019] shrink-0" />
                <span>
                  Rider contact set to <strong className="font-mono text-slate-800">+91 {phone}</strong>
                </span>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 ml-auto shrink-0" />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={goBack}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-bold rounded-xl cursor-pointer transition-colors"
                >
                  {saving ? 'Saving Profile...' : 'Save & Complete Profile'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
