import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Home,
  Info,
  LayoutGrid,
  Package,
  ShoppingBag,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion, useAnimate } from 'motion/react';
import { AccountView } from './components/AccountView';
import { AdminView } from './components/AdminView';
import { AuthModal } from './components/AuthModal';
import { CartView } from './components/CartView';
import { CatalogView } from './components/CatalogView';
import { CheckoutView } from './components/CheckoutView';
import { CompleteProfileModal } from './components/CompleteProfileModal';
import { DealAlertPopup } from './components/DealAlertPopup';
import { DoorstepOpeningAnimation } from './components/DoorstepOpeningAnimation';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FlyToCartOverlay } from './components/FlyToCartOverlay';
import { HomeView } from './components/HomeView';
import { LegalModal } from './components/LegalModal';
import { LoginWelcomeOverlay } from './components/LoginWelcomeOverlay';
import { Navbar } from './components/Navbar';
import { OrdersView } from './components/OrdersView';
import { ProductDetailView } from './components/ProductDetailView';
import { RiderPortalView } from './components/RiderPortalView';
import { ShopPortalView } from './components/ShopPortalView';
import { WishlistView } from './components/WishlistView';
import { StoreProvider, useStore } from './context/StoreContext';
import { NCE_CART_LANDED_EVENT } from './utils/flyToCart';
import { formatINR } from './utils/format';

const MarketplaceShell: React.FC = () => {
  const { activeView, cartItems, navigateTo, toasts, appliedCoupon, setAppliedCoupon } = useStore();
  const [floatingBarScope, animateFloatingBar] = useAnimate();
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onMapsQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onMapsQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onMapsQuota);
  }, []);

  useEffect(() => {
    const onLanded = () => {
      if (floatingBarScope.current) {
        void animateFloatingBar(
          floatingBarScope.current,
          { scale: [1, 1.035, 1] },
          { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
        );
      }
    };
    window.addEventListener(NCE_CART_LANDED_EVENT, onLanded);
    return () => window.removeEventListener(NCE_CART_LANDED_EVENT, onLanded);
  }, [animateFloatingBar, floatingBarScope]);

  const cartStats = useMemo(() => {
    const qty = cartItems.reduce((sum, item) => sum + item.quantity, 0);
    const total = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    return { qty, total };
  }, [cartItems]);

  const showFloatingCartBar =
    cartStats.qty > 0 &&
    (activeView === 'home' || activeView === 'catalog' || activeView === 'wishlist');

  const showAndroidBottomNav =
    activeView !== 'cart' && activeView !== 'product' && activeView !== 'checkout';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F8] text-zinc-900 overflow-x-clip">
      {mapsQuotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-50 bg-amber-50 border-b border-amber-300 px-4 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2 no-print"
        >
          <p className="font-medium">
            Google Maps Demo Key quota limit reached — live tracking switched to express route map.{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold underline hover:text-amber-800"
            >
              Upgrade / Quota guide
            </a>
          </p>
          <button
            type="button"
            onClick={() => setMapsQuotaExceeded(false)}
            className="px-2.5 py-1 rounded bg-amber-200/80 hover:bg-amber-300 font-bold text-amber-950 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      <Navbar />
      <DealAlertPopup />
      <FlyToCartOverlay />

      <div className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeView}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeView === 'home' && <HomeView />}
            {activeView === 'catalog' && <CatalogView />}
            {activeView === 'product' && <ProductDetailView />}
            {activeView === 'cart' && (
              <CartView appliedCoupon={appliedCoupon} setAppliedCoupon={setAppliedCoupon} />
            )}
            {activeView === 'wishlist' && <WishlistView />}
            {activeView === 'checkout' && (
              <CheckoutView appliedCoupon={appliedCoupon} setAppliedCoupon={setAppliedCoupon} />
            )}
            {activeView === 'orders' && <OrdersView />}
            {activeView === 'account' && <AccountView />}
            {activeView === 'admin' && <AdminView />}
            {activeView === 'shop' && <ShopPortalView />}
            {activeView === 'rider' && <RiderPortalView />}
          </motion.div>
        </AnimatePresence>
      </div>

      <AuthModal />
      <DoorstepOpeningAnimation />
      <LoginWelcomeOverlay />
      <CompleteProfileModal />
      <LegalModal />

      {/* Desktop/Tablet Floating Bottom Cart Strip */}
      <AnimatePresence>
        {showFloatingCartBar && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="hidden md:block fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-xl no-print"
          >
            <motion.button
              ref={floatingBarScope}
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => navigateTo('cart')}
              className="w-full h-13 px-4 sm:px-5 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl shadow-lg flex items-center justify-between gap-4 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0 tabular-nums">
                <span className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4" />
                </span>
                <div className="text-left leading-tight truncate">
                  <p className="text-xs font-bold">
                    {cartStats.qty} {cartStats.qty === 1 ? 'item' : 'items'} added · {formatINR(cartStats.total)}
                  </p>
                  <p className="text-[11px] text-emerald-100 truncate">
                    Free express delivery on orders ₹499+
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0">
                View Cart
                <ArrowRight className="w-4 h-4" />
              </span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Android App Bottom Navigation Bar (Mobile Only) */}
      {showAndroidBottomNav && (
        <nav
          aria-label="Mobile bottom navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-zinc-200 grid grid-cols-4 items-center shadow-[0_-4px_16px_rgba(0,0,0,0.05)] no-print"
        >
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
              activeView === 'home' ? 'text-[#FC8019]' : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('catalog', { category: 'All', query: '', dealsOnly: false })}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
              activeView === 'catalog' ? 'text-[#FC8019]' : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
            <span>Menu</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('orders')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
              activeView === 'orders' ? 'text-[#FC8019]' : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Package className="w-5 h-5" />
            <span>Orders</span>
          </button>

          <button
            id="nce-bottom-cart-btn"
            type="button"
            onClick={() => navigateTo('cart')}
            className="relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-[#15803D] cursor-pointer"
          >
            <span className="relative inline-flex">
              <ShoppingBag className="w-5 h-5" />
              {cartStats.qty > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FC8019] text-white font-mono text-[9px] font-extrabold flex items-center justify-center tabular-nums leading-none shadow-xs">
                  {cartStats.qty}
                </span>
              )}
            </span>
            <span>{cartStats.qty > 0 ? formatINR(cartStats.total) : 'Cart'}</span>
          </button>
        </nav>
      )}

      {/* Live Toast Notifications */}
      <div
        aria-live="polite"
        className={`fixed right-3 sm:right-4 z-50 flex flex-col gap-2 max-w-[calc(100vw-1.5rem)] sm:max-w-sm pointer-events-none no-print ${
          showFloatingCartBar ? 'bottom-16 md:bottom-20' : 'bottom-16 sm:bottom-5'
        }`}
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 24, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.95 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={`px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2.5 pointer-events-auto ${
                t.tone === 'error'
                  ? 'bg-rose-950 text-white border-rose-800'
                  : t.tone === 'info'
                    ? 'bg-zinc-900 text-white border-zinc-700'
                    : 'bg-[#15803D] text-white border-emerald-700'
              }`}
            >
              {t.tone === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              ) : t.tone === 'info' ? (
                <Info className="w-4 h-4 text-[#FC8019] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              )}
              <span>{t.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <StoreProvider>
          <MarketplaceShell />
        </StoreProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
