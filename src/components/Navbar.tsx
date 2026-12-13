import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Bike,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  Heart,
  Info,
  KeyRound,
  Loader2,
  LocateFixed,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useAnimate } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { APP_SUPPORT_EMAIL, CATEGORIES } from '../types';
import { NCE_CART_LANDED_EVENT } from '../utils/flyToCart';
import { formatINR, formatTimestampWithTime } from '../utils/format';
import { detectCurrentLocation } from '../utils/location';
import { searchProductsWithCorrection } from '../utils/searchCorrection';
import { ProductImage } from './ProductImage';
import { ServiceWaitlistCard } from './ServiceWaitlistCard';

export const Navbar: React.FC = () => {
  const {
    user,
    isAdmin,
    myShop,
    isActiveShopPartner,
    shopOpenOrders,
    shopOrderNotifications,
    myRider,
    isActiveRider,
    riderAvailableOrders,
    claimingOrderId,
    acceptOrderAsShop,
    products,
    cartItems,
    wishlistItems,
    storefrontsLoaded,
    isCurrentLocationServiceable,
    availableStorefrontsAtLocation,
    serviceableZones,
    checkPincodeServiceability,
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
    activeDealNotifications,
    deliveryNotifications,
    readDeliveryNotifIds,
    adminOrderNotifications,
    readAdminOrderNotifIds,
    adminSoundEnabled,
    toggleAdminSound,
    testAdminOrderSound,
    unreadNotificationCount,
    readNotificationIds,
    markDeliveryNotificationRead,
    markAdminOrderNotifRead,
    dismissLiveDeliveryAlert,
    markAllNotificationsRead,
    openDealNotification,
    openAdminOrderNotification,
    openShopOrderNotification,
    openLegalModal,
  } = useStore();

  const [searchText, setSearchText] = useState(filters.searchQuery);
  const [searchFocused, setSearchFocused] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showNotificationsMenu, setShowNotificationsMenu] = useState(false);
  const [pincodeInput, setPincodeInput] = useState(deliveryLocation.pincode);
  const [pincodeError, setPincodeError] = useState('');
  const [pincodeInfo, setPincodeInfo] = useState('');
  const [detectingGps, setDetectingGps] = useState(false);
  const [cartLandedTick, setCartLandedTick] = useState(0);
  const [cartBtnScope, animateCartBtn] = useAnimate();

  const showPincodeModal = activeOverlay === 'pincode';
  const mobileDrawerOpen = activeOverlay === 'mobileMenu';
  const showAboutModal = activeOverlay === 'about';

  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const notificationsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSearchText(filters.searchQuery);
  }, [filters.searchQuery]);

  useEffect(() => {
    setShowAccountMenu(false);
    setShowNotificationsMenu(false);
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
      if (
        notificationsMenuRef.current &&
        !notificationsMenuRef.current.contains(e.target as Node)
      ) {
        setShowNotificationsMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const handleCartLanded = () => {
      setCartLandedTick((tick) => tick + 1);
      if (cartBtnScope.current) {
        void animateCartBtn(
          cartBtnScope.current,
          { scale: [1, 1.13, 0.95, 1.04, 1] },
          { duration: 0.38, ease: [0.22, 1, 0.36, 1] }
        );
      }
    };
    window.addEventListener(NCE_CART_LANDED_EVENT, handleCartLanded);
    return () => window.removeEventListener(NCE_CART_LANDED_EVENT, handleCartLanded);
  }, [animateCartBtn, cartBtnScope]);

  const totalCartQty = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const suggestionResult = useMemo(() => {
    const q = searchText.trim();
    if (!q) {
      return {
        items: [] as typeof products,
        wasCorrected: false,
        correctedQuery: '',
        originalQuery: '',
      };
    }
    const result = searchProductsWithCorrection(products, q);
    return {
      ...result,
      items: result.items.slice(0, 6),
    };
  }, [products, searchText]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchText.trim();
    if (raw) {
      addRecentSearch(suggestionResult.wasCorrected ? suggestionResult.correctedQuery : raw);
    }
    setSearchFocused(false);
    navigateTo('catalog', {
      category: 'All',
      query: raw,
      dealsOnly: false,
    });
  };

  const typedPincodeInfo = useMemo(
    () => checkPincodeServiceability(pincodeInput),
    [checkPincodeServiceability, pincodeInput]
  );

  const handleApplyPincode = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = setDeliveryPincode(pincodeInput);
    if (!ok) {
      setPincodeError('Enter a valid 6-digit Indian pincode (e.g., 560001)');
      setPincodeInfo('');
      return;
    }
    setPincodeError('');
    const info = checkPincodeServiceability(pincodeInput);
    if (!storefrontsLoaded || info.isServiceable) {
      setPincodeInfo('');
      closeOverlay();
    } else {
      setPincodeInfo('');
    }
  };

  const handleDetectGps = async () => {
    setDetectingGps(true);
    setPincodeError('');
    setPincodeInfo('');
    try {
      const detected = await detectCurrentLocation();
      if (detected.pincode) {
        setPincodeInput(detected.pincode);
        const ok = setDeliveryPincode(detected.pincode, {
          city: detected.city,
          state: detected.state,
        });
        if (ok) {
          const info = checkPincodeServiceability(detected.pincode);
          if (!storefrontsLoaded || info.isServiceable) {
            closeOverlay();
          }
          return;
        }
      }
      if (detected.city || detected.street) {
        setPincodeInfo(
          `Detected ${[detected.street, detected.city, detected.state].filter(Boolean).join(', ')}. Enter your 6-digit pincode below to confirm.`
        );
      } else {
        setPincodeInfo('GPS coordinates detected. Enter your 6-digit pincode below to confirm.');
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
        <div className="max-w-[1440px] mx-auto px-2.5 sm:px-4 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Zone 1: Brand Wordmark + Mobile Menu */}
          <div className="flex items-center gap-1 sm:gap-3 min-w-0">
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
              className="lg:hidden p-1.5 sm:p-2 -ml-1 sm:-ml-2 rounded-lg text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="flex items-center gap-1.5 sm:gap-2.5 whitespace-nowrap min-w-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FC8019] rounded-md"
            >
              <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-[#FC8019] text-white flex items-center justify-center shadow-xs shrink-0">
                <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 6h15l-1.5 9h-12z" />
                  <path d="M6 6L4.5 3H2" />
                  <circle cx="9.5" cy="19.5" r="1.5" fill="currentColor" stroke="none" />
                  <circle cx="17.5" cy="19.5" r="1.5" fill="currentColor" stroke="none" />
                </svg>
              </span>
              <span className="font-display text-[15px] sm:text-xl font-extrabold tracking-tight text-zinc-900 truncate">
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
                <MapPin
                  className={`w-4 h-4 shrink-0 ${
                    storefrontsLoaded && !isCurrentLocationServiceable
                      ? 'text-amber-600'
                      : 'text-[#E23744]'
                  }`}
                />
                <span className="text-xs font-semibold text-zinc-800 max-w-[155px] truncate">
                  {storefrontsLoaded && !isCurrentLocationServiceable
                    ? `No service · ${deliveryLocation.pincode}`
                    : `${deliveryLocation.city} · ${deliveryLocation.pincode}`}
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
            <AnimatePresence>
              {searchFocused && (suggestionResult.items.length > 0 || recentSearches.length > 0) && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.99 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute left-0 right-0 top-full mt-2 bg-white text-zinc-900 rounded-xl shadow-xl border border-zinc-200 overflow-hidden z-50 origin-top"
                >
                {searchText.trim().length > 0 && suggestionResult.items.length > 0 && (
                  <div className="py-2">
                    <div className="px-4 py-1 flex items-center justify-between gap-2 text-xs">
                      {suggestionResult.wasCorrected ? (
                        <span className="font-semibold text-[#FC8019]">
                          Showing matches for &ldquo;{suggestionResult.correctedQuery}&rdquo;
                        </span>
                      ) : (
                        <span className="font-semibold text-zinc-400">Dishes &amp; Groceries</span>
                      )}
                    </div>
                    {suggestionResult.items.map((item) => (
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
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Zone 3: Navigation Actions (Offers, Notifications, Account, Cart) */}
          <div className="flex items-center gap-1 sm:gap-3 lg:gap-5 shrink-0">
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

            {/* Deal Notifications Bell Center */}
            <div ref={notificationsMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowAccountMenu(false);
                  setShowNotificationsMenu((v) => !v);
                }}
                aria-label={`Deal notifications${unreadNotificationCount > 0 ? ` (${unreadNotificationCount} unread)` : ''}`}
                className={`relative p-2 rounded-xl transition-colors cursor-pointer ${
                  showNotificationsMenu
                    ? 'bg-orange-50 text-[#FC8019]'
                    : 'text-zinc-700 hover:bg-zinc-100 hover:text-[#FC8019]'
                }`}
              >
                <motion.span
                  className="inline-flex"
                  whileHover={unreadNotificationCount > 0 ? { rotate: [0, -12, 12, -8, 0] } : undefined}
                  transition={{ duration: 0.4 }}
                >
                  <Bell className="w-5 h-5" />
                </motion.span>
                <AnimatePresence>
                  {unreadNotificationCount > 0 && (
                    <motion.span
                      key={unreadNotificationCount}
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.4, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                      className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E23744] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs"
                    >
                      {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>

              <AnimatePresence>
                {showNotificationsMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="fixed sm:absolute right-4 sm:right-0 left-4 sm:left-auto top-16 sm:top-full sm:mt-2 sm:w-96 bg-white text-zinc-900 rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden z-50 origin-top-right"
                  >
                  <div className="px-4 py-3 border-b border-zinc-100 flex items-center justify-between gap-2 bg-zinc-50/70">
                    <div className="flex items-center gap-2">
                      <BellRing className="w-4 h-4 text-[#FC8019]" />
                      <span className="font-display text-sm font-bold text-zinc-900">
                        Notifications &amp; Alerts
                      </span>
                      {unreadNotificationCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-orange-100 text-[#FC8019] text-[10px] font-bold tabular-nums">
                          {unreadNotificationCount} New
                        </span>
                      )}
                    </div>
                    {unreadNotificationCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-semibold text-[#FC8019] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark read
                      </button>
                    )}
                  </div>

                  <div className="max-h-[70vh] overflow-y-auto divide-y divide-zinc-100">
                    {isAdmin && (
                      <div className="bg-orange-50/40 divide-y divide-orange-100/80">
                        <div className="px-4 py-2.5 flex items-center justify-between gap-2 bg-orange-50/90">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#FC8019] inline-flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Admin Order Queue ({adminOrderNotifications.length})
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={toggleAdminSound}
                              title={adminSoundEnabled ? 'Mute order sound alerts' : 'Enable order sound alerts'}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 border cursor-pointer transition-colors ${
                                adminSoundEnabled
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                  : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                              }`}
                            >
                              {adminSoundEnabled ? (
                                <Volume2 className="w-3 h-3" />
                              ) : (
                                <VolumeX className="w-3 h-3" />
                              )}
                              {adminSoundEnabled ? 'Sound On' : 'Muted'}
                            </button>
                            {adminSoundEnabled && (
                              <button
                                type="button"
                                onClick={testAdminOrderSound}
                                className="px-1.5 py-0.5 rounded-md bg-white border border-orange-200 text-[10px] font-bold text-[#FC8019] hover:bg-orange-100 cursor-pointer"
                              >
                                Test
                              </button>
                            )}
                          </div>
                        </div>

                        {adminOrderNotifications.length === 0 ? (
                          <div className="px-4 py-3 text-xs text-zinc-500 bg-white">
                            All active orders are delivered — notification bar cleared.
                          </div>
                        ) : (
                          adminOrderNotifications.map((order) => {
                            const isUnread = !readAdminOrderNotifIds.includes(order.id);
                            const unitCount = order.items.reduce((s, it) => s + it.quantity, 0);
                            return (
                              <div
                                key={order.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => {
                                  setShowNotificationsMenu(false);
                                  openAdminOrderNotification(order.id);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setShowNotificationsMenu(false);
                                    openAdminOrderNotification(order.id);
                                  }
                                }}
                                className={`w-full text-left px-4 py-3.5 hover:bg-orange-50 transition-colors cursor-pointer space-y-1.5 ${
                                  isUnread ? 'bg-orange-50/75' : 'bg-white'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {isUnread && (
                                      <span
                                        className="w-2 h-2 rounded-full bg-[#E23744] shrink-0"
                                        aria-label="New unseen order"
                                      />
                                    )}
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                                        order.status === 'Ordered'
                                          ? 'bg-[#FC8019] text-white'
                                          : 'bg-zinc-900 text-white'
                                      }`}
                                    >
                                      {order.status === 'Ordered' ? 'New Order' : order.status}
                                    </span>
                                    <span className="font-mono text-[11px] font-bold text-zinc-700">
                                      #{order.id.slice(-8)}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-zinc-400 shrink-0">
                                    {formatTimestampWithTime(order.createdAt)}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-bold text-zinc-900 truncate">
                                    {order.shippingAddress.fullName} · {order.shippingAddress.city}
                                  </p>
                                  <span className="text-xs font-extrabold text-zinc-900 tabular-nums shrink-0">
                                    {formatINR(order.finalAmount)}
                                  </span>
                                </div>

                                <p className="text-[11px] text-zinc-600 truncate">
                                  {unitCount} {unitCount === 1 ? 'item' : 'items'} ·{' '}
                                  {order.paymentMethod} ({order.paymentStatus})
                                </p>

                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  <span className="text-xs font-bold text-[#FC8019]">
                                    Click to Open &amp; Control Order →
                                  </span>
                                  {isUnread && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        markAdminOrderNotifRead(order.id);
                                      }}
                                      className="px-2 py-0.5 rounded bg-white border border-orange-200 text-[10px] font-bold text-zinc-700 hover:bg-orange-100 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3 text-[#15803D]" />
                                      Seen
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}

                    {isActiveShopPartner && (
                      <div className="bg-orange-50/40 divide-y divide-orange-100/80">
                        <div className="px-4 py-2.5 flex items-center justify-between gap-2 bg-orange-50/90">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#FC8019] inline-flex items-center gap-1.5 truncate">
                            <Store className="w-3.5 h-3.5 shrink-0" />
                            Shop Broadcasts ({shopOrderNotifications.length})
                          </span>
                          {!isAdmin && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={toggleAdminSound}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 border cursor-pointer transition-colors ${
                                  adminSoundEnabled
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                    : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                                }`}
                              >
                                {adminSoundEnabled ? (
                                  <Volume2 className="w-3 h-3" />
                                ) : (
                                  <VolumeX className="w-3 h-3" />
                                )}
                                {adminSoundEnabled ? 'Sound On' : 'Muted'}
                              </button>
                              {adminSoundEnabled && (
                                <button
                                  type="button"
                                  onClick={testAdminOrderSound}
                                  className="px-1.5 py-0.5 rounded-md bg-white border border-orange-200 text-[10px] font-bold text-[#FC8019] hover:bg-orange-100 cursor-pointer"
                                >
                                  Test
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {shopOrderNotifications.length === 0 ? (
                          <div className="px-4 py-3 text-xs text-zinc-500 bg-white">
                            {myShop?.isOpen
                              ? 'No pending broadcast or active shop orders right now.'
                              : 'Shop is paused — open your shop to receive broadcast orders.'}
                          </div>
                        ) : (
                          shopOrderNotifications.map((order) => {
                            const isUnread = !readAdminOrderNotifIds.includes(order.id);
                            const isUnassignedBroadcast =
                              order.status === 'Ordered' && !order.acceptedByShopId;
                            const unitCount = order.items.reduce((s, it) => s + it.quantity, 0);
                            return (
                              <div
                                key={`shop_notif_${order.id}`}
                                role="button"
                                tabIndex={0}
                                onClick={() => {
                                  setShowNotificationsMenu(false);
                                  openShopOrderNotification(order.id);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setShowNotificationsMenu(false);
                                    openShopOrderNotification(order.id);
                                  }
                                }}
                                className={`w-full text-left px-4 py-3.5 hover:bg-orange-50 transition-colors cursor-pointer space-y-1.5 ${
                                  isUnread ? 'bg-orange-50/75' : 'bg-white'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {isUnread && (
                                      <span className="w-2 h-2 rounded-full bg-[#E23744] shrink-0" />
                                    )}
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                                        isUnassignedBroadcast
                                          ? 'bg-[#FC8019] text-white'
                                          : 'bg-[#15803D] text-white'
                                      }`}
                                    >
                                      {isUnassignedBroadcast ? 'Broadcast · Accept Now' : order.status}
                                    </span>
                                    <span className="font-mono text-[11px] font-bold text-zinc-700">
                                      #{order.id.slice(-8)}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-zinc-400 shrink-0">
                                    {formatTimestampWithTime(order.createdAt)}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-bold text-zinc-900 truncate">
                                    {order.shippingAddress.fullName} · {order.shippingAddress.city}
                                  </p>
                                  <span className="text-xs font-extrabold text-zinc-900 tabular-nums shrink-0">
                                    {formatINR(order.finalAmount)}
                                  </span>
                                </div>

                                <p className="text-[11px] text-zinc-600 truncate">
                                  {unitCount} {unitCount === 1 ? 'item' : 'items'} ·{' '}
                                  {order.paymentMethod} ({order.paymentStatus})
                                </p>

                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  {isUnassignedBroadcast ? (
                                    <button
                                      type="button"
                                      disabled={claimingOrderId === order.id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setShowNotificationsMenu(false);
                                        void acceptOrderAsShop(order.id).then((ok) => {
                                          if (ok) navigateTo('shop');
                                        });
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      {claimingOrderId === order.id
                                        ? 'Claiming...'
                                        : 'Accept & Control'}
                                    </button>
                                  ) : (
                                    <span className="text-xs font-bold text-[#15803D]">
                                      Manage Order in Shop Panel →
                                    </span>
                                  )}
                                  {isUnread && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        markAdminOrderNotifRead(order.id);
                                      }}
                                      className="px-2 py-0.5 rounded bg-white border border-orange-200 text-[10px] font-bold text-zinc-700 hover:bg-orange-100 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3 text-[#15803D]" />
                                      Seen
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}

                    {deliveryNotifications.length > 0 && (
                      <div className="bg-emerald-50/45 divide-y divide-emerald-100/80">
                        <div className="px-4 py-2 flex items-center justify-between bg-emerald-50/90">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#15803D] inline-flex items-center gap-1.5">
                            <Bike className="w-3.5 h-3.5" />
                            Rider Delivery Codes ({deliveryNotifications.length})
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-700">
                            Share at Doorstep
                          </span>
                        </div>

                        {deliveryNotifications.map((dNotif) => {
                          const isUnread = !readDeliveryNotifIds.includes(dNotif.id);
                          return (
                            <button
                              key={dNotif.id}
                              type="button"
                              onClick={() => {
                                markDeliveryNotificationRead(dNotif.id);
                                dismissLiveDeliveryAlert(dNotif.id);
                                setShowNotificationsMenu(false);
                                navigateTo('orders');
                              }}
                              className={`w-full text-left px-4 py-3.5 hover:bg-emerald-50 transition-colors cursor-pointer space-y-2 ${
                                isUnread ? 'bg-emerald-50/70' : 'bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  {isUnread && (
                                    <span
                                      className="w-2 h-2 rounded-full bg-[#15803D] shrink-0"
                                      aria-label="Unread delivery alert"
                                    />
                                  )}
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-[#15803D] text-[10px] font-bold uppercase tracking-wide">
                                    Out for Delivery
                                  </span>
                                  <span className="font-mono text-[10px] font-bold text-zinc-600">
                                    #{dNotif.orderId.slice(-8)}
                                  </span>
                                </div>
                                <span className="text-[10px] text-zinc-400 shrink-0">
                                  {formatTimestampWithTime(dNotif.generatedAt)}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-3 bg-white border border-emerald-200 rounded-xl px-3 py-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-zinc-900 flex items-center gap-1">
                                    <KeyRound className="w-3.5 h-3.5 text-[#FC8019]" />
                                    Delivery PIN
                                  </p>
                                  <p className="text-[11px] text-zinc-500 truncate">
                                    {dNotif.itemCount} {dNotif.itemCount === 1 ? 'unit' : 'units'} ·{' '}
                                    {formatINR(dNotif.finalAmount)}
                                  </p>
                                </div>
                                <span className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white font-mono text-base font-extrabold tracking-[0.2em] tabular-nums shrink-0">
                                  {dNotif.deliveryCode}
                                </span>
                              </div>

                              <p className="text-xs font-bold text-[#15803D]">
                                Track Order &amp; Share PIN at Delivery →
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {(!isAdmin || adminOrderNotifications.length === 0) &&
                    (!isActiveShopPartner || shopOrderNotifications.length === 0) &&
                    deliveryNotifications.length === 0 &&
                    activeDealNotifications.length === 0 ? (
                      <div className="px-5 py-8 text-center space-y-2">
                        <Bell className="w-8 h-8 text-zinc-300 mx-auto" />
                        <p className="text-sm font-bold text-zinc-800">No notifications right now</p>
                        <p className="text-xs text-zinc-500">
                          Rider delivery PINs, live order alerts &amp; flash deals will appear here.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setShowNotificationsMenu(false);
                            navigateTo('catalog', { category: 'All', query: '', dealsOnly: true });
                          }}
                          className="mt-2 px-4 py-2 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-lg cursor-pointer"
                        >
                          Browse Today&apos;s Deals
                        </button>
                      </div>
                    ) : (
                      activeDealNotifications.map((notif) => {
                        const isUnread = !readNotificationIds.includes(notif.id);
                        return (
                          <button
                            key={notif.id}
                            type="button"
                            onClick={() => {
                              setShowNotificationsMenu(false);
                              openDealNotification(notif);
                            }}
                            className={`w-full text-left px-4 py-3.5 hover:bg-orange-50/50 transition-colors cursor-pointer space-y-1.5 ${
                              isUnread ? 'bg-orange-50/35' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isUnread && (
                                  <span
                                    className="w-2 h-2 rounded-full bg-[#FC8019] shrink-0"
                                    aria-label="Unread alert"
                                  />
                                )}
                                {notif.badge && (
                                  <span className="px-1.5 py-0.5 rounded bg-orange-100 text-[#FC8019] text-[10px] font-bold uppercase tracking-wide">
                                    {notif.badge}
                                  </span>
                                )}
                                {notif.promoCode && (
                                  <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-white font-mono text-[10px] font-bold">
                                    {notif.promoCode}
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-zinc-400 shrink-0">
                                {formatTimestampWithTime(notif.createdAt)}
                              </span>
                            </div>

                            <p className="text-sm font-bold text-zinc-900 leading-snug">
                              {notif.title}
                            </p>
                            <p className="text-xs text-zinc-600 leading-relaxed line-clamp-2">
                              {notif.message}
                            </p>

                            <p className="text-xs font-bold text-[#FC8019] pt-0.5">
                              {notif.ctaLabel} →
                            </p>
                          </button>
                        );
                      })
                    )}
                  </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Account Menu */}
            <div ref={accountMenuRef} className="relative">
              {user ? (
                <button
                  type="button"
                  onClick={() => setShowAccountMenu((v) => !v)}
                  className="flex items-center gap-1 sm:gap-2 px-1.5 sm:px-2.5 py-1.5 rounded-xl hover:bg-zinc-100 text-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
                  className="px-2 sm:px-3.5 py-1.5 sm:py-2 border border-zinc-200 hover:border-[#FC8019] bg-white text-zinc-900 text-[11px] sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 sm:gap-2"
                >
                  <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                  <span>Sign in</span>
                </button>
              )}

              <AnimatePresence>
                {showAccountMenu && user && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 top-full mt-2 w-64 bg-white text-zinc-900 rounded-xl shadow-xl border border-zinc-200 py-2 z-50 origin-top-right"
                  >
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
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountMenu(false);
                      navigateTo('shop');
                    }}
                    className="w-full px-4 py-2.5 text-sm font-semibold text-[#15803D] hover:bg-emerald-50/70 flex items-center justify-between gap-2 cursor-pointer border-t border-zinc-100"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Store className="w-4 h-4 text-[#15803D] shrink-0" />
                      <span className="truncate">
                        {myShop ? `Shop: ${myShop.shopName}` : 'Register Your Shop'}
                      </span>
                    </span>
                    {isActiveShopPartner && myShop?.isOpen && shopOpenOrders.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-[#FC8019] text-white font-mono text-[10px] font-bold shrink-0">
                        {shopOpenOrders.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountMenu(false);
                      navigateTo('rider');
                    }}
                    className="w-full px-4 py-2.5 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 flex items-center justify-between gap-2 cursor-pointer border-t border-zinc-100"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Bike className="w-4 h-4 text-[#FC8019] shrink-0" />
                      <span className="truncate">
                        {myRider ? `Rider: ${myRider.fullName}` : 'Delivery Rider Portal'}
                      </span>
                    </span>
                    {isActiveRider && riderAvailableOrders.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-[#15803D] text-white font-mono text-[10px] font-bold shrink-0">
                        {riderAvailableOrders.length}
                      </span>
                    )}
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
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Primary CTA: Cart Button (Desktop/Tablet - Fly-to-Cart Destination Anchor) */}
            <motion.button
              ref={cartBtnScope}
              id="nce-navbar-cart-btn"
              type="button"
              onClick={() => navigateTo('cart')}
              whileTap={{ scale: 0.94 }}
              className="relative hidden md:flex items-center gap-2 px-3.5 py-2 bg-[#FC8019] hover:bg-[#E86F0C] text-white rounded-xl font-bold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <AnimatePresence>
                {cartLandedTick > 0 && (
                  <motion.span
                    key={`ripple-${cartLandedTick}`}
                    aria-hidden="true"
                    initial={{ scale: 0.85, opacity: 0.65 }}
                    animate={{ scale: 1.5, opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                    className="absolute inset-0 rounded-xl ring-2 ring-[#FC8019] pointer-events-none"
                  />
                )}
              </AnimatePresence>
              <motion.span
                key={`bag-${cartLandedTick}`}
                className="inline-flex"
                initial={cartLandedTick > 0 ? { rotate: -16, y: -2 } : false}
                animate={{ rotate: 0, y: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 16 }}
              >
                <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </motion.span>
              <span>Cart</span>
              <AnimatePresence mode="popLayout">
                {totalCartQty > 0 && (
                  <motion.span
                    key={totalCartQty}
                    initial={{ scale: 0.45, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.45, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                    className="font-mono text-[11px] sm:text-xs bg-white text-[#FC8019] px-1 sm:px-1.5 py-0.5 rounded-md tabular-nums leading-none"
                  >
                    {totalCartQty}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      </header>

      {/* Mobile Location & Search Bar (Non-sticky to preserve mobile 15% sticky cap) */}
      <div className="md:hidden bg-white px-3 py-2 border-b border-zinc-200 space-y-1.5 no-print">
        <button
          type="button"
          onClick={() => {
            setPincodeInput(deliveryLocation.pincode);
            setPincodeError('');
            openOverlay('pincode');
          }}
          className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 max-w-full"
        >
          <MapPin
            className={`w-3.5 h-3.5 shrink-0 ${
              storefrontsLoaded && !isCurrentLocationServiceable ? 'text-amber-600' : 'text-[#E23744]'
            }`}
          />
          <span className="truncate">
            {storefrontsLoaded && !isCurrentLocationServiceable
              ? `No service at ${deliveryLocation.pincode} (${deliveryLocation.city})`
              : `${deliveryLocation.city} · ${deliveryLocation.pincode} · ${
                  availableStorefrontsAtLocation.length > 0
                    ? `${availableStorefrontsAtLocation.length} open`
                    : `${deliveryLocation.estimatedMinutes} mins`
                }`}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
        </button>

        <form onSubmit={handleSearchSubmit} className="flex items-center bg-[#F4F4F5] border border-zinc-200 rounded-xl overflow-hidden">
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search biryani, fresh fruits, dairy..."
            className="flex-1 min-w-0 h-9 px-3 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Search"
            className="h-9 px-3.5 text-zinc-600 hover:text-[#FC8019] flex items-center justify-center shrink-0"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-zinc-950/60"
              onClick={closeOverlay}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10 overflow-y-auto"
            >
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
                  {storefrontsLoaded && !isCurrentLocationServiceable ? (
                    <>
                      No service · <strong>{deliveryLocation.city}</strong> ({deliveryLocation.pincode})
                    </>
                  ) : (
                    <>
                      {deliveryLocation.estimatedMinutes} mins · <strong>{deliveryLocation.city}</strong> (
                      {deliveryLocation.pincode})
                    </>
                  )}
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
              <button
                type="button"
                onClick={() => navigateTo('shop')}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#15803D] hover:bg-emerald-50 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Store className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {myShop ? `Shop: ${myShop.shopName}` : 'Register Shop / Restaurant'}
                  </span>
                </span>
                {isActiveShopPartner && myShop?.isOpen && shopOpenOrders.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#FC8019] text-white font-mono text-[10px] font-bold shrink-0">
                    {shopOpenOrders.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => navigateTo('rider')}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-zinc-800 hover:bg-zinc-50 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Bike className="w-4 h-4 text-[#FC8019] shrink-0" />
                  <span className="truncate">
                    {myRider ? `Rider: ${myRider.fullName}` : 'Delivery Rider Portal'}
                  </span>
                </span>
                {isActiveRider && riderAvailableOrders.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#15803D] text-white font-mono text-[10px] font-bold shrink-0">
                    {riderAvailableOrders.length}
                  </span>
                )}
              </button>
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
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Pincode Modal */}
      <AnimatePresence>
        {showPincodeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) closeOverlay();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-zinc-200"
            >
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
              Orders are delivered from open partner restaurants serving your pincode. Detect GPS or enter any 6-digit Indian pincode.
            </p>
            <button
              type="button"
              disabled={detectingGps}
              onClick={handleDetectGps}
              className="w-full h-11 mb-1.5 px-4 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FC8019] rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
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
            <p className="text-[11px] text-zinc-500 mb-3 text-center">
              Allow location permission when your browser prompts to auto-fill your area &amp; pincode.
            </p>
            <form onSubmit={handleApplyPincode} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={pincodeInput}
                  onChange={(e) => {
                    setPincodeInput(e.target.value.replace(/\D/g, ''));
                    setPincodeError('');
                  }}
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
              {pincodeInfo && <p className="text-xs font-medium text-emerald-700">{pincodeInfo}</p>}
              {pincodeError && <p className="text-xs text-rose-600">{pincodeError}</p>}
            </form>

            {storefrontsLoaded && typedPincodeInfo.isValid && typedPincodeInfo.isServiceable && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                <p className="font-bold">
                  ✓ Service available in {typedPincodeInfo.city} ({typedPincodeInfo.pincode})
                </p>
                <p className="mt-0.5 text-emerald-700">
                  Ordering live from{' '}
                  {typedPincodeInfo.availableStorefronts
                    .slice(0, 3)
                    .map((s) => s.shopName)
                    .join(', ')}
                  {typedPincodeInfo.availableStorefronts.length > 3
                    ? ` +${typedPincodeInfo.availableStorefronts.length - 3} more`
                    : ''}
                </p>
              </div>
            )}

            {storefrontsLoaded && typedPincodeInfo.isValid && !typedPincodeInfo.isServiceable && (
              <div className="mt-4">
                <ServiceWaitlistCard
                  pincode={typedPincodeInfo.pincode}
                  city={typedPincodeInfo.city}
                  closedShopNames={typedPincodeInfo.closedStorefronts.map((s) => s.shopName)}
                  compact
                />
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-zinc-100">
              <p className="text-xs font-semibold text-zinc-500 mb-2">
                Active Restaurant Service Pincodes
              </p>
              {serviceableZones.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {serviceableZones.slice(0, 10).map((zone) => (
                    <button
                      key={zone.pincode}
                      type="button"
                      onClick={() => {
                        setPincodeInput(zone.pincode);
                        setDeliveryPincode(zone.pincode, { city: zone.city });
                        closeOverlay();
                      }}
                      className="px-3 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                    >
                      {zone.city} ({zone.pincode}) · {zone.shopCount} open
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500">
                  No open restaurants currently listed. Submit your pincode above to get notified when service launches near you.
                </p>
              )}
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* About NCE CART Modal */}
      <AnimatePresence>
        {showAboutModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) closeOverlay();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white text-zinc-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-zinc-200 space-y-4"
            >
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
            <div className="bg-[#F8F8F8] border border-zinc-200/80 rounded-xl p-3.5 text-xs text-zinc-600 space-y-1.5">
              <p>Free express delivery on orders ₹499 and above (or with code FREESHIP).</p>
              <p>Promo codes: NCE10 (10% off) · FRESH50 (₹50 off ₹399+)</p>
              <p className="pt-1 border-t border-zinc-200/70 flex items-center gap-1.5 text-zinc-700 font-medium">
                <Mail className="w-3.5 h-3.5 text-[#FC8019] shrink-0" />
                <span>Support:</span>
                <a
                  href={`mailto:${APP_SUPPORT_EMAIL}`}
                  className="text-[#FC8019] font-semibold hover:underline break-all"
                >
                  {APP_SUPPORT_EMAIL}
                </a>
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-zinc-600 pt-1">
              <button
                type="button"
                onClick={() => openLegalModal('privacy')}
                className="hover:text-[#FC8019] hover:underline cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => openLegalModal('terms')}
                className="hover:text-[#FC8019] hover:underline cursor-pointer"
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={() => openLegalModal('refund')}
                className="hover:text-[#FC8019] hover:underline cursor-pointer"
              >
                Refund Policy
              </button>
            </div>
            <button
              type="button"
              onClick={closeOverlay}
              className="w-full py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl transition-colors cursor-pointer"
            >
              Close
            </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
