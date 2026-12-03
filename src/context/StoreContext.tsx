import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { SEED_PRODUCTS } from '../data/seedProducts';
import { auth, googleProvider } from '../lib/firebase';
import {
  checkIsAdmin,
  clearActiveCart,
  removeCartItem,
  seedCatalogToFirestore,
  subscribeAddresses,
  subscribeCart,
  subscribeProducts,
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
  type DeliveryLocation,
  type Order,
  type Product,
  type SortOption,
  type UserProfile,
  type WishlistItem,
} from '../types';
import { lookupPincode, sanitizeId } from '../utils/format';

export type AppOverlay =
  | 'auth'
  | 'completeProfile'
  | 'pincode'
  | 'about'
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
  products: Product[];
  productsLoading: boolean;
  catalogSeededInDb: boolean;
  cartItems: CartItem[];
  savedForLaterItems: CartItem[];
  wishlistItems: WishlistItem[];
  addresses: Address[];
  orders: Order[];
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
  filters: CatalogFilterState;
  setFilters: React.Dispatch<React.SetStateAction<CatalogFilterState>>;
  resetFilters: () => void;
  recentSearches: string[];
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  addToCart: (product: Product, opts?: { variantLabel?: string; price?: number; mrp?: number; quantity?: number }) => Promise<void>;
  updateCartQty: (itemId: string, quantity: number) => Promise<void>;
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

  const showAuthModal = activeOverlay === 'auth';
  const showCompleteProfileModal = activeOverlay === 'completeProfile';

  const autoPromptedProfileForUidRef = useRef<string | null>(null);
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

  // Subscribe to public Firestore product catalog
  useEffect(() => {
    const unsub = subscribeProducts((items) => {
      setDbProducts(items);
      setHasLoadedDbProducts(true);
      setProductsLoading(false);
    });
    return () => unsub();
  }, []);

  // Auth listener & user subscriptions
  useEffect(() => {
    let unsubCart: (() => void) | undefined;
    let unsubWishlist: (() => void) | undefined;
    let unsubAddresses: (() => void) | undefined;
    let unsubOrders: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      unsubCart?.();
      unsubWishlist?.();
      unsubAddresses?.();
      unsubOrders?.();

      if (firebaseUser) {
        setProfileLoaded(false);
        setAddressesLoaded(false);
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
        } catch (err) {
          console.error('Error initializing signed-in user state:', err);
          setProfileLoaded(true);
          setAddressesLoaded(true);
        }
      } else {
        setUserProfile(null);
        setProfileLoaded(false);
        setIsAdmin(false);
        setAddresses([]);
        setAddressesLoaded(false);
        setOrders([]);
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
      autoPromptedProfileForUidRef.current !== user.uid
    ) {
      autoPromptedProfileForUidRef.current = user.uid;
      openOverlay('completeProfile');
    }
  }, [user, needsProfileCompletion]);

  const validDbProducts = useMemo(
    () => dbProducts.filter((p) => CATEGORIES.includes(p.category)),
    [dbProducts]
  );

  const hasLegacyNonFoodProducts = useMemo(
    () => dbProducts.some((p) => !CATEGORIES.includes(p.category)),
    [dbProducts]
  );

  const CATALOG_RELEASE_MS = Date.parse('2026-12-02T22:07:30-08:00');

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

  const setDeliveryPincode = useCallback(
    (pincode: string, override?: { city?: string; state?: string }) => {
      const found = lookupPincode(pincode);
      if (!found) return false;
      const loc: DeliveryLocation = {
        ...found,
        city: override?.city?.trim() || found.city,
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
      notify(`Delivery location updated to ${loc.city} (${loc.pincode})`, 'info');
      return true;
    },
    [notify]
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
        };
      });

      if (opts?.scrollTop) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  useEffect(() => {
    const existing = window.history.state as NavSnapshot | null;
    if (existing && existing.__nceCart) {
      const normalized: NavSnapshot = {
        ...initialNavSnapshot,
        ...existing,
        __nceCart: true,
      };
      if (normalized.seq > 0) {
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
      applySnapshotToReactState(normalized);
    } else {
      navStackRef.current = [initialNavSnapshot];
      navIndexRef.current = 0;
      window.history.replaceState(initialNavSnapshot, '', buildHashForSnapshot(initialNavSnapshot));
    }

    const handlePopState = (event: PopStateEvent) => {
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

      const state = event.state as NavSnapshot | null;
      if (state && state.__nceCart) {
        const idx = Math.max(0, state.seq);
        if (!navStackRef.current[idx]) {
          navStackRef.current[idx] = state;
        } else {
          navStackRef.current[idx] = state;
        }
        navIndexRef.current = idx;
        const viewChanged = state.view !== snapshotRef.current.view;
        applySnapshotToReactState(state, { scrollTop: viewChanged });
        return;
      }

      // Recover gracefully when browser/WebView emits popstate with null state
      if (hadPendingBack && pendingFallbackSnap) {
        navIndexRef.current = pendingFallbackIdx;
        navStackRef.current[pendingFallbackIdx] = pendingFallbackSnap;
        window.history.replaceState(
          pendingFallbackSnap,
          '',
          buildHashForSnapshot(pendingFallbackSnap)
        );
        const viewChanged = pendingFallbackSnap.view !== snapshotRef.current.view;
        applySnapshotToReactState(pendingFallbackSnap, { scrollTop: viewChanged });
        return;
      }

      const currentHash = window.location.hash;
      const stack = navStackRef.current;
      let matchedIdx = -1;
      for (let i = navIndexRef.current - 1; i >= 0; i -= 1) {
        const candidate = stack[i];
        if (candidate && buildHashForSnapshot(candidate) === currentHash) {
          matchedIdx = i;
          break;
        }
      }
      if (matchedIdx === -1) {
        for (let i = stack.length - 1; i >= 0; i -= 1) {
          const candidate = stack[i];
          if (candidate && buildHashForSnapshot(candidate) === currentHash) {
            matchedIdx = i;
            break;
          }
        }
      }

      if (matchedIdx >= 0) {
        const matched = stack[matchedIdx];
        navIndexRef.current = matchedIdx;
        window.history.replaceState(matched, '', buildHashForSnapshot(matched));
        const viewChanged = matched.view !== snapshotRef.current.view;
        applySnapshotToReactState(matched, { scrollTop: viewChanged });
        return;
      }

      const parsed = parseHashToSnapshot(currentHash);
      const nextIdx = Math.max(0, navIndexRef.current - 1);
      const recovered: NavSnapshot = {
        ...initialNavSnapshot,
        ...parsed,
        __nceCart: true,
        seq: parsed.view === 'home' && !parsed.overlay ? 0 : nextIdx,
      };
      navIndexRef.current = recovered.seq;
      navStackRef.current[recovered.seq] = recovered;
      window.history.replaceState(recovered, '', buildHashForSnapshot(recovered));
      const viewChanged = recovered.view !== snapshotRef.current.view;
      applySnapshotToReactState(recovered, { scrollTop: viewChanged });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [applySnapshotToReactState, initialNavSnapshot]);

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
          window.history.replaceState(cur, '', buildHashForSnapshot(cur));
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

        if (mode === 'replace') {
          navStackRef.current[nextIdx] = nextSnap;
          navIndexRef.current = nextIdx;
          window.history.replaceState(nextSnap, '', buildHashForSnapshot(nextSnap));
        } else {
          navStackRef.current = [...navStackRef.current.slice(0, navIndexRef.current + 1), nextSnap];
          navIndexRef.current = nextIdx;
          window.history.pushState(nextSnap, '', buildHashForSnapshot(nextSnap));
        }

        applySnapshotToReactState(nextSnap, { scrollTop: opts?.scrollTop });
      };

      if (pendingBackPromiseRef.current) {
        void pendingBackPromiseRef.current.then(execute);
      } else {
        execute();
      }
    },
    [applySnapshotToReactState]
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

          // Deterministic fallback when browser/iframe/WebView doesn't emit popstate
          navIndexRef.current = fallbackIdx;
          navStackRef.current[fallbackIdx] = fallbackSnap;
          window.history.replaceState(fallbackSnap, '', buildHashForSnapshot(fallbackSnap));
          const viewChanged = fallbackSnap.view !== snapshotRef.current.view;
          applySnapshotToReactState(fallbackSnap, { scrollTop: scrollTop && viewChanged });
          finish();
        }, 200);
      });

      window.history.back();
    },
    [applySnapshotToReactState, commitSnapshot, initialNavSnapshot]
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
      opts?: { variantLabel?: string; price?: number; mrp?: number; quantity?: number }
    ) => {
      const variantSuffix = opts?.variantLabel ? `_${sanitizeId(opts.variantLabel)}` : '';
      const itemId = sanitizeId(`${product.id}${variantSuffix}`);
      const existing = cart.find((c) => c.id === itemId && !c.savedForLater);
      const qtyToAdd = opts?.quantity || 1;
      const nextQty = Math.min(10, (existing?.quantity || 0) + qtyToAdd);
      const itemPrice = opts?.price ?? product.price;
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
      notify(`Added "${product.title}" to your cart`);
    },
    [cart, user, notify]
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

  const signInWithGoogle = useCallback(async () => {
    try {
      autoPromptedProfileForUidRef.current = null;
      await signInWithPopup(auth, googleProvider);
      if (snapshotRef.current.overlay === 'auth') {
        closeOverlay();
      }
      notify('Signed in with Google');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      if (!msg.includes('popup-closed-by-user')) {
        notify(`Sign-in error: ${msg}`, 'error');
      }
    }
  }, [closeOverlay, notify]);

  const logout = useCallback(async () => {
    await signOut(auth);
    notify('Signed out successfully', 'info');
    if (activeView === 'admin' || activeView === 'orders' || activeView === 'account') {
      navigateTo('home', { replace: true });
    }
  }, [activeView, navigateTo, notify]);

  const seedDatabaseCatalog = useCallback(async () => {
    const count = await seedCatalogToFirestore();
    notify(`Seeded ${count} products into Firestore`);
  }, [notify]);

  const value: StoreContextValue = {
    user,
    authReady,
    userProfile,
    isAdmin,
    products,
    productsLoading,
    catalogSeededInDb,
    cartItems,
    savedForLaterItems,
    wishlistItems: wishlist,
    addresses,
    orders,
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
    filters,
    setFilters,
    resetFilters,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
    addToCart,
    updateCartQty,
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
