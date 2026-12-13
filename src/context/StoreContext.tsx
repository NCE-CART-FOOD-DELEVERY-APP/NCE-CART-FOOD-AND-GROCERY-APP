import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { SEED_PRODUCTS } from '../data/seedProducts';
import { auth, googleProvider } from '../lib/firebase';
import {
  acceptOrderByShop,
  checkIsAdmin,
  claimOrderForDelivery,
  clearActiveCart,
  removeCartItem,
  seedCatalogToFirestore,
  subscribeAddresses,
  subscribeAllOrdersForAdmin,
  subscribeBanners,
  subscribeCart,
  subscribeDealNotifications,
  subscribeDeliveryQueueForRider,
  subscribeMyRider,
  subscribeMyShop,
  subscribeOpenOrdersForShop,
  subscribeProducts,
  subscribePublicStorefronts,
  subscribeRiderAssignedOrders,
  subscribeShopAcceptedOrders,
  subscribeUserOrders,
  subscribeWishlist,
  toggleWishlistItem,
  upsertCartItem,
  upsertUserProfile,
} from '../services/marketplaceService';
import {
  CATEGORIES,
  type Address,
  type AppView,
  type CartItem,
  type CategoryName,
  type DealNotification,
  type DeliveryLocation,
  type DeliveryPinNotification,
  type LegalTab,
  type Order,
  type PincodeServiceabilityInfo,
  type Product,
  type ProductVariant,
  type PromoBanner,
  type RiderAccount,
  type ShopAccount,
  type SortOption,
  type Storefront,
  type UserProfile,
  type WishlistItem,
} from '../types';
import { formatINR, lookupPincode, sanitizeId } from '../utils/format';
import {
  initOrderAlertAudioUnlock,
  playNewOrderVoiceAlert,
  speakThankYouResponse,
  stopNewOrderVoiceAlert,
} from '../utils/soundAlert';

export type AppOverlay =
  | 'auth'
  | 'completeProfile'
  | 'pincode'
  | 'about'
  | 'legal'
  | 'mobileMenu'
  | 'mobileFilters';

interface NavSnapshot {
  __nceCart: true;
  seq: number;
  view: AppView;
  productId: string | null;
  category: CategoryName | 'All';
  searchQuery: string;
  dealsOnly: boolean;
  checkoutStep: 1 | 2 | 3 | 4;
  profileStep: 1 | 2;
  overlay: AppOverlay | null;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'info' | 'error';
}

interface CatalogFilterState {
  searchQuery: string;
  category: CategoryName | 'All';
  selectedBrands: string[];
  selectedShop: string;
  minRating: number;
  minDiscount: number;
  maxPrice: number;
  inStockOnly: boolean;
  dealsOnly: boolean;
  vegOnly: boolean;
  expressOnly: boolean;
  sortBy: SortOption;
}

interface StoreContextValue {
  user: User | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  myShop: ShopAccount | null;
  myShopLoaded: boolean;
  isActiveShopPartner: boolean;
  shopOpenOrders: Order[];
  shopAcceptedOrders: Order[];
  shopOrderNotifications: Order[];
  claimingOrderId: string | null;
  acceptOrderAsShop: (orderId: string) => Promise<boolean>;
  myRider: RiderAccount | null;
  myRiderLoaded: boolean;
  isActiveRider: boolean;
  riderAvailableOrders: Order[];
  riderMyOrders: Order[];
  claimingRiderOrderId: string | null;
  acceptOrderAsRider: (orderId: string) => Promise<boolean>;
  requestBrowserNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
  products: Product[];
  productsLoading: boolean;
  banners: PromoBanner[];
  bannersLoading: boolean;
  dealNotifications: DealNotification[];
  activeDealNotifications: DealNotification[];
  dealNotificationsLoading: boolean;
  readNotificationIds: string[];
  deliveryNotifications: DeliveryPinNotification[];
  readDeliveryNotifIds: string[];
  adminOrders: Order[];
  adminOrderNotifications: Order[];
  readAdminOrderNotifIds: string[];
  adminSoundEnabled: boolean;
  toggleAdminSound: () => void;
  testAdminOrderSound: () => void;
  unreadNotificationCount: number;
  liveDealAlert: DealNotification | null;
  liveDeliveryAlert: DeliveryPinNotification | null;
  liveAdminOrderAlert: Order | null;
  liveShopOrderAlert: Order | null;
  markNotificationRead: (id: string) => void;
  markDeliveryNotificationRead: (id: string) => void;
  markAdminOrderNotifRead: (orderId: string) => void;
  markAllNotificationsRead: () => void;
  dismissLiveDealAlert: (id: string) => void;
  dismissLiveDeliveryAlert: (id: string) => void;
  dismissLiveAdminOrderAlert: (orderId: string) => void;
  openDealNotification: (notification: DealNotification) => void;
  openAdminOrderNotification: (orderId: string) => void;
  openShopOrderNotification: (orderId: string) => void;
  adminFocusOrderRequest: { orderId: string; seq: number } | null;
  clearAdminFocusOrderRequest: () => void;
  shopFocusOrderRequest: { orderId: string; seq: number } | null;
  clearShopFocusOrderRequest: () => void;
  appliedCoupon: string;
  setAppliedCoupon: (code: string) => void;
  catalogSeededInDb: boolean;
  cartItems: CartItem[];
  savedForLaterItems: CartItem[];
  wishlistItems: WishlistItem[];
  addresses: Address[];
  orders: Order[];
  storefronts: Storefront[];
  storefrontsLoaded: boolean;
  availableStorefrontsAtLocation: Storefront[];
  closedStorefrontsAtLocation: Storefront[];
  isCurrentLocationServiceable: boolean;
  serviceableZones: Array<{
    pincode: string;
    city: string;
    shopNames: string[];
    shopCount: number;
  }>;
  checkPincodeServiceability: (pincode: string) => PincodeServiceabilityInfo;
  isProductAvailableAtLocation: (product: Product, pincode?: string) => boolean;
  deliveryLocation: DeliveryLocation;
  setDeliveryPincode: (pincode: string, override?: { city?: string; state?: string }) => boolean;
  activeView: AppView;
  selectedProductId: string | null;
  lastCreatedOrder: Order | null;
  setLastCreatedOrder: (order: Order | null) => void;
  navigateTo: (
    view: AppView,
    opts?: {
      productId?: string;
      category?: CategoryName | 'All';
      query?: string;
      dealsOnly?: boolean;
      replace?: boolean;
    }
  ) => void;
  selectCatalogCategory: (category: CategoryName | 'All') => void;
  canGoBack: boolean;
  goBack: () => void;
  checkoutStep: 1 | 2 | 3 | 4;
  setCheckoutStep: (step: 1 | 2 | 3 | 4, opts?: { replace?: boolean }) => void;
  profileStep: 1 | 2;
  setProfileStep: (step: 1 | 2) => void;
  activeOverlay: AppOverlay | null;
  openOverlay: (overlay: AppOverlay, opts?: { replace?: boolean }) => void;
  closeOverlay: () => void;
  legalTab: LegalTab;
  openLegalModal: (tab: LegalTab) => void;
  filters: CatalogFilterState;
  setFilters: React.Dispatch<React.SetStateAction<CatalogFilterState>>;
  resetFilters: () => void;
  recentSearches: string[];
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  addToCart: (
    product: Product,
    opts?: { variantLabel?: string; price?: number; mrp?: number; quantity?: number; silent?: boolean }
  ) => Promise<void>;
  addManyToCart: (
    entries: Array<{
      product: Product;
      variantLabel?: string;
      price?: number;
      mrp?: number;
      quantity?: number;
    }>
  ) => Promise<number>;
  updateCartQty: (itemId: string, quantity: number) => Promise<void>;
  updateCartItemVariant: (itemId: string, product: Product, variant: ProductVariant) => Promise<void>;
  moveCartSavedStatus: (itemId: string, savedForLater: boolean) => Promise<void>;
  deleteFromCart: (itemId: string) => Promise<void>;
  emptyActiveCart: () => Promise<void>;
  toggleWishlist: (product: Product) => Promise<void>;
  isInWishlist: (productId: string) => boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  showAuthModal: boolean;
  setShowAuthModal: (open: boolean) => void;
  showCompleteProfileModal: boolean;
  setShowCompleteProfileModal: (open: boolean) => void;
  showLoginWelcome: boolean;
  dismissLoginWelcome: () => void;
  needsProfileCompletion: boolean;
  toasts: ToastMessage[];
  notify: (text: string, tone?: 'success' | 'info' | 'error') => void;
  refreshUserProfile: (profile: UserProfile) => void;
  seedDatabaseCatalog: () => Promise<void>;
}

const DEFAULT_LOCATION: DeliveryLocation = {
  pincode: '560001',
  city: 'Bengaluru',
  state: 'Karnataka',
  estimatedMinutes: 18,
  codAvailable: true,
};

const DEFAULT_FILTERS: CatalogFilterState = {
  searchQuery: '',
  category: 'All',
  selectedBrands: [],
  selectedShop: '',
  minRating: 0,
  minDiscount: 0,
  maxPrice: 2000,
  inStockOnly: false,
  dealsOnly: false,
  vegOnly: false,
  expressOnly: false,
  sortBy: 'relevance',
};

const GUEST_CART_KEY = 'nce_cart_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'nce_cart_guest_wishlist_v1';
const PINCODE_KEY = 'nce_cart_pincode_v1';
const LOCATION_META_KEY = 'nce_cart_location_meta_v1';
const RECENT_SEARCH_KEY = 'nce_cart_recent_searches_v1';
const NAV_STACK_SESSION_KEY = 'nce_cart_nav_stack_v1';
const READ_DEAL_NOTIFS_KEY = 'nce_cart_read_deal_notifs_v1';
const DISMISSED_DEAL_POPUPS_KEY = 'nce_cart_dismissed_deal_popups_v1';
const READ_DELIVERY_NOTIFS_KEY = 'nce_cart_read_delivery_notifs_v1';
const DISMISSED_DELIVERY_POPUPS_KEY = 'nce_cart_dismissed_delivery_popups_v1';
const READ_ADMIN_ORDER_NOTIFS_KEY = 'nce_cart_read_admin_order_notifs_v1';
const DISMISSED_ADMIN_ORDER_POPUPS_KEY = 'nce_cart_dismissed_admin_order_popups_v1';
const ADMIN_SOUND_ENABLED_KEY = 'nce_cart_admin_sound_enabled_v1';

function normalizeHashString(hash: string): string {
  const trimmed = (hash || '').trim();
  if (!trimmed || trimmed === '#') return '#home';
  return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const VALID_VIEWS = new Set<AppView>([
  'home',
  'catalog',
  'product',
  'cart',
  'wishlist',
  'checkout',
  'orders',
  'account',
  'admin',
  'shop',
  'rider',
]);

function buildHashForSnapshot(snap: NavSnapshot): string {
  let base = `#${snap.view}`;
  const params = new URLSearchParams();

  if (snap.view === 'product' && snap.productId) {
    base = `#product/${encodeURIComponent(snap.productId)}`;
  } else if (snap.view === 'checkout') {
    base = `#checkout/step-${snap.checkoutStep}`;
  } else if (snap.view === 'catalog') {
    if (snap.category && snap.category !== 'All') {
      params.set('cat', snap.category);
    }
    if (snap.dealsOnly) {
      params.set('deals', '1');
    }
    if (snap.searchQuery.trim()) {
      params.set('q', snap.searchQuery.trim());
    }
  }

  if (snap.overlay) {
    params.set('modal', snap.overlay);
    if (snap.overlay === 'completeProfile' && snap.profileStep === 2) {
      params.set('pstep', '2');
    }
  }

  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

const VALID_OVERLAYS = new Set<AppOverlay>([
  'auth',
  'completeProfile',
  'pincode',
  'about',
  'legal',
  'mobileMenu',
  'mobileFilters',
]);

function parseHashToSnapshot(hash: string): Partial<NavSnapshot> {
  if (!hash) return { view: 'home' };
  const rawHash = hash.replace(/^#/, '');
  if (!rawHash) return { view: 'home' };

  const [pathPart, queryPart = ''] = rawHash.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const rawView = segments[0] as AppView | undefined;
  const view: AppView = rawView && VALID_VIEWS.has(rawView) ? rawView : 'home';
  const params = new URLSearchParams(queryPart);

  const result: Partial<NavSnapshot> = { view };

  if (view === 'product' && segments[1]) {
    try {
      result.productId = decodeURIComponent(segments[1]);
    } catch {
      result.productId = segments[1];
    }
  }

  if (view === 'checkout' && segments[1]?.startsWith('step-')) {
    const parsedStep = Number(segments[1].replace('step-', ''));
    if (parsedStep === 1 || parsedStep === 2 || parsedStep === 3 || parsedStep === 4) {
      result.checkoutStep = parsedStep;
    }
  }

  if (view === 'catalog') {
    const cat = params.get('cat');
    if (cat && CATEGORIES.includes(cat as CategoryName)) {
      result.category = cat as CategoryName;
    }
    if (params.get('deals') === '1') {
      result.dealsOnly = true;
    }
    const q = params.get('q');
    if (q) {
      result.searchQuery = q;
    }
  }

  const modal = params.get('modal') as AppOverlay | null;
  if (modal && VALID_OVERLAYS.has(modal)) {
    result.overlay = modal;
    if (modal === 'completeProfile' && params.get('pstep') === '2') {
      result.profileStep = 2;
    }
  }

  return result;
}

function parseInitialHash(): Partial<NavSnapshot> {
  if (typeof window === 'undefined') return { view: 'home' };
  const parsed = parseHashToSnapshot(window.location.hash);
  // Don't auto-reopen transient overlays on fresh initial page load
  return {
    ...parsed,
    overlay: null,
    profileStep: 1,
  };
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [dbProducts, setDbProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [storefronts, setStorefronts] = useState<Storefront[]>([]);
  const [storefrontsLoaded, setStorefrontsLoaded] = useState(false);
  const [banners, setBanners] = useState<PromoBanner[]>([]);
  const [bannersLoading, setBannersLoading] = useState(true);
  const [dealNotifications, setDealNotifications] = useState<DealNotification[]>([]);
  const [dealNotificationsLoading, setDealNotificationsLoading] = useState(true);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(READ_DEAL_NOTIFS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [dismissedPopupIds, setDismissedPopupIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DISMISSED_DEAL_POPUPS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [readDeliveryNotifIds, setReadDeliveryNotifIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(READ_DELIVERY_NOTIFS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [dismissedDeliveryPopupIds, setDismissedDeliveryPopupIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DISMISSED_DELIVERY_POPUPS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const seenDeliveryAlertsRef = useRef<Set<string>>(new Set());
  const ordersSnapshotInitializedRef = useRef(false);

  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [adminOrdersLoaded, setAdminOrdersLoaded] = useState(false);
  const [readAdminOrderNotifIds, setReadAdminOrderNotifIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(READ_ADMIN_ORDER_NOTIFS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [dismissedAdminOrderPopupIds, setDismissedAdminOrderPopupIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DISMISSED_ADMIN_ORDER_POPUPS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [adminSoundEnabled, setAdminSoundEnabled] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(ADMIN_SOUND_ENABLED_KEY);
      return raw === null ? true : raw === 'true';
    } catch {
      return true;
    }
  });
  const [adminFocusOrderRequest, setAdminFocusOrderRequest] = useState<{
    orderId: string;
    seq: number;
  } | null>(null);
  const [shopFocusOrderRequest, setShopFocusOrderRequest] = useState<{
    orderId: string;
    seq: number;
  } | null>(null);
  const [myShop, setMyShop] = useState<ShopAccount | null>(null);
  const [myShopLoaded, setMyShopLoaded] = useState(false);
  const [shopOpenOrders, setShopOpenOrders] = useState<Order[]>([]);
  const [shopOpenOrdersLoaded, setShopOpenOrdersLoaded] = useState(false);
  const [shopAcceptedOrders, setShopAcceptedOrders] = useState<Order[]>([]);
  const [claimingOrderId, setClaimingOrderId] = useState<string | null>(null);
  const [myRider, setMyRider] = useState<RiderAccount | null>(null);
  const [myRiderLoaded, setMyRiderLoaded] = useState(false);
  const [riderAvailableOrders, setRiderAvailableOrders] = useState<Order[]>([]);
  const [riderMyOrders, setRiderMyOrders] = useState<Order[]>([]);
  const [claimingRiderOrderId, setClaimingRiderOrderId] = useState<string | null>(null);
  const [legalTab, setLegalTab] = useState<LegalTab>('privacy');
  const seenAdminOrderIdsRef = useRef<Set<string>>(new Set());
  const adminOrdersInitializedRef = useRef(false);
  const seenShopOpenOrderIdsRef = useRef<Set<string>>(new Set());
  const shopOpenOrdersInitializedRef = useRef(false);
  const shouldPlayOrderVoiceRef = useRef(false);
  const wasVoiceLoopActiveRef = useRef(false);
  const acknowledgedByUserRef = useRef(false);

  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [hasLoadedDbProducts, setHasLoadedDbProducts] = useState(false);
  const autoSeededRef = useRef(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(GUEST_CART_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [wishlist, setWishlist] = useState<WishlistItem[]>(() => {
    try {
      const raw = localStorage.getItem(GUEST_WISHLIST_KEY);
      return raw ? (JSON.parse(raw) as WishlistItem[]) : [];
    } catch {
      return [];
    }
  });

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressesLoaded, setAddressesLoaded] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);

  const [deliveryLocation, setDeliveryLocation] = useState<DeliveryLocation>(() => {
    try {
      const savedPin = localStorage.getItem(PINCODE_KEY);
      if (savedPin) {
        const found = lookupPincode(savedPin);
        if (found) {
          const rawMeta = localStorage.getItem(LOCATION_META_KEY);
          if (rawMeta) {
            const meta = JSON.parse(rawMeta) as { pincode?: string; city?: string; state?: string };
            if (meta.pincode === found.pincode) {
              return {
                ...found,
                city: meta.city || found.city,
                state: meta.state || found.state,
              };
            }
          }
          return found;
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_LOCATION;
  });

  const initialNavSnapshot = useMemo<NavSnapshot>(() => {
    const parsed = parseInitialHash();
    return {
      __nceCart: true,
      seq: 0,
      view: parsed.view ?? 'home',
      productId: parsed.productId ?? null,
      category: parsed.category ?? 'All',
      searchQuery: parsed.searchQuery ?? '',
      dealsOnly: parsed.dealsOnly ?? false,
      checkoutStep: 1,
      profileStep: 1,
      overlay: null,
    };
  }, []);

  const [activeView, setActiveView] = useState<AppView>(initialNavSnapshot.view);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(initialNavSnapshot.productId);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<Order | null>(null);
  const [filters, setFilters] = useState<CatalogFilterState>(() => ({
    ...DEFAULT_FILTERS,
    category: initialNavSnapshot.category,
    searchQuery: initialNavSnapshot.searchQuery,
    dealsOnly: initialNavSnapshot.dealsOnly,
  }));
  const [checkoutStepState, setCheckoutStepState] = useState<1 | 2 | 3 | 4>(1);
  const [profileStepState, setProfileStepState] = useState<1 | 2>(1);
  const [activeOverlay, setActiveOverlay] = useState<AppOverlay | null>(null);
  const [canGoBack, setCanGoBack] = useState(false);

  const snapshotRef = useRef<NavSnapshot>(initialNavSnapshot);
  const navStackRef = useRef<NavSnapshot[]>([initialNavSnapshot]);
  const navIndexRef = useRef<number>(0);
  const filtersRef = useRef<CatalogFilterState>(filters);
  filtersRef.current = filters;
  const pendingBackPromiseRef = useRef<Promise<void> | null>(null);
  const pendingBackResolveRef = useRef<(() => void) | null>(null);
  const pendingBackFallbackSnapRef = useRef<NavSnapshot | null>(null);
  const pendingBackFallbackIdxRef = useRef<number>(0);
  const suppressForwardHashRef = useRef<{ hash: string; seq: number; expiresAt: number } | null>(null);

  const showAuthModal = activeOverlay === 'auth';
  const showCompleteProfileModal = activeOverlay === 'completeProfile';

  const autoPromptedProfileForUidRef = useRef<string | null>(null);
  const pendingWelcomeForSignInRef = useRef(false);
  const [showLoginWelcome, setShowLoginWelcome] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_SEARCH_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const notify = useCallback((text: string, tone: 'success' | 'info' | 'error' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Unlock Web Audio context on first user gesture so admin order voice alerts play reliably
  useEffect(() => {
    return initOrderAlertAudioUnlock(() => {
      if (shouldPlayOrderVoiceRef.current) {
        void playNewOrderVoiceAlert();
      }
    });
  }, []);

  // Subscribe to public Firestore product catalog, promotional banners & live deal notifications
  useEffect(() => {
    const unsubProducts = subscribeProducts((items) => {
      setDbProducts(items);
      setHasLoadedDbProducts(true);
      setProductsLoading(false);
    });
    const unsubBanners = subscribeBanners((items) => {
      setBanners(items);
      setBannersLoading(false);
    });
    const unsubNotifications = subscribeDealNotifications((items) => {
      setDealNotifications(items);
      setDealNotificationsLoading(false);
    });
    const unsubStorefronts = subscribePublicStorefronts((items) => {
      setStorefronts(items);
      setStorefrontsLoaded(true);
    });
    return () => {
      unsubProducts();
      unsubBanners();
      unsubNotifications();
      unsubStorefronts();
    };
  }, []);

  // Subscribe to all customer orders for Admin live order notifications & dashboard
  useEffect(() => {
    if (!user || !isAdmin) {
      setAdminOrders([]);
      setAdminOrdersLoaded(false);
      adminOrdersInitializedRef.current = false;
      seenAdminOrderIdsRef.current.clear();
      return;
    }

    const unsubAdminOrders = subscribeAllOrdersForAdmin((items) => {
      setAdminOrders(items);
      setAdminOrdersLoaded(true);
    });

    return () => {
      unsubAdminOrders();
    };
  }, [user, isAdmin]);

  const isActiveShopPartner = Boolean(user && myShop && myShop.status === 'Active');
  const isActiveRider = Boolean(user && myRider && myRider.status === 'Active');

  // Subscribe to broadcast open orders & claimed orders for Active Shop / Restaurant Partners
  useEffect(() => {
    if (!user || !isActiveShopPartner || !myShop) {
      setShopOpenOrders([]);
      setShopOpenOrdersLoaded(false);
      setShopAcceptedOrders([]);
      shopOpenOrdersInitializedRef.current = false;
      seenShopOpenOrderIdsRef.current.clear();
      return;
    }

    const unsubOpen = subscribeOpenOrdersForShop((items) => {
      setShopOpenOrders(items);
      setShopOpenOrdersLoaded(true);
    });
    const unsubMine = subscribeShopAcceptedOrders(myShop.id, (items) => {
      setShopAcceptedOrders(items);
    });

    return () => {
      unsubOpen();
      unsubMine();
    };
  }, [user, isActiveShopPartner, myShop]);

  // Subscribe to available pickups & assigned deliveries for Active Delivery Riders
  useEffect(() => {
    if (!user || !isActiveRider || !myRider) {
      setRiderAvailableOrders([]);
      setRiderMyOrders([]);
      return;
    }

    const unsubQueue = subscribeDeliveryQueueForRider((items) => {
      setRiderAvailableOrders(items);
    });
    const unsubAssigned = subscribeRiderAssignedOrders(myRider.id, (items) => {
      setRiderMyOrders(items);
    });

    return () => {
      unsubQueue();
      unsubAssigned();
    };
  }, [user, isActiveRider, myRider]);

  // Auth listener & user subscriptions
  useEffect(() => {
    let unsubCart: (() => void) | undefined;
    let unsubWishlist: (() => void) | undefined;
    let unsubAddresses: (() => void) | undefined;
    let unsubOrders: (() => void) | undefined;
    let unsubMyShop: (() => void) | undefined;
    let unsubMyRider: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      unsubCart?.();
      unsubWishlist?.();
      unsubAddresses?.();
      unsubOrders?.();
      unsubMyShop?.();
      unsubMyRider?.();

      if (firebaseUser) {
        setProfileLoaded(false);
        setAddressesLoaded(false);
        setMyShopLoaded(false);
        setMyRiderLoaded(false);
        try {
          const profile = await upsertUserProfile(
            firebaseUser.uid,
            firebaseUser.email || 'shopper@ncecart.in',
            firebaseUser.displayName || 'Shopper',
            firebaseUser.photoURL || undefined
          );
          if (profile) {
            setUserProfile(profile);
            if (profile.defaultPincode) {
              const loc = lookupPincode(profile.defaultPincode);
              if (loc) setDeliveryLocation(loc);
            }
          }
          setProfileLoaded(true);

          const adminFlag = await checkIsAdmin(
            firebaseUser.uid,
            firebaseUser.email,
            firebaseUser.emailVerified
          );
          setIsAdmin(adminFlag);

          // Merge any guest cart items into Firestore
          try {
            const guestCartRaw = localStorage.getItem(GUEST_CART_KEY);
            if (guestCartRaw) {
              const guestItems = JSON.parse(guestCartRaw) as CartItem[];
              for (const item of guestItems) {
                await upsertCartItem(firebaseUser.uid, { ...item, userId: firebaseUser.uid });
              }
              localStorage.removeItem(GUEST_CART_KEY);
            }
          } catch {
            // ignore merge error
          }

          unsubCart = subscribeCart(firebaseUser.uid, setCart);
          unsubWishlist = subscribeWishlist(firebaseUser.uid, setWishlist);
          unsubAddresses = subscribeAddresses(firebaseUser.uid, (items) => {
            setAddresses(items);
            setAddressesLoaded(true);
          });
          unsubOrders = subscribeUserOrders(firebaseUser.uid, setOrders);
          unsubMyShop = subscribeMyShop(firebaseUser.uid, (shopDoc) => {
            setMyShop(shopDoc);
            setMyShopLoaded(true);
          });
          unsubMyRider = subscribeMyRider(firebaseUser.uid, (riderDoc) => {
            setMyRider(riderDoc);
            setMyRiderLoaded(true);
          });
        } catch (err) {
          console.error('Error initializing signed-in user state:', err);
          setProfileLoaded(true);
          setAddressesLoaded(true);
          setMyShopLoaded(true);
          setMyRiderLoaded(true);
        }
      } else {
        setUserProfile(null);
        setProfileLoaded(false);
        setIsAdmin(false);
        setMyShop(null);
        setMyShopLoaded(false);
        setMyRider(null);
        setMyRiderLoaded(false);
        setAddresses([]);
        setAddressesLoaded(false);
        setOrders([]);
        setShowLoginWelcome(false);
        if (snapshotRef.current.overlay === 'completeProfile') {
          const cleared: NavSnapshot = {
            ...snapshotRef.current,
            overlay: null,
            profileStep: 1,
          };
          snapshotRef.current = cleared;
          navStackRef.current[navIndexRef.current] = cleared;
          setActiveOverlay(null);
          setProfileStepState(1);
          setCanGoBack(cleared.seq > 0 || cleared.view !== 'home');
          window.history.replaceState(cleared, '', buildHashForSnapshot(cleared));
        }
        autoPromptedProfileForUidRef.current = null;
        try {
          const rawCart = localStorage.getItem(GUEST_CART_KEY);
          setCart(rawCart ? (JSON.parse(rawCart) as CartItem[]) : []);
          const rawWish = localStorage.getItem(GUEST_WISHLIST_KEY);
          setWishlist(rawWish ? (JSON.parse(rawWish) as WishlistItem[]) : []);
        } catch {
          setCart([]);
          setWishlist([]);
        }
      }
    });

    return () => {
      unsubAuth();
      unsubCart?.();
      unsubWishlist?.();
      unsubAddresses?.();
      unsubOrders?.();
      unsubMyShop?.();
      unsubMyRider?.();
    };
  }, []);

  const needsProfileCompletion = useMemo(() => {
    if (!user || !profileLoaded || !addressesLoaded) return false;
    const hasPhone = Boolean(userProfile?.phone && /^[6-9][0-9]{9}$/.test(userProfile.phone));
    const hasAddress = addresses.length > 0;
    return !userProfile?.profileCompleted || !hasPhone || !hasAddress;
  }, [user, profileLoaded, addressesLoaded, userProfile, addresses.length]);

  useEffect(() => {
    if (
      user &&
      needsProfileCompletion &&
      !showLoginWelcome &&
      !pendingWelcomeForSignInRef.current &&
      autoPromptedProfileForUidRef.current !== user.uid
    ) {
      autoPromptedProfileForUidRef.current = user.uid;
      openOverlay('completeProfile');
    }
  }, [user, needsProfileCompletion, showLoginWelcome]);

  const validDbProducts = useMemo(
    () => dbProducts.filter((p) => CATEGORIES.includes(p.category)),
    [dbProducts]
  );

  const hasLegacyNonFoodProducts = useMemo(
    () => dbProducts.some((p) => !CATEGORIES.includes(p.category)),
    [dbProducts]
  );

  const CATALOG_RELEASE_MS = Date.parse('2026-12-12T07:10:00-08:00');

  const isStaleSeedDoc = useCallback((dp: Product, sp?: Product): boolean => {
    if (!sp) return false;
    const ts = dp.updatedAt as { toMillis?: () => number; seconds?: number } | undefined;
    const ms =
      typeof ts?.toMillis === 'function'
        ? ts.toMillis()
        : typeof ts?.seconds === 'number'
          ? ts.seconds * 1000
          : 0;
    if (ms > 0 && ms < CATALOG_RELEASE_MS) {
      return (
        dp.price !== sp.price ||
        dp.mrp !== sp.mrp ||
        dp.title !== sp.title ||
        dp.images?.[0] !== sp.images?.[0] ||
        (dp.variants?.length ?? 0) !== (sp.variants?.length ?? 0) ||
        (sp.variants || []).some((v, idx) => dp.variants?.[idx]?.priceDelta !== v.priceDelta)
      );
    }
    return false;
  }, [CATALOG_RELEASE_MS]);

  const missingOrStaleSeedProducts = useMemo(() => {
    const dbMap = new Map(dbProducts.map((dp) => [dp.id, dp]));
    return SEED_PRODUCTS.some((sp) => {
      const dp = dbMap.get(sp.id);
      return !dp || isStaleSeedDoc(dp, sp);
    });
  }, [dbProducts, isStaleSeedDoc]);

  // Auto-seed or migrate legacy/incomplete catalog into Firestore when Admin is authenticated
  useEffect(() => {
    if (
      isAdmin &&
      hasLoadedDbProducts &&
      (dbProducts.length === 0 || hasLegacyNonFoodProducts || missingOrStaleSeedProducts) &&
      !autoSeededRef.current
    ) {
      autoSeededRef.current = true;
      seedCatalogToFirestore()
        .then((count) => {
          notify(`Synced ${count} menu & grocery items in database`, 'info');
        })
        .catch((err) => {
          console.error('Auto-seed error:', err);
        });
    }
  }, [isAdmin, hasLoadedDbProducts, dbProducts.length, hasLegacyNonFoodProducts, missingOrStaleSeedProducts, notify]);

  const products = useMemo(() => {
    if (validDbProducts.length === 0) return SEED_PRODUCTS;
    const seedMap = new Map(SEED_PRODUCTS.map((sp) => [sp.id, sp]));
    const mergedDb = validDbProducts.map((dp) => {
      const sp = seedMap.get(dp.id);
      return isStaleSeedDoc(dp, sp) && sp ? sp : dp;
    });
    const dbIds = new Set(mergedDb.map((dp) => dp.id));
    const missing = SEED_PRODUCTS.filter((sp) => !dbIds.has(sp.id));
    return missing.length > 0 ? [...missing, ...mergedDb] : mergedDb;
  }, [validDbProducts, isStaleSeedDoc]);

  const catalogSeededInDb = validDbProducts.length > 0;

  const cartItems = useMemo(() => cart.filter((i) => !i.savedForLater), [cart]);
  const savedForLaterItems = useMemo(() => cart.filter((i) => i.savedForLater), [cart]);

  const checkPincodeServiceability = useCallback(
    (pincode: string): PincodeServiceabilityInfo => {
      const clean = pincode.replace(/\D/g, '').slice(0, 6);
      const isValid = /^[1-9][0-9]{5}$/.test(clean);
      const pinInfo = isValid ? lookupPincode(clean) : null;
      if (!isValid) {
        return {
          pincode: clean,
          isValid: false,
          isServiceable: false,
          availableStorefronts: [],
          closedStorefronts: [],
          city: '',
          state: '',
        };
      }
      const matchingActive = storefronts.filter((sf) => {
        if (sf.status !== 'Active') return false;
        const list =
          Array.isArray(sf.serviceablePincodes) && sf.serviceablePincodes.length > 0
            ? sf.serviceablePincodes
            : [sf.pincode];
        return sf.pincode === clean || list.includes(clean);
      });
      const availableStorefronts = matchingActive.filter((sf) => sf.isOpen);
      const closedStorefronts = matchingActive.filter((sf) => !sf.isOpen);
      return {
        pincode: clean,
        isValid: true,
        isServiceable: availableStorefronts.length > 0,
        availableStorefronts,
        closedStorefronts,
        city:
          availableStorefronts[0]?.city ||
          closedStorefronts[0]?.city ||
          pinInfo?.city ||
          'India',
        state: pinInfo?.state || 'India',
      };
    },
    [storefronts]
  );

  const currentLocationService = useMemo(
    () => checkPincodeServiceability(deliveryLocation.pincode),
    [checkPincodeServiceability, deliveryLocation.pincode]
  );

  const serviceableZones = useMemo(() => {
    const zoneMap = new Map<
      string,
      { pincode: string; city: string; shopNames: string[]; shopCount: number }
    >();
    for (const sf of storefronts) {
      if (sf.status !== 'Active' || !sf.isOpen) continue;
      const pins =
        Array.isArray(sf.serviceablePincodes) && sf.serviceablePincodes.length > 0
          ? sf.serviceablePincodes
          : [sf.pincode];
      for (const pin of pins) {
        if (!/^[1-9][0-9]{5}$/.test(pin)) continue;
        const existing = zoneMap.get(pin);
        if (existing) {
          if (!existing.shopNames.includes(sf.shopName)) {
            existing.shopNames.push(sf.shopName);
            existing.shopCount = existing.shopNames.length;
          }
        } else {
          zoneMap.set(pin, {
            pincode: pin,
            city: sf.city || lookupPincode(pin)?.city || 'India',
            shopNames: [sf.shopName],
            shopCount: 1,
          });
        }
      }
    }
    return Array.from(zoneMap.values()).sort(
      (a, b) => b.shopCount - a.shopCount || a.pincode.localeCompare(b.pincode)
    );
  }, [storefronts]);

  const isProductAvailableAtLocation = useCallback(
    (product: Product, pincode?: string): boolean => {
      if (!storefrontsLoaded) return true;
      const info = checkPincodeServiceability(pincode || deliveryLocation.pincode);
      if (!info.isServiceable) return false;
      if (product.shopId) {
        return info.availableStorefronts.some((sf) => sf.id === product.shopId);
      }
      return true;
    },
    [storefrontsLoaded, checkPincodeServiceability, deliveryLocation.pincode]
  );

  const setDeliveryPincode = useCallback(
    (pincode: string, override?: { city?: string; state?: string }) => {
      const found = lookupPincode(pincode);
      if (!found) return false;
      const serviceInfo = checkPincodeServiceability(found.pincode);
      const loc: DeliveryLocation = {
        ...found,
        city:
          override?.city?.trim() ||
          serviceInfo.availableStorefronts[0]?.city ||
          serviceInfo.closedStorefronts[0]?.city ||
          found.city,
        state: override?.state?.trim() || found.state,
      };
      setDeliveryLocation(loc);
      localStorage.setItem(PINCODE_KEY, loc.pincode);
      if (override?.city || override?.state) {
        localStorage.setItem(
          LOCATION_META_KEY,
          JSON.stringify({ pincode: loc.pincode, city: loc.city, state: loc.state })
        );
      } else {
        localStorage.removeItem(LOCATION_META_KEY);
      }
      if (!storefrontsLoaded || serviceInfo.isServiceable) {
        notify(`Delivery location updated to ${loc.city} (${loc.pincode})`, 'info');
      } else {
        notify(
          `No service available at ${loc.pincode}. We will inform you when we will be available.`,
          'error'
        );
      }
      return true;
    },
    [checkPincodeServiceability, storefrontsLoaded, notify]
  );

  const addRecentSearch = useCallback((q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setRecentSearches((prev) => {
      const next = [trimmed, ...prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(0, 6);
      localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    localStorage.removeItem(RECENT_SEARCH_KEY);
  }, []);

  const applySnapshotToReactState = useCallback(
    (snap: NavSnapshot, opts?: { scrollTop?: boolean }) => {
      snapshotRef.current = snap;
      setActiveView(snap.view);
      setSelectedProductId(snap.productId);
      setCheckoutStepState(snap.checkoutStep);
      setProfileStepState(snap.profileStep);
      setActiveOverlay(snap.overlay);
      setCanGoBack(snap.seq > 0 || snap.overlay !== null || snap.view !== 'home');

      setFilters((curr) => {
        if (
          curr.category === snap.category &&
          curr.dealsOnly === snap.dealsOnly &&
          curr.searchQuery === snap.searchQuery
        ) {
          return curr;
        }
        return {
          ...curr,
          category: snap.category,
          dealsOnly: snap.dealsOnly,
          searchQuery: snap.searchQuery,
          selectedBrands: snap.category !== curr.category ? [] : curr.selectedBrands,
          selectedShop: snap.category !== curr.category ? '' : curr.selectedShop,
        };
      });

      if (opts?.scrollTop) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  const persistNavStackSession = useCallback((stack: NavSnapshot[], index: number) => {
    try {
      sessionStorage.setItem(
        NAV_STACK_SESSION_KEY,
        JSON.stringify({ stack: stack.slice(0, 40), index })
      );
    } catch {
      // ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    const existing = window.history.state as NavSnapshot | null;
    let restoredFromSession: { stack: NavSnapshot[]; index: number } | null = null;
    try {
      const rawSession = sessionStorage.getItem(NAV_STACK_SESSION_KEY);
      if (rawSession) {
        const parsedSession = JSON.parse(rawSession) as {
          stack?: NavSnapshot[];
          index?: number;
        };
        if (
          Array.isArray(parsedSession.stack) &&
          parsedSession.stack.length > 0 &&
          typeof parsedSession.index === 'number'
        ) {
          restoredFromSession = {
            stack: parsedSession.stack,
            index: parsedSession.index,
          };
        }
      }
    } catch {
      // ignore invalid session cache
    }

    if (existing && existing.__nceCart) {
      const normalized: NavSnapshot = {
        ...initialNavSnapshot,
        ...existing,
        __nceCart: true,
      };
      if (
        restoredFromSession &&
        restoredFromSession.stack[normalized.seq] &&
        buildHashForSnapshot(restoredFromSession.stack[normalized.seq]) ===
          buildHashForSnapshot(normalized)
      ) {
        navStackRef.current = restoredFromSession.stack;
        navStackRef.current[normalized.seq] = normalized;
        navIndexRef.current = normalized.seq;
      } else if (normalized.seq > 0) {
        const homeRoot: NavSnapshot = {
          ...initialNavSnapshot,
          seq: 0,
          view: 'home',
          overlay: null,
        };
        const reconstructed: NavSnapshot[] = [homeRoot];
        for (let i = 1; i < normalized.seq; i += 1) {
          reconstructed.push({ ...homeRoot, seq: i });
        }
        reconstructed.push(normalized);
        navStackRef.current = reconstructed;
        navIndexRef.current = normalized.seq;
      } else {
        navStackRef.current = [normalized];
        navIndexRef.current = 0;
      }
      persistNavStackSession(navStackRef.current, navIndexRef.current);
      applySnapshotToReactState(normalized);
    } else {
      navStackRef.current = [initialNavSnapshot];
      navIndexRef.current = 0;
      persistNavStackSession(navStackRef.current, 0);
      try {
        window.history.replaceState(initialNavSnapshot, '', buildHashForSnapshot(initialNavSnapshot));
      } catch {
        // ignore
      }
    }

    const syncFromBrowserLocation = (incomingState: NavSnapshot | null) => {
      const normalizedCurrentHash = normalizeHashString(window.location.hash);
      const suppress = suppressForwardHashRef.current;

      if (suppress && Date.now() <= suppress.expiresAt) {
        const activeHash = normalizeHashString(buildHashForSnapshot(snapshotRef.current));
        if (
          normalizedCurrentHash === suppress.hash &&
          activeHash === suppress.hash &&
          snapshotRef.current.seq === suppress.seq &&
          (!incomingState || !incomingState.__nceCart || incomingState.seq === suppress.seq)
        ) {
          suppressForwardHashRef.current = null;
          return;
        }
      }
      suppressForwardHashRef.current = null;

      const hadPendingBack = Boolean(pendingBackResolveRef.current);
      const pendingFallbackSnap = pendingBackFallbackSnapRef.current;
      const pendingFallbackIdx = pendingBackFallbackIdxRef.current;

      if (pendingBackResolveRef.current) {
        const resolve = pendingBackResolveRef.current;
        pendingBackResolveRef.current = null;
        pendingBackPromiseRef.current = null;
        pendingBackFallbackSnapRef.current = null;
        resolve();
      }

      if (incomingState && incomingState.__nceCart) {
        const idx = Math.max(0, incomingState.seq);
        if (
          idx === snapshotRef.current.seq &&
          normalizeHashString(buildHashForSnapshot(incomingState)) ===
            normalizeHashString(buildHashForSnapshot(snapshotRef.current))
        ) {
          return;
        }
        navStackRef.current[idx] = incomingState;
        navIndexRef.current = idx;
        persistNavStackSession(navStackRef.current, idx);
        const viewChanged = incomingState.view !== snapshotRef.current.view;
        applySnapshotToReactState(incomingState, { scrollTop: viewChanged });
        return;
      }

      // Recover gracefully when browser/WebView emits popstate/hashchange with null state
      if (hadPendingBack && pendingFallbackSnap) {
        navIndexRef.current = pendingFallbackIdx;
        navStackRef.current[pendingFallbackIdx] = pendingFallbackSnap;
        persistNavStackSession(navStackRef.current, pendingFallbackIdx);
        try {
          window.history.replaceState(
            pendingFallbackSnap,
            '',
            buildHashForSnapshot(pendingFallbackSnap)
          );
        } catch {
          // ignore
        }
        const viewChanged = pendingFallbackSnap.view !== snapshotRef.current.view;
        applySnapshotToReactState(pendingFallbackSnap, { scrollTop: viewChanged });
        return;
      }

      // Ignore redundant hashchange if popstate already synchronized React state
      const currentSnapHash = normalizeHashString(buildHashForSnapshot(snapshotRef.current));
      if (!incomingState && normalizedCurrentHash === currentSnapHash) {
        return;
      }

      const stack = navStackRef.current;
      let matchedIdx = -1;
      for (let i = navIndexRef.current - 1; i >= 0; i -= 1) {
        const candidate = stack[i];
        if (candidate && normalizeHashString(buildHashForSnapshot(candidate)) === normalizedCurrentHash) {
          matchedIdx = i;
          break;
        }
      }
      if (matchedIdx === -1) {
        for (let i = stack.length - 1; i >= 0; i -= 1) {
          const candidate = stack[i];
          if (candidate && normalizeHashString(buildHashForSnapshot(candidate)) === normalizedCurrentHash) {
            matchedIdx = i;
            break;
          }
        }
      }

      if (matchedIdx >= 0) {
        const matched = stack[matchedIdx];
        navIndexRef.current = matchedIdx;
        persistNavStackSession(navStackRef.current, matchedIdx);
        try {
          window.history.replaceState(matched, '', buildHashForSnapshot(matched));
        } catch {
          // ignore
        }
        const viewChanged = matched.view !== snapshotRef.current.view;
        applySnapshotToReactState(matched, { scrollTop: viewChanged });
        return;
      }

      const parsed = parseHashToSnapshot(normalizedCurrentHash);
      const nextIdx = Math.max(0, navIndexRef.current - 1);
      const recovered: NavSnapshot = {
        ...initialNavSnapshot,
        ...parsed,
        __nceCart: true,
        seq: parsed.view === 'home' && !parsed.overlay ? 0 : nextIdx,
      };
      navIndexRef.current = recovered.seq;
      navStackRef.current[recovered.seq] = recovered;
      persistNavStackSession(navStackRef.current, recovered.seq);
      try {
        window.history.replaceState(recovered, '', buildHashForSnapshot(recovered));
      } catch {
        // ignore
      }
      const viewChanged = recovered.view !== snapshotRef.current.view;
      applySnapshotToReactState(recovered, { scrollTop: viewChanged });
    };

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as NavSnapshot | null;
      syncFromBrowserLocation(state);
    };

    const handleHashChange = () => {
      const histState = window.history.state as NavSnapshot | null;
      syncFromBrowserLocation(histState && histState.__nceCart ? histState : null);
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [applySnapshotToReactState, initialNavSnapshot, persistNavStackSession]);

  const commitSnapshot = useCallback(
    (
      buildNext: (cur: NavSnapshot) => NavSnapshot,
      opts?: { mode?: 'push' | 'replace'; scrollTop?: boolean }
    ) => {
      const execute = () => {
        let cur = snapshotRef.current;
        if (cur.view === 'catalog' && filtersRef.current.searchQuery !== cur.searchQuery) {
          cur = { ...cur, searchQuery: filtersRef.current.searchQuery };
          snapshotRef.current = cur;
          navStackRef.current[navIndexRef.current] = cur;
          persistNavStackSession(navStackRef.current, navIndexRef.current);
          try {
            window.history.replaceState(cur, '', buildHashForSnapshot(cur));
          } catch {
            // ignore
          }
        }

        const draft = buildNext(cur);
        const unchanged =
          draft.view === cur.view &&
          draft.productId === cur.productId &&
          draft.category === cur.category &&
          draft.searchQuery === cur.searchQuery &&
          draft.dealsOnly === cur.dealsOnly &&
          draft.checkoutStep === cur.checkoutStep &&
          draft.profileStep === cur.profileStep &&
          draft.overlay === cur.overlay;

        if (unchanged) {
          if (opts?.scrollTop) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          return;
        }

        const isReplacingDrawer =
          (cur.overlay === 'mobileMenu' || cur.overlay === 'mobileFilters') &&
          draft.overlay !== cur.overlay;
        const mode: 'push' | 'replace' =
          opts?.mode === 'replace' || isReplacingDrawer ? 'replace' : 'push';

        const nextIdx = mode === 'replace' ? navIndexRef.current : navIndexRef.current + 1;
        const nextSnap: NavSnapshot = {
          ...draft,
          __nceCart: true,
          seq: nextIdx,
        };
        const nextHash = buildHashForSnapshot(nextSnap);

        if (mode === 'replace') {
          navStackRef.current[nextIdx] = nextSnap;
          navIndexRef.current = nextIdx;
          persistNavStackSession(navStackRef.current, nextIdx);
          try {
            window.history.replaceState(nextSnap, '', nextHash);
          } catch {
            // ignore
          }
        } else {
          navStackRef.current = [...navStackRef.current.slice(0, navIndexRef.current + 1), nextSnap];
          navIndexRef.current = nextIdx;
          persistNavStackSession(navStackRef.current, nextIdx);

          const currentNormalizedHash = normalizeHashString(window.location.hash);
          if (currentNormalizedHash !== nextHash) {
            // Native hash assignment ensures Android WebView, mobile Chrome/Safari,
            // and iframe history stacks all record a real navigable step for the phone back button.
            suppressForwardHashRef.current = {
              hash: nextHash,
              seq: nextIdx,
              expiresAt: Date.now() + 400,
            };
            window.location.hash = nextHash;
            try {
              window.history.replaceState(nextSnap, '', nextHash);
            } catch {
              // ignore
            }
          } else {
            try {
              window.history.pushState(nextSnap, '', nextHash);
            } catch {
              // ignore
            }
          }
        }

        applySnapshotToReactState(nextSnap, { scrollTop: opts?.scrollTop });
      };

      if (pendingBackPromiseRef.current) {
        void pendingBackPromiseRef.current.then(execute);
      } else {
        execute();
      }
    },
    [applySnapshotToReactState, persistNavStackSession]
  );

  const performHistoryBack = useCallback(
    (fallbackSnap: NavSnapshot, fallbackIdx: number, scrollTop: boolean) => {
      if (pendingBackPromiseRef.current) {
        void pendingBackPromiseRef.current.then(() => {
          const curNow = snapshotRef.current;
          if (curNow.seq > 0) {
            const idxNow = Math.max(0, navIndexRef.current - 1);
            const prevNow =
              navStackRef.current[idxNow] || {
                ...initialNavSnapshot,
                seq: 0,
                view: 'home',
                overlay: null,
              };
            performHistoryBack(prevNow, idxNow, scrollTop);
          } else if (curNow.overlay) {
            commitSnapshot(
              (curr) => ({ ...curr, overlay: null, profileStep: 1 }),
              { mode: 'replace', scrollTop: false }
            );
          } else if (curNow.view !== 'home') {
            commitSnapshot(
              (curr) => ({ ...curr, view: 'home', overlay: null, profileStep: 1 }),
              { mode: 'replace', scrollTop: true }
            );
          }
        });
        return;
      }

      pendingBackFallbackSnapRef.current = fallbackSnap;
      pendingBackFallbackIdxRef.current = fallbackIdx;

      pendingBackPromiseRef.current = new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        pendingBackResolveRef.current = finish;

        setTimeout(() => {
          if (settled) return;
          pendingBackResolveRef.current = null;
          pendingBackPromiseRef.current = null;
          pendingBackFallbackSnapRef.current = null;

          // Deterministic fallback when browser/iframe/WebView doesn't emit popstate/hashchange
          navIndexRef.current = fallbackIdx;
          navStackRef.current[fallbackIdx] = fallbackSnap;
          persistNavStackSession(navStackRef.current, fallbackIdx);
          try {
            window.history.replaceState(fallbackSnap, '', buildHashForSnapshot(fallbackSnap));
          } catch {
            // ignore
          }
          const viewChanged = fallbackSnap.view !== snapshotRef.current.view;
          applySnapshotToReactState(fallbackSnap, { scrollTop: scrollTop && viewChanged });
          finish();
        }, 450);
      });

      window.history.back();
    },
    [applySnapshotToReactState, commitSnapshot, initialNavSnapshot, persistNavStackSession]
  );

  const openOverlay = useCallback(
    (overlay: AppOverlay, opts?: { replace?: boolean }) => {
      commitSnapshot(
        (cur) => ({
          ...cur,
          overlay,
          profileStep: overlay === 'completeProfile' ? 1 : cur.profileStep,
        }),
        { mode: opts?.replace ? 'replace' : 'push', scrollTop: false }
      );
    },
    [commitSnapshot]
  );

  const openLegalModal = useCallback(
    (tab: LegalTab) => {
      setLegalTab(tab);
      openOverlay('legal', {
        replace:
          snapshotRef.current.overlay === 'mobileMenu' ||
          snapshotRef.current.overlay === 'about',
      });
    },
    [openOverlay]
  );

  const closeOverlay = useCallback(() => {
    const run = () => {
      const cur = snapshotRef.current;
      if (!cur.overlay) return;

      const historyState = window.history.state as NavSnapshot | null;
      if (cur.seq > 0 && historyState?.__nceCart && historyState.seq === cur.seq) {
        const targetIdx = Math.max(0, navIndexRef.current - 1);
        const candidate = navStackRef.current[targetIdx];
        const fallbackSnap: NavSnapshot =
          candidate && candidate.overlay !== cur.overlay
            ? candidate
            : { ...cur, overlay: null, profileStep: 1, seq: targetIdx };
        performHistoryBack(fallbackSnap, targetIdx, false);
        return;
      }

      commitSnapshot(
        (curr) => ({ ...curr, overlay: null, profileStep: 1 }),
        { mode: 'replace', scrollTop: false }
      );
    };

    if (pendingBackPromiseRef.current) {
      void pendingBackPromiseRef.current.then(run);
    } else {
      run();
    }
  }, [commitSnapshot, performHistoryBack]);

  const setShowAuthModal = useCallback(
    (open: boolean) => {
      if (open) {
        openOverlay('auth');
      } else if (snapshotRef.current.overlay === 'auth') {
        closeOverlay();
      }
    },
    [openOverlay, closeOverlay]
  );

  const setShowCompleteProfileModal = useCallback(
    (open: boolean) => {
      if (open) {
        openOverlay('completeProfile');
      } else if (snapshotRef.current.overlay === 'completeProfile') {
        closeOverlay();
      }
    },
    [openOverlay, closeOverlay]
  );

  const setCheckoutStep = useCallback(
    (step: 1 | 2 | 3 | 4, opts?: { replace?: boolean }) => {
      commitSnapshot(
        (cur) => ({
          ...cur,
          checkoutStep: step,
          overlay: null,
        }),
        { mode: opts?.replace ? 'replace' : 'push', scrollTop: step === 4 }
      );
    },
    [commitSnapshot]
  );

  const setProfileStep = useCallback(
    (step: 1 | 2) => {
      commitSnapshot(
        (cur) => ({
          ...cur,
          profileStep: step,
        }),
        { mode: 'push', scrollTop: false }
      );
    },
    [commitSnapshot]
  );

  const selectCatalogCategory = useCallback(
    (category: CategoryName | 'All') => {
      commitSnapshot(
        (cur) => ({
          ...cur,
          view: 'catalog',
          category,
          dealsOnly: false,
          overlay: null,
        }),
        { mode: 'push', scrollTop: true }
      );
    },
    [commitSnapshot]
  );

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    if (snapshotRef.current.view === 'catalog') {
      commitSnapshot(
        (cur) => ({
          ...cur,
          category: 'All',
          searchQuery: '',
          dealsOnly: false,
        }),
        { mode: 'replace', scrollTop: false }
      );
    }
  }, [commitSnapshot]);

  const navigateTo = useCallback(
    (
      view: AppView,
      opts?: {
        productId?: string;
        category?: CategoryName | 'All';
        query?: string;
        dealsOnly?: boolean;
        replace?: boolean;
      }
    ) => {
      commitSnapshot(
        (cur) => ({
          ...cur,
          view,
          productId: opts?.productId !== undefined ? opts.productId : cur.productId,
          category:
            view === 'catalog' && opts?.category !== undefined ? opts.category : cur.category,
          searchQuery:
            view === 'catalog' && opts?.query !== undefined ? opts.query : cur.searchQuery,
          dealsOnly:
            view === 'catalog'
              ? opts?.dealsOnly !== undefined
                ? opts.dealsOnly
                : opts
                  ? false
                  : cur.dealsOnly
              : cur.dealsOnly,
          checkoutStep: view === 'checkout' ? 1 : cur.checkoutStep,
          overlay: null,
        }),
        { mode: opts?.replace ? 'replace' : 'push', scrollTop: true }
      );
    },
    [commitSnapshot]
  );

  const goBack = useCallback(() => {
    const cur = snapshotRef.current;
    if (cur.seq > 0) {
      const targetIdx = Math.max(0, navIndexRef.current - 1);
      const fallbackSnap: NavSnapshot =
        navStackRef.current[targetIdx] || {
          ...initialNavSnapshot,
          seq: 0,
          view: 'home',
          overlay: null,
        };
      performHistoryBack(fallbackSnap, targetIdx, true);
    } else if (cur.overlay) {
      closeOverlay();
    } else if (cur.view !== 'home') {
      navigateTo('home', { replace: true });
    }
  }, [closeOverlay, initialNavSnapshot, navigateTo, performHistoryBack]);

  const persistGuestCart = (next: CartItem[]) => {
    setCart(next);
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
  };

  const addToCart = useCallback(
    async (
      product: Product,
      opts?: { variantLabel?: string; price?: number; mrp?: number; quantity?: number; silent?: boolean }
    ) => {
      if (storefrontsLoaded && !isProductAvailableAtLocation(product)) {
        notify(
          'No service available here. We will inform you when we will be available.',
          'error'
        );
        return;
      }

      const variantSuffix = opts?.variantLabel ? `_${sanitizeId(opts.variantLabel)}` : '';
      const itemId = sanitizeId(`${product.id}${variantSuffix}`);
      const existing = cart.find((c) => c.id === itemId && !c.savedForLater);
      const qtyToAdd = Math.max(1, Math.floor(opts?.quantity || 1));
      const nextQty = Math.min(10, (existing?.quantity || 0) + qtyToAdd);
      const itemPrice = Math.max(1, opts?.price ?? product.price);
      const itemMrp = Math.max(itemPrice, opts?.mrp ?? product.mrp);

      const nextItem: CartItem = {
        id: itemId,
        userId: user?.uid || 'guest',
        productId: product.id,
        title: product.title,
        brand: product.brand,
        image: product.images[0] || '/src/assets/images/prod_fresh_produce_1795458065108.jpg',
        variantLabel: opts?.variantLabel || product.variants?.[0]?.optionLabel,
        price: itemPrice,
        mrp: itemMrp,
        quantity: nextQty,
        savedForLater: false,
      };

      if (user) {
        await upsertCartItem(user.uid, nextItem);
      } else {
        const filtered = cart.filter((c) => c.id !== itemId);
        persistGuestCart([...filtered, nextItem]);
      }
      if (!opts?.silent) {
        notify(`Added "${product.title}" to your cart`);
      }
    },
    [cart, user, notify, storefrontsLoaded, isProductAvailableAtLocation]
  );

  const addManyToCart = useCallback(
    async (
      entries: Array<{
        product: Product;
        variantLabel?: string;
        price?: number;
        mrp?: number;
        quantity?: number;
      }>
    ): Promise<number> => {
      if (entries.length === 0) return 0;

      const availableEntries = storefrontsLoaded
        ? entries.filter((e) => isProductAvailableAtLocation(e.product))
        : entries;
      if (availableEntries.length === 0) {
        notify(
          'No service available here. We will inform you when we will be available.',
          'error'
        );
        return 0;
      }

      const cartMap = new Map<string, CartItem>(cart.map((c) => [c.id, c]));
      const touchedIds = new Set<string>();

      for (const entry of availableEntries) {
        const variantLabel = entry.variantLabel || entry.product.variants?.[0]?.optionLabel;
        const variantSuffix = variantLabel ? `_${sanitizeId(variantLabel)}` : '';
        const itemId = sanitizeId(`${entry.product.id}${variantSuffix}`);
        const existing = cartMap.get(itemId);
        const existingActiveQty = existing && !existing.savedForLater ? existing.quantity : 0;
        const qtyToAdd = Math.max(1, Math.floor(entry.quantity || 1));
        const nextQty = Math.min(10, Math.max(1, existingActiveQty + qtyToAdd));
        const itemPrice = Math.max(1, entry.price ?? entry.product.price);
        const itemMrp = Math.max(itemPrice, entry.mrp ?? entry.product.mrp);

        const nextItem: CartItem = {
          id: itemId,
          userId: user?.uid || 'guest',
          productId: entry.product.id,
          title: entry.product.title,
          brand: entry.product.brand,
          image: entry.product.images[0] || '/src/assets/images/prod_fresh_produce_1795458065108.jpg',
          variantLabel,
          price: itemPrice,
          mrp: itemMrp,
          quantity: nextQty,
          savedForLater: false,
        };

        cartMap.set(itemId, nextItem);
        touchedIds.add(itemId);
      }

      if (user) {
        await Promise.all(
          Array.from(touchedIds).map((id) => upsertCartItem(user.uid, cartMap.get(id)!))
        );
      } else {
        persistGuestCart(Array.from(cartMap.values()));
      }

      return touchedIds.size;
    },
    [cart, user, storefrontsLoaded, isProductAvailableAtLocation, notify]
  );

  const updateCartQty = useCallback(
    async (itemId: string, quantity: number) => {
      const clamped = Math.min(10, Math.max(1, quantity));
      const existing = cart.find((c) => c.id === itemId);
      if (!existing) return;

      if (user) {
        await upsertCartItem(user.uid, { ...existing, quantity: clamped });
      } else {
        persistGuestCart(cart.map((c) => (c.id === itemId ? { ...c, quantity: clamped } : c)));
      }
    },
    [cart, user]
  );

  const updateCartItemVariant = useCallback(
    async (itemId: string, product: Product, variant: ProductVariant) => {
      const current = cart.find((c) => c.id === itemId);
      if (!current) return;

      const newVariantLabel = [variant.colorName, variant.optionLabel].filter(Boolean).join(' · ');
      const newPrice = Math.max(1, product.price + (variant.priceDelta || 0));
      const newMrp = Math.max(newPrice, product.mrp + (variant.priceDelta || 0));
      const newItemId = sanitizeId(
        `${product.id}${newVariantLabel ? `_${sanitizeId(newVariantLabel)}` : ''}`
      );

      if (newItemId === itemId) {
        if (
          current.price !== newPrice ||
          current.mrp !== newMrp ||
          current.variantLabel !== newVariantLabel
        ) {
          const updated: CartItem = {
            ...current,
            variantLabel: newVariantLabel,
            price: newPrice,
            mrp: newMrp,
          };
          if (user) {
            await upsertCartItem(user.uid, updated);
          } else {
            persistGuestCart(cart.map((c) => (c.id === itemId ? updated : c)));
          }
        }
        return;
      }

      const existingTarget = cart.find(
        (c) => c.id === newItemId && c.savedForLater === current.savedForLater
      );
      const nextQty = existingTarget
        ? Math.min(10, existingTarget.quantity + current.quantity)
        : current.quantity;

      const nextItem: CartItem = {
        id: newItemId,
        userId: user?.uid || 'guest',
        productId: product.id,
        title: product.title,
        brand: product.brand,
        image: product.images[0] || current.image,
        variantLabel: newVariantLabel,
        price: newPrice,
        mrp: newMrp,
        quantity: nextQty,
        savedForLater: current.savedForLater,
      };

      if (user) {
        await upsertCartItem(user.uid, nextItem);
        await removeCartItem(user.uid, itemId);
      } else {
        const filtered = cart.filter((c) => c.id !== itemId && c.id !== newItemId);
        persistGuestCart([...filtered, nextItem]);
      }
      notify(`Updated "${product.title}" to ${newVariantLabel} (${formatINR(newPrice)})`, 'info');
    },
    [cart, user, notify]
  );

  const moveCartSavedStatus = useCallback(
    async (itemId: string, savedForLater: boolean) => {
      const existing = cart.find((c) => c.id === itemId);
      if (!existing) return;

      if (user) {
        await upsertCartItem(user.uid, { ...existing, savedForLater });
      } else {
        persistGuestCart(cart.map((c) => (c.id === itemId ? { ...c, savedForLater } : c)));
      }
      notify(savedForLater ? 'Saved item for later' : 'Moved item back to cart', 'info');
    },
    [cart, user, notify]
  );

  const deleteFromCart = useCallback(
    async (itemId: string) => {
      if (user) {
        await removeCartItem(user.uid, itemId);
      } else {
        persistGuestCart(cart.filter((c) => c.id !== itemId));
      }
      notify('Removed item from cart', 'info');
    },
    [cart, user, notify]
  );

  const emptyActiveCart = useCallback(async () => {
    const activeIds = cartItems.map((i) => i.id);
    if (user) {
      await clearActiveCart(user.uid, activeIds);
    } else {
      persistGuestCart(cart.filter((i) => i.savedForLater));
    }
  }, [cart, cartItems, user]);

  const isInWishlist = useCallback(
    (productId: string) => wishlist.some((w) => w.productId === productId),
    [wishlist]
  );

  const toggleWishlist = useCallback(
    async (product: Product) => {
      const exists = isInWishlist(product.id);
      if (user) {
        await toggleWishlistItem(user.uid, product, exists);
      } else {
        let next: WishlistItem[];
        if (exists) {
          next = wishlist.filter((w) => w.productId !== product.id);
        } else {
          next = [
            ...wishlist,
            {
              productId: product.id,
              userId: 'guest',
              title: product.title,
              brand: product.brand,
              category: product.category,
              image: product.images[0] || '/src/assets/images/prod_fresh_produce_1795458065108.jpg',
              price: product.price,
              mrp: product.mrp,
              rating: product.rating,
            },
          ];
        }
        setWishlist(next);
        localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
      }
      notify(exists ? 'Removed from Wishlist' : 'Saved to Wishlist', 'info');
    },
    [isInWishlist, user, wishlist, notify]
  );

  const dismissLoginWelcome = useCallback(() => {
    setShowLoginWelcome(false);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    pendingWelcomeForSignInRef.current = true;
    try {
      autoPromptedProfileForUidRef.current = null;
      await signInWithPopup(auth, googleProvider);
      if (snapshotRef.current.overlay === 'auth') {
        closeOverlay();
      }
      pendingWelcomeForSignInRef.current = false;
      setShowLoginWelcome(true);
    } catch (err) {
      pendingWelcomeForSignInRef.current = false;
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      if (!msg.includes('popup-closed-by-user')) {
        notify(`Sign-in error: ${msg}`, 'error');
      }
    }
  }, [closeOverlay, notify]);

  const logout = useCallback(async () => {
    setShowLoginWelcome(false);
    await signOut(auth);
    notify('Signed out successfully', 'info');
    if (
      activeView === 'admin' ||
      activeView === 'orders' ||
      activeView === 'account' ||
      activeView === 'shop' ||
      activeView === 'rider'
    ) {
      navigateTo('home', { replace: true });
    }
  }, [activeView, navigateTo, notify]);

  const seedDatabaseCatalog = useCallback(async () => {
    const count = await seedCatalogToFirestore();
    notify(`Seeded ${count} products into Firestore`);
  }, [notify]);

  const activeDealNotifications = useMemo(
    () => dealNotifications.filter((n) => n.isActive),
    [dealNotifications]
  );

  const deliveryNotifications = useMemo<DeliveryPinNotification[]>(() => {
    return orders
      .filter(
        (o) =>
          o.status === 'Out for Delivery' &&
          typeof o.deliveryCode === 'string' &&
          /^\d{4}$/.test(o.deliveryCode) &&
          !o.deliveryCodeVerified
      )
      .map((o) => ({
        id: `${o.id}_${o.deliveryCode}`,
        orderId: o.id,
        deliveryCode: o.deliveryCode!,
        generatedAt: o.deliveryCodeGeneratedAt || new Date().toISOString(),
        itemCount: o.items.reduce((sum, item) => sum + item.quantity, 0),
        finalAmount: o.finalAmount,
        estimatedDelivery: o.estimatedDelivery,
        city: o.shippingAddress.city,
      }));
  }, [orders]);

  useEffect(() => {
    if (!user) {
      ordersSnapshotInitializedRef.current = false;
      seenDeliveryAlertsRef.current.clear();
      return;
    }
    if (!ordersSnapshotInitializedRef.current) {
      ordersSnapshotInitializedRef.current = true;
      for (const d of deliveryNotifications) {
        seenDeliveryAlertsRef.current.add(d.id);
      }
      return;
    }
    for (const d of deliveryNotifications) {
      if (!seenDeliveryAlertsRef.current.has(d.id)) {
        seenDeliveryAlertsRef.current.add(d.id);
        notify(
          `Rider on the way! Delivery PIN for #${d.orderId.slice(-8)}: ${d.deliveryCode}`,
          'info'
        );
      }
    }
  }, [user, deliveryNotifications, notify]);

  // Active incomplete orders for Admin Notification Bar (auto-clears on Delivered or Cancelled)
  const adminOrderNotifications = useMemo<Order[]>(() => {
    if (!isAdmin) return [];
    return adminOrders.filter((o) => o.status !== 'Delivered' && o.status !== 'Cancelled');
  }, [isAdmin, adminOrders]);

  // Active broadcast + self-controlled orders for Registered Shop / Restaurant Partner
  const shopOrderNotifications = useMemo<Order[]>(() => {
    if (!isActiveShopPartner || !myShop) return [];
    const activeOpen = myShop.isOpen ? shopOpenOrders : [];
    const activeControlled = shopAcceptedOrders.filter(
      (o) => o.status !== 'Delivered' && o.status !== 'Cancelled'
    );
    const seenIds = new Set<string>();
    const combined: Order[] = [];
    for (const o of [...activeOpen, ...activeControlled]) {
      if (!seenIds.has(o.id)) {
        seenIds.add(o.id);
        combined.push(o);
      }
    }
    return combined;
  }, [isActiveShopPartner, myShop, shopOpenOrders, shopAcceptedOrders]);

  // Unseen newly placed orders that keep repeating voice alert until Seen or Accepted by any Shop/Admin
  const unseenPendingNewOrders = useMemo<Order[]>(() => {
    const byId = new Map<string, Order>();
    if (isAdmin) {
      for (const o of adminOrders) {
        if (o.status === 'Ordered' && !o.acceptedByShopId && !readAdminOrderNotifIds.includes(o.id)) {
          byId.set(o.id, o);
        }
      }
    }
    if (isActiveShopPartner && myShop?.isOpen) {
      for (const o of shopOpenOrders) {
        if (o.status === 'Ordered' && !o.acceptedByShopId && !readAdminOrderNotifIds.includes(o.id)) {
          byId.set(o.id, o);
        }
      }
    }
    return Array.from(byId.values());
  }, [isAdmin, adminOrders, isActiveShopPartner, myShop?.isOpen, shopOpenOrders, readAdminOrderNotifIds]);

  // Real-time toast trigger when a new customer order arrives for Admin
  useEffect(() => {
    if (!user || !isAdmin || !adminOrdersLoaded) {
      return;
    }

    if (!adminOrdersInitializedRef.current) {
      adminOrdersInitializedRef.current = true;
      for (const o of adminOrders) {
        seenAdminOrderIdsRef.current.add(o.id);
      }
      return;
    }

    for (const o of adminOrders) {
      if (!seenAdminOrderIdsRef.current.has(o.id)) {
        seenAdminOrderIdsRef.current.add(o.id);
        if (o.status !== 'Delivered' && o.status !== 'Cancelled') {
          notify(
            `New Order #${o.id.slice(-8)} · ${formatINR(o.finalAmount)} from ${o.shippingAddress.fullName}`,
            'info'
          );
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
            try {
              new Notification('NCE CART Admin · New Order', {
                body: `Order #${o.id.slice(-8)} (${formatINR(o.finalAmount)}) from ${o.shippingAddress.fullName}`,
              });
            } catch {
              // ignore background notification error
            }
          }
        }
      }
    }
  }, [user, isAdmin, adminOrders, adminOrdersLoaded, notify]);

  // Real-time toast broadcast when a new customer order arrives for All Active Open Shops
  useEffect(() => {
    if (!user || !isActiveShopPartner || !myShop || !shopOpenOrdersLoaded) {
      return;
    }

    if (!shopOpenOrdersInitializedRef.current) {
      shopOpenOrdersInitializedRef.current = true;
      for (const o of shopOpenOrders) {
        seenShopOpenOrderIdsRef.current.add(o.id);
      }
      return;
    }

    for (const o of shopOpenOrders) {
      if (!seenShopOpenOrderIdsRef.current.has(o.id)) {
        seenShopOpenOrderIdsRef.current.add(o.id);
        if (myShop.isOpen) {
          notify(
            `New Broadcast Order #${o.id.slice(-8)} · ${formatINR(o.finalAmount)} (${o.shippingAddress.city}) — Accept fast!`,
            'info'
          );
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
            try {
              new Notification(`${myShop.shopName} · New Order Alert`, {
                body: `Order #${o.id.slice(-8)} · ${formatINR(o.finalAmount)} (${o.shippingAddress.city})`,
              });
            } catch {
              // ignore background notification error
            }
          }
        }
      }
    }
  }, [user, isActiveShopPartner, myShop, shopOpenOrders, shopOpenOrdersLoaded, notify]);

  const voiceFeedReady =
    (isAdmin && adminOrdersLoaded) ||
    (isActiveShopPartner && Boolean(myShop?.isOpen) && shopOpenOrdersLoaded);

  // Repeating "New order, please accept." voice loop until Seen/Accepted by this user OR claimed by any shop
  useEffect(() => {
    const active =
      Boolean(user) &&
      voiceFeedReady &&
      adminSoundEnabled &&
      unseenPendingNewOrders.length > 0;

    shouldPlayOrderVoiceRef.current = active;

    if (!active) {
      const shouldThank =
        wasVoiceLoopActiveRef.current &&
        acknowledgedByUserRef.current &&
        Boolean(user) &&
        voiceFeedReady &&
        adminSoundEnabled &&
        unseenPendingNewOrders.length === 0;

      wasVoiceLoopActiveRef.current = false;
      acknowledgedByUserRef.current = false;
      stopNewOrderVoiceAlert();
      if (shouldThank) {
        speakThankYouResponse();
      }
      return;
    }

    acknowledgedByUserRef.current = false;
    wasVoiceLoopActiveRef.current = true;
    void playNewOrderVoiceAlert();
    const intervalId = window.setInterval(() => {
      if (shouldPlayOrderVoiceRef.current) {
        void playNewOrderVoiceAlert();
      }
    }, 4500);

    return () => {
      window.clearInterval(intervalId);
      stopNewOrderVoiceAlert();
    };
  }, [user, voiceFeedReady, adminSoundEnabled, unseenPendingNewOrders.length]);

  const unreadNotificationCount = useMemo(() => {
    const unreadDeals = activeDealNotifications.filter(
      (n) => !readNotificationIds.includes(n.id)
    ).length;
    const unreadDelivery = deliveryNotifications.filter(
      (n) => !readDeliveryNotifIds.includes(n.id)
    ).length;
    const partnerList = isAdmin
      ? adminOrderNotifications
      : isActiveShopPartner
        ? shopOrderNotifications
        : [];
    const unreadPartnerOrders = partnerList.filter(
      (o) => !readAdminOrderNotifIds.includes(o.id)
    ).length;
    return unreadDeals + unreadDelivery + unreadPartnerOrders;
  }, [
    activeDealNotifications,
    readNotificationIds,
    deliveryNotifications,
    readDeliveryNotifIds,
    isAdmin,
    adminOrderNotifications,
    isActiveShopPartner,
    shopOrderNotifications,
    readAdminOrderNotifIds,
  ]);

  const liveAdminOrderAlert = useMemo(() => {
    if (!isAdmin) return null;
    return (
      adminOrderNotifications.find(
        (o) =>
          (o.status === 'Ordered' || o.status === 'Return Requested') &&
          !readAdminOrderNotifIds.includes(o.id) &&
          !dismissedAdminOrderPopupIds.includes(o.id)
      ) ?? null
    );
  }, [isAdmin, adminOrderNotifications, readAdminOrderNotifIds, dismissedAdminOrderPopupIds]);

  const liveShopOrderAlert = useMemo(() => {
    if (!isActiveShopPartner || !myShop?.isOpen) return null;
    return (
      shopOpenOrders.find(
        (o) =>
          o.status === 'Ordered' &&
          !o.acceptedByShopId &&
          !readAdminOrderNotifIds.includes(o.id) &&
          !dismissedAdminOrderPopupIds.includes(o.id)
      ) ?? null
    );
  }, [
    isActiveShopPartner,
    myShop?.isOpen,
    shopOpenOrders,
    readAdminOrderNotifIds,
    dismissedAdminOrderPopupIds,
  ]);

  const liveDeliveryAlert = useMemo(() => {
    return (
      deliveryNotifications.find(
        (n) => !readDeliveryNotifIds.includes(n.id) && !dismissedDeliveryPopupIds.includes(n.id)
      ) ?? null
    );
  }, [deliveryNotifications, readDeliveryNotifIds, dismissedDeliveryPopupIds]);

  const liveDealAlert = useMemo(() => {
    return (
      activeDealNotifications.find(
        (n) => !readNotificationIds.includes(n.id) && !dismissedPopupIds.includes(n.id)
      ) ?? null
    );
  }, [activeDealNotifications, readNotificationIds, dismissedPopupIds]);

  const markNotificationRead = useCallback((id: string) => {
    setReadNotificationIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [id, ...prev].slice(0, 100);
      try {
        localStorage.setItem(READ_DEAL_NOTIFS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const markDeliveryNotificationRead = useCallback((id: string) => {
    setReadDeliveryNotifIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [id, ...prev].slice(0, 100);
      try {
        localStorage.setItem(READ_DELIVERY_NOTIFS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const markAdminOrderNotifRead = useCallback((orderId: string) => {
    acknowledgedByUserRef.current = true;
    setReadAdminOrderNotifIds((prev) => {
      if (prev.includes(orderId)) return prev;
      const next = [orderId, ...prev].slice(0, 150);
      try {
        localStorage.setItem(READ_ADMIN_ORDER_NOTIFS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const dismissLiveDeliveryAlert = useCallback((id: string) => {
    setDismissedDeliveryPopupIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [id, ...prev].slice(0, 100);
      try {
        localStorage.setItem(DISMISSED_DELIVERY_POPUPS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const dismissLiveAdminOrderAlert = useCallback((orderId: string) => {
    setDismissedAdminOrderPopupIds((prev) => {
      if (prev.includes(orderId)) return prev;
      const next = [orderId, ...prev].slice(0, 150);
      try {
        localStorage.setItem(DISMISSED_ADMIN_ORDER_POPUPS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const toggleAdminSound = useCallback(() => {
    setAdminSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(ADMIN_SOUND_ENABLED_KEY, String(next));
      } catch {
        // ignore
      }
      if (!next) {
        wasVoiceLoopActiveRef.current = false;
        stopNewOrderVoiceAlert();
      } else {
        void playNewOrderVoiceAlert();
      }
      return next;
    });
  }, []);

  const testAdminOrderSound = useCallback(() => {
    void playNewOrderVoiceAlert().then((played) => {
      if (!played) {
        notify('Click anywhere on the page to enable browser sound alerts', 'info');
      }
    });
  }, [notify]);

  const markAllNotificationsRead = useCallback(() => {
    acknowledgedByUserRef.current = true;
    setReadNotificationIds((prev) => {
      const merged = Array.from(
        new Set([...activeDealNotifications.map((n) => n.id), ...prev])
      ).slice(0, 100);
      try {
        localStorage.setItem(READ_DEAL_NOTIFS_KEY, JSON.stringify(merged));
      } catch {
        // ignore quota errors
      }
      return merged;
    });
    setDismissedPopupIds((prev) => {
      const merged = Array.from(
        new Set([...activeDealNotifications.map((n) => n.id), ...prev])
      ).slice(0, 100);
      try {
        localStorage.setItem(DISMISSED_DEAL_POPUPS_KEY, JSON.stringify(merged));
      } catch {
        // ignore quota errors
      }
      return merged;
    });
    setReadDeliveryNotifIds((prev) => {
      const merged = Array.from(
        new Set([...deliveryNotifications.map((n) => n.id), ...prev])
      ).slice(0, 100);
      try {
        localStorage.setItem(READ_DELIVERY_NOTIFS_KEY, JSON.stringify(merged));
      } catch {
        // ignore quota errors
      }
      return merged;
    });
    setDismissedDeliveryPopupIds((prev) => {
      const merged = Array.from(
        new Set([...deliveryNotifications.map((n) => n.id), ...prev])
      ).slice(0, 100);
      try {
        localStorage.setItem(DISMISSED_DELIVERY_POPUPS_KEY, JSON.stringify(merged));
      } catch {
        // ignore quota errors
      }
      return merged;
    });
    if (isAdmin || isActiveShopPartner) {
      const idsToMark = [
        ...adminOrderNotifications.map((o) => o.id),
        ...shopOrderNotifications.map((o) => o.id),
      ];
      setReadAdminOrderNotifIds((prev) => {
        const merged = Array.from(new Set([...idsToMark, ...prev])).slice(0, 150);
        try {
          localStorage.setItem(READ_ADMIN_ORDER_NOTIFS_KEY, JSON.stringify(merged));
        } catch {
          // ignore quota errors
        }
        return merged;
      });
      setDismissedAdminOrderPopupIds((prev) => {
        const merged = Array.from(new Set([...idsToMark, ...prev])).slice(0, 150);
        try {
          localStorage.setItem(DISMISSED_ADMIN_ORDER_POPUPS_KEY, JSON.stringify(merged));
        } catch {
          // ignore quota errors
        }
        return merged;
      });
    }
  }, [
    activeDealNotifications,
    deliveryNotifications,
    isAdmin,
    adminOrderNotifications,
    isActiveShopPartner,
    shopOrderNotifications,
  ]);

  const dismissLiveDealAlert = useCallback((id: string) => {
    setDismissedPopupIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [id, ...prev].slice(0, 100);
      try {
        localStorage.setItem(DISMISSED_DEAL_POPUPS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const openDealNotification = useCallback(
    (notification: DealNotification) => {
      markNotificationRead(notification.id);
      dismissLiveDealAlert(notification.id);
      const code = notification.promoCode?.trim().toUpperCase();
      if (code) {
        setAppliedCoupon(code);
        notify(`Promo code ${code} ready! Applied to your cart.`);
      }
      navigateTo('catalog', {
        category: notification.targetCategory,
        dealsOnly: notification.dealsOnly,
        query: '',
      });
    },
    [markNotificationRead, dismissLiveDealAlert, navigateTo, notify]
  );

  const openAdminOrderNotification = useCallback(
    (orderId: string) => {
      markAdminOrderNotifRead(orderId);
      dismissLiveAdminOrderAlert(orderId);
      setAdminFocusOrderRequest({ orderId, seq: Date.now() });
      navigateTo('admin');
    },
    [markAdminOrderNotifRead, dismissLiveAdminOrderAlert, navigateTo]
  );

  const openShopOrderNotification = useCallback(
    (orderId: string) => {
      markAdminOrderNotifRead(orderId);
      dismissLiveAdminOrderAlert(orderId);
      setShopFocusOrderRequest({ orderId, seq: Date.now() });
      navigateTo('shop');
    },
    [markAdminOrderNotifRead, dismissLiveAdminOrderAlert, navigateTo]
  );

  const clearAdminFocusOrderRequest = useCallback(() => {
    setAdminFocusOrderRequest(null);
  }, []);

  const clearShopFocusOrderRequest = useCallback(() => {
    setShopFocusOrderRequest(null);
  }, []);

  const acceptOrderAsShop = useCallback(
    async (orderId: string): Promise<boolean> => {
      if (!myShop || myShop.status !== 'Active') {
        notify('Register an active shop account first to accept orders', 'error');
        return false;
      }
      setClaimingOrderId(orderId);
      acknowledgedByUserRef.current = true;
      try {
        await acceptOrderByShop(orderId, myShop);
        markAdminOrderNotifRead(orderId);
        dismissLiveAdminOrderAlert(orderId);
        setShopFocusOrderRequest({ orderId, seq: Date.now() });
        notify(`Order #${orderId.slice(-8)} accepted! You now control its fulfillment.`);
        return true;
      } catch (err) {
        markAdminOrderNotifRead(orderId);
        dismissLiveAdminOrderAlert(orderId);
        const msg = err instanceof Error ? err.message : 'Could not accept this order';
        notify(msg, 'error');
        return false;
      } finally {
        setClaimingOrderId(null);
      }
    },
    [myShop, markAdminOrderNotifRead, dismissLiveAdminOrderAlert, notify]
  );

  const acceptOrderAsRider = useCallback(
    async (orderId: string): Promise<boolean> => {
      if (!myRider || myRider.status !== 'Active') {
        notify('Register an active delivery rider profile first to claim pickups', 'error');
        return false;
      }
      setClaimingRiderOrderId(orderId);
      try {
        await claimOrderForDelivery(orderId, myRider);
        notify(`Pickup #${orderId.slice(-8)} assigned to you!`);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not claim this pickup';
        notify(msg, 'error');
        return false;
      } finally {
        setClaimingRiderOrderId(null);
      }
    },
    [myRider, notify]
  );

  const requestBrowserNotificationPermission = useCallback(async (): Promise<
    NotificationPermission | 'unsupported'
  > => {
    if (typeof Notification === 'undefined') {
      notify('Browser desktop notifications are not supported in this browser.', 'info');
      return 'unsupported';
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        notify('Live browser alerts enabled for new orders & delivery PINs!');
      } else if (perm === 'denied') {
        notify('Browser alerts blocked — enable them in site settings anytime.', 'info');
      }
      return perm;
    } catch {
      return 'default';
    }
  }, [notify]);

  const value: StoreContextValue = {
    user,
    authReady,
    userProfile,
    isAdmin,
    myShop,
    myShopLoaded,
    isActiveShopPartner,
    shopOpenOrders,
    shopAcceptedOrders,
    shopOrderNotifications,
    claimingOrderId,
    acceptOrderAsShop,
    myRider,
    myRiderLoaded,
    isActiveRider,
    riderAvailableOrders,
    riderMyOrders,
    claimingRiderOrderId,
    acceptOrderAsRider,
    requestBrowserNotificationPermission,
    products,
    productsLoading,
    banners,
    bannersLoading,
    dealNotifications,
    activeDealNotifications,
    dealNotificationsLoading,
    readNotificationIds,
    deliveryNotifications,
    readDeliveryNotifIds,
    adminOrders,
    adminOrderNotifications,
    readAdminOrderNotifIds,
    adminSoundEnabled,
    toggleAdminSound,
    testAdminOrderSound,
    unreadNotificationCount,
    liveDealAlert,
    liveDeliveryAlert,
    liveAdminOrderAlert,
    liveShopOrderAlert,
    markNotificationRead,
    markDeliveryNotificationRead,
    markAdminOrderNotifRead,
    markAllNotificationsRead,
    dismissLiveDealAlert,
    dismissLiveDeliveryAlert,
    dismissLiveAdminOrderAlert,
    openDealNotification,
    openAdminOrderNotification,
    openShopOrderNotification,
    adminFocusOrderRequest,
    clearAdminFocusOrderRequest,
    shopFocusOrderRequest,
    clearShopFocusOrderRequest,
    appliedCoupon,
    setAppliedCoupon,
    catalogSeededInDb,
    cartItems,
    savedForLaterItems,
    wishlistItems: wishlist,
    addresses,
    orders,
    storefronts,
    storefrontsLoaded,
    availableStorefrontsAtLocation: currentLocationService.availableStorefronts,
    closedStorefrontsAtLocation: currentLocationService.closedStorefronts,
    isCurrentLocationServiceable: !storefrontsLoaded ? true : currentLocationService.isServiceable,
    serviceableZones,
    checkPincodeServiceability,
    isProductAvailableAtLocation,
    deliveryLocation,
    setDeliveryPincode,
    activeView,
    selectedProductId,
    lastCreatedOrder,
    setLastCreatedOrder,
    navigateTo,
    selectCatalogCategory,
    canGoBack,
    goBack,
    checkoutStep: checkoutStepState,
    setCheckoutStep,
    profileStep: profileStepState,
    setProfileStep,
    activeOverlay,
    openOverlay,
    closeOverlay,
    legalTab,
    openLegalModal,
    filters,
    setFilters,
    resetFilters,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
    addToCart,
    addManyToCart,
    updateCartQty,
    updateCartItemVariant,
    moveCartSavedStatus,
    deleteFromCart,
    emptyActiveCart,
    toggleWishlist,
    isInWishlist,
    signInWithGoogle,
    logout,
    showAuthModal,
    setShowAuthModal,
    showCompleteProfileModal,
    setShowCompleteProfileModal,
    showLoginWelcome,
    dismissLoginWelcome,
    needsProfileCompletion,
    toasts,
    notify,
    refreshUserProfile: setUserProfile,
    seedDatabaseCatalog,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
