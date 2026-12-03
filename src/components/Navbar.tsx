import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Clock,
  Heart,
  Info,
  Loader2,
  LocateFixed,
  LogOut,
  MapPin,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Tag,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { CATEGORIES } from '../types';
import { formatINR } from '../utils/format';
import { detectCurrentLocation } from '../utils/location';
import { ProductImage } from './ProductImage';

export const Navbar: React.FC = () => {
  const {
    user,
    isAdmin,
    products,
    cartItems,
    wishlistItems,
    deliveryLocation,
    setDeliveryPincode,
    activeView,
    filters,
    navigateTo,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
    setShowAuthModal,
    setShowCompleteProfileModal,
    activeOverlay,
    openOverlay,
    closeOverlay,
    needsProfileCompletion,
    logout,
  } = useStore();

  const [searchText, setSearchText] = useState(filters.searchQuery);
  const [searchFocused, setSearchFocused] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [pincodeInput, setPincodeInput] = useState(deliveryLocation.pincode);
  const [pincodeError, setPincodeError] = useState('');
  const [detectingGps, setDetectingGps] = useState(false);

  const showPincodeModal = activeOverlay === 'pincode';
  const mobileDrawerOpen = activeOverlay === 'mobileMenu';
  const showAboutModal = activeOverlay === 'about';

  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSearchText(filters.searchQuery);
  }, [filters.searchQuery]);

  useEffect(() => {
    setShowAccountMenu(false);
    setSearchFocused(false);
  }, [activeView, activeOverlay]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setShowAccountMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const totalCartQty = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const suggestions = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        return (
          p.title.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [products, searchText]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchText.trim()) {
      addRecentSearch(searchText.trim());
    }
    setSearchFocused(false);
    navigateTo('catalog', {
      category: 'All',
      query: searchText.trim(),
      dealsOnly: false,
    });
  };

  const handleApplyPincode = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = setDeliveryPincode(pincodeInput);
    if (!ok) {
      setPincodeError('Enter a valid 6-digit Indian pincode (e.g., 560001)');
      return;
    }
    setPincodeError('');
    closeOverlay();
  };

  const handleDetectGps = async () => {
    setDetectingGps(true);
    setPincodeError('');
    try {
      const detected = await detectCurrentLocation();
      if (detected.pincode) {
        setPincodeInput(detected.pincode);
        const ok = setDeliveryPincode(detected.pincode, {
          city: detected.city,
          state: detected.state,
        });
        if (ok) {
          closeOverlay();
          return;
        }
      }
      if (detected.city || detected.street) {
        setPincodeError(
          `Detected ${[detected.street, detected.city, detected.state].filter(Boolean).join(', ')}. Please enter your 6-digit pincode to confirm.`
        );
      } else {
        setPincodeError('GPS coordinates detected. Please enter your 6-digit pincode below.');
      }
    } catch (err) {
      setPincodeError(err instanceof Error ? err.message : 'Unable to detect GPS location.');
    } finally {
      setDetectingGps(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white border-b border-zinc-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.03)] no-print">
        <div className="max-w-[1440px] mx-auto px-4 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Brand Wordmark + Mobile Menu */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowAccountMenu(false);
                setSearchFocused(false);
                if (mobileDrawerOpen) {
                  closeOverlay();
                } else {
                  openOverlay('mobileMenu');
                }
              }}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FC8019] rounded-md"
            >
              <span className="w-9 h-9 rounded-xl bg-[#FC8019] text-white flex items-center justify-center shadow-xs">
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 6h15l-1.5 9h-12z" />
                  <path d="M6 6L4.5 3H2" />
                  <circle cx="9.5" cy="19.5" r="1.5" fill="currentColor" stroke="none" />
                  <circle cx="17.5" cy="19.5" r="1.5" fill="currentColor" stroke="none" />
                </svg>
              </span>
              <span className="font-display text-xl font-extrabold tracking-tight text-zinc-900">
                NCE CART
              </span>
            </button>
          </div>

          {/* Zone 2: Zomato-style Unified Location + Search Bar (Desktop) */}
          <div ref={searchWrapperRef} className="relative flex-1 max-w-2xl hidden md:block">
            <div className="flex items-center bg-[#F4F4F5] hover:bg-white focus-within:bg-white border border-zinc-200 focus-within:border-[#FC8019] rounded-xl transition-colors">
              <button
                type="button"
                onClick={() => {
                  setPincodeInput(deliveryLocation.pincode);
                  setPincodeError('');
                  openOverlay('pincode');
                }}
                className="flex items-center gap-1.5 pl-3.5 pr-3 py-2 text-left cursor-pointer whitespace-nowrap shrink-0 border-r border-zinc-200/80 hover:text-[#FC8019] transition-colors"
              >
                <MapPin className="w-4 h-4 text-[#E23744] shrink-0" />
                <span className="text-xs font-semibold text-zinc-800 max-w-[135px] truncate">
                  {deliveryLocation.city} · {deliveryLocation.pincode}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              </button>

              <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center min-w-0">
                <input
                  type="search"
                  value={searchText}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search for biryani, dosa, fresh produce, A2 milk..."
                  className="flex-1 h-10 px-3.5 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none min-w-0"
                />
                <button
                  type="submit"
                  aria-label="Search dishes and groceries"
                  className="h-10 px-3.5 text-zinc-500 hover:text-[#FC8019] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Search className="w-4 h-4" />
                </button>
              </form>
            </div>

            {/* Live Autocomplete & Recent Searches Dropdown */}
            {searchFocused && (suggestions.length > 0 || recentSearches.length > 0) && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white text-zinc-900 rounded-xl shadow-xl border border-zinc-200 overflow-hidden z-50">
                {searchText.trim().length > 0 && suggestions.length > 0 && (
                  <div className="py-2">
                    <div className="px-4 py-1 text-xs font-semibold text-zinc-400">
                      Dishes & Groceries
                    </div>
                    {suggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          addRecentSearch(item.title);
                          setSearchFocused(false);
                          navigateTo('product', { productId: item.id });
                        }}
                        className="w-full px-4 py-2 flex items-center gap-3 hover:bg-orange-50/50 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-11 h-9 rounded-lg bg-zinc-100 overflow-hidden shrink-0">
                          <ProductImage
                            src={item.images[0]}
                            alt={item.title}
                            category={item.category}
                            title={item.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-zinc-900 truncate">{item.title}</p>
                          <p className="text-xs text-zinc-500">
                            {item.brand} · {item.category}
                          </p>
                        </div>
                        <span className="text-sm font-bold text-zinc-900 tabular-nums shrink-0">
                          {formatINR(item.price)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {recentSearches.length > 0 && (
                  <div className="border-t border-zinc-100 py-2">
                    <div className="px-4 py-1 flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-400">
                        Recent Searches
                      </span>
                      <button
                        type="button"
                        onClick={clearRecentSearches}
                        className="text-xs font-semibold text-[#FC8019] hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                    {recentSearches.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setSearchText(q);
                          setSearchFocused(false);
                          navigateTo('catalog', { query: q, category: 'All' });
                        }}
                        className="w-full px-4 py-1.5 flex items-center gap-2.5 text-sm text-zinc-700 hover:bg-zinc-50 text-left cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate">{q}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Zone 3: Navigation Actions (Offers, Account, Cart) */}
          <div className="flex items-center gap-3 lg:gap-5 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('catalog', { category: 'All', query: '', dealsOnly: true })}
              className={`hidden xl:inline-flex items-center gap-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'catalog' && filters.dealsOnly
                  ? 'text-[#FC8019]'
                  : 'text-zinc-700 hover:text-[#FC8019]'
              }`}
            >
              <Tag className="w-4 h-4" />
              <span>Offers</span>
            </button>

            <button
              type="button"
              onClick={() => openOverlay('about')}
              className="hidden lg:inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-700 hover:text-[#FC8019] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Info className="w-4 h-4" />
              <span>About</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('wishlist')}
              aria-label="Wishlist"
              className={`hidden lg:inline-flex items-center gap-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'wishlist' ? 'text-[#E23744]' : 'text-zinc-700 hover:text-[#FC8019]'
              }`}
            >
              <Heart className="w-4 h-4" />
              <span>Saved</span>
              {wishlistItems.length > 0 && (
                <span className="text-xs font-mono text-zinc-500 tabular-nums">
                  ({wishlistItems.length})
                </span>
              )}
            </button>

            {/* Account Menu */}
            <div ref={accountMenuRef} className="relative">
              {user ? (
                <button
                  type="button"
                  onClick={() => setShowAccountMenu((v) => !v)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-zinc-100 text-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Account'}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full object-cover border border-zinc-200"
                    />
                  ) : (
                    <UserIcon className="w-4 h-4 text-zinc-700" />
                  )}
                  <span className="hidden sm:inline text-sm font-semibold max-w-[100px] truncate">
                    {user.displayName?.split(' ')[0] || 'Account'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAuthModal(true)}
                  className="px-3.5 py-2 border border-zinc-200 hover:border-[#FC8019] bg-white text-zinc-900 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                    />
                  </svg>
                  <span className="hidden sm:inline">Sign in</span>
                  <span className="sm:hidden">Sign in</span>
                </button>
              )}

              {showAccountMenu && user && (
                <div className="absolute right-0 top-full mt-2 w-64 bg-white text-zinc-900 rounded-xl shadow-xl border border-zinc-200 py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-zinc-100">
                    <p className="text-sm font-bold text-zinc-900 truncate">
                      {user.displayName || 'Shopper'}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">{user.email}</p>
                  </div>
                  {needsProfileCompletion && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        setShowCompleteProfileModal(true);
                      }}
                      className="w-full px-4 py-2.5 text-xs font-bold text-orange-950 bg-orange-50 hover:bg-orange-100 flex items-center justify-between cursor-pointer border-b border-orange-100"
                    >
                      <span>Complete Delivery Profile</span>
                      <span className="text-[#FC8019] underline">Setup</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountMenu(false);
                      navigateTo('account');
                    }}
                    className="w-full px-4 py-2.5 text-sm text-zinc-700 hover:bg-zinc-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <UserIcon className="w-4 h-4 text-zinc-400" />
                    My Profile & Addresses
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountMenu(false);
                      navigateTo('orders');
                    }}
                    className="w-full px-4 py-2.5 text-sm text-zinc-700 hover:bg-zinc-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Package className="w-4 h-4 text-zinc-400" />
                    My Orders
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountMenu(false);
                      navigateTo('wishlist');
                    }}
                    className="w-full px-4 py-2.5 text-sm text-zinc-700 hover:bg-zinc-50 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Heart className="w-4 h-4 text-zinc-400" />
                      Saved Items
                    </span>
                    <span className="text-xs font-mono text-zinc-500 tabular-nums">
                      {wishlistItems.length}
                    </span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        navigateTo('admin');
                      }}
                      className="w-full px-4 py-2.5 text-sm font-semibold text-[#FC8019] hover:bg-orange-50/70 flex items-center gap-2.5 cursor-pointer border-t border-zinc-100"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#FC8019]" />
                      Partner / Admin Portal
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountMenu(false);
                      void logout();
                    }}
                    className="w-full px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer border-t border-zinc-100"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>

            {/* Primary CTA: Cart Button */}
            <button
              type="button"
              onClick={() => navigateTo('cart')}
              className="flex items-center gap-2 px-3.5 py-2 bg-[#FC8019] hover:bg-[#E86F0C] text-white rounded-xl font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Cart</span>
              {totalCartQty > 0 && (
                <span className="font-mono text-xs bg-white text-[#FC8019] px-1.5 py-0.5 rounded-md tabular-nums leading-none">
                  {totalCartQty}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Location & Search Bar (Non-sticky to preserve mobile 15% sticky cap) */}
      <div className="md:hidden bg-white px-4 py-2.5 border-b border-zinc-200 space-y-2 no-print">
        <button
          type="button"
          onClick={() => {
            setPincodeInput(deliveryLocation.pincode);
            setPincodeError('');
            openOverlay('pincode');
          }}
          className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800"
        >
          <MapPin className="w-3.5 h-3.5 text-[#E23744] shrink-0" />
          <span>
            {deliveryLocation.city} · {deliveryLocation.pincode} · {deliveryLocation.estimatedMinutes} mins
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
        </button>

        <form onSubmit={handleSearchSubmit} className="flex items-center bg-[#F4F4F5] border border-zinc-200 rounded-xl overflow-hidden">
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search biryani, fresh fruits, dairy..."
            className="flex-1 h-9 px-3 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Search"
            className="h-9 px-3.5 text-zinc-600 hover:text-[#FC8019] flex items-center justify-center"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/60"
            onClick={closeOverlay}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10 overflow-y-auto">
            <div className="bg-zinc-900 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <p className="font-display font-extrabold text-lg text-[#FC8019]">NCE CART</p>
                <p className="text-xs text-zinc-300 truncate">
                  {user ? user.displayName || user.email : 'Express Food & Groceries'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeOverlay}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-zinc-100">
              <button
                type="button"
                onClick={() => {
                  setPincodeInput(deliveryLocation.pincode);
                  setPincodeError('');
                  openOverlay('pincode', { replace: true });
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-orange-50 text-left text-xs text-zinc-800 font-medium cursor-pointer"
              >
                <MapPin className="w-4 h-4 text-[#E23744] shrink-0" />
                <span>
                  {deliveryLocation.estimatedMinutes} mins · <strong>{deliveryLocation.city}</strong> ({deliveryLocation.pincode})
                </span>
              </button>
            </div>

            <div className="p-4 space-y-1">
              <p className="px-3 pb-1 text-xs font-semibold text-zinc-400">
                Browse Menu & Store
              </p>
              <button
                type="button"
                onClick={() => navigateTo('catalog', { category: 'All', query: '' })}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-zinc-900 hover:bg-zinc-50 cursor-pointer"
              >
                All Dishes & Groceries
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => navigateTo('catalog', { category: cat, query: '' })}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="p-4 border-t border-zinc-100 space-y-1 mt-auto">
              <button
                type="button"
                onClick={() => navigateTo('wishlist')}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-50 flex items-center gap-2.5 cursor-pointer"
              >
                <Heart className="w-4 h-4 text-zinc-400" />
                Saved Items ({wishlistItems.length})
              </button>
              <button
                type="button"
                onClick={() => navigateTo('orders')}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-50 flex items-center gap-2.5 cursor-pointer"
              >
                <Package className="w-4 h-4 text-zinc-400" />
                My Orders
              </button>
              <button
                type="button"
                onClick={() => openOverlay('about', { replace: true })}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-50 flex items-center gap-2.5 cursor-pointer"
              >
                <Info className="w-4 h-4 text-zinc-400" />
                About NCE CART
              </button>
              {user && needsProfileCompletion && (
                <button
                  type="button"
                  onClick={() => openOverlay('completeProfile', { replace: true })}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-xs font-bold text-orange-950 bg-orange-50 hover:bg-orange-100 flex items-center justify-between cursor-pointer"
                >
                  <span>Complete Identity & Delivery Profile</span>
                  <span className="text-[#FC8019] underline">Setup</span>
                </button>
              )}
              {user && (
                <button
                  type="button"
                  onClick={() => navigateTo('account')}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <UserIcon className="w-4 h-4 text-zinc-400" />
                  Profile & Addresses
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigateTo('admin')}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#FC8019] hover:bg-orange-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Partner / Admin Portal
                </button>
              )}
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    closeOverlay();
                    void logout();
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openOverlay('auth', { replace: true })}
                  className="w-full mt-2 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl cursor-pointer"
                >
                  Sign in with Google
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Pincode Modal */}
      {showPincodeModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) closeOverlay();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-zinc-200">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg font-bold text-zinc-900">Set Delivery Location</h2>
              <button
                type="button"
                onClick={closeOverlay}
                aria-label="Close pincode dialog"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-zinc-600 mb-4">
              Detect your current GPS location or enter your 6-digit Indian pincode for live 15–30 min delivery ETA.
            </p>
            <button
              type="button"
              disabled={detectingGps}
              onClick={handleDetectGps}
              className="w-full h-11 mb-3 px-4 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FC8019] rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {detectingGps ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Detecting GPS Location...
                </>
              ) : (
                <>
                  <LocateFixed className="w-4 h-4" />
                  Use Current Location (GPS)
                </>
              )}
            </button>
            <form onSubmit={handleApplyPincode} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={pincodeInput}
                  onChange={(e) => setPincodeInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g. 560001"
                  className="flex-1 h-11 px-3.5 border border-zinc-300 rounded-xl font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                />
                <button
                  type="submit"
                  className="px-5 h-11 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Apply
                </button>
              </div>
              {pincodeError && <p className="text-xs text-rose-600">{pincodeError}</p>}
            </form>
            <div className="mt-5 pt-4 border-t border-zinc-100">
              <p className="text-xs font-semibold text-zinc-500 mb-2">Popular Delivery Zones</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { pin: '560001', label: 'Bengaluru' },
                  { pin: '400001', label: 'Mumbai' },
                  { pin: '110001', label: 'New Delhi' },
                  { pin: '500001', label: 'Hyderabad' },
                  { pin: '600001', label: 'Chennai' },
                ].map((city) => (
                  <button
                    key={city.pin}
                    type="button"
                    onClick={() => {
                      setDeliveryPincode(city.pin);
                      closeOverlay();
                    }}
                    className="px-3 py-1.5 text-xs font-semibold bg-zinc-100 hover:bg-orange-50 hover:text-[#FC8019] text-zinc-700 rounded-lg transition-colors cursor-pointer"
                  >
                    {city.label} ({city.pin})
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* About NCE CART Modal */}
      {showAboutModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) closeOverlay();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55"
        >
          <div className="bg-white text-zinc-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-zinc-200 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-zinc-900">About NCE CART</h2>
              <button
                type="button"
                onClick={closeOverlay}
                aria-label="Close about dialog"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Express food &amp; grocery delivery across India—chef-prepared biryanis, tiffins, farm-fresh produce, A2 dairy, and artisan bakery delivered to your doorstep in 15–30 minutes.
            </p>
            <div className="bg-[#F8F8F8] border border-zinc-200/80 rounded-xl p-3.5 text-xs text-zinc-600 space-y-1">
              <p>Free express delivery on orders ₹499 and above (or with code FREESHIP).</p>
              <p>Promo codes: NCE10 (10% off) · FRESH50 (₹50 off ₹399+)</p>
            </div>
            <button
              type="button"
              onClick={closeOverlay}
              className="w-full py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
