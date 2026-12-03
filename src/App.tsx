import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Info, ShoppingBag } from 'lucide-react';
import { AccountView } from './components/AccountView';
import { AdminView } from './components/AdminView';
import { AuthModal } from './components/AuthModal';
import { CartView } from './components/CartView';
import { CatalogView } from './components/CatalogView';
import { CheckoutView } from './components/CheckoutView';
import { CompleteProfileModal } from './components/CompleteProfileModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { Navbar } from './components/Navbar';
import { OrdersView } from './components/OrdersView';
import { ProductDetailView } from './components/ProductDetailView';
import { WishlistView } from './components/WishlistView';
import { StoreProvider, useStore } from './context/StoreContext';
import { formatINR } from './utils/format';

const MarketplaceShell: React.FC = () => {
  const { activeView, cartItems, navigateTo, toasts } = useStore();
  const [appliedCoupon, setAppliedCoupon] = useState('');

  const cartStats = useMemo(() => {
    const qty = cartItems.reduce((sum, item) => sum + item.quantity, 0);
    const total = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    return { qty, total };
  }, [cartItems]);

  const showFloatingCartBar =
    cartStats.qty > 0 &&
    (activeView === 'home' || activeView === 'catalog' || activeView === 'wishlist');

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F8] text-zinc-900">
      <Navbar />

      <div className="flex-1">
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
      </div>

      <AuthModal />
      <CompleteProfileModal />

      {/* Swiggy/Zomato Floating Bottom Cart Strip */}
      {showFloatingCartBar && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-xl no-print">
          <button
            type="button"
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
          </button>
        </div>
      )}

      {/* Live Toast Notifications */}
      <div
        aria-live="polite"
        className={`fixed right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none no-print ${
          showFloatingCartBar ? 'bottom-20' : 'bottom-16 sm:bottom-5'
        }`}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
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
          </div>
        ))}
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <MarketplaceShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
