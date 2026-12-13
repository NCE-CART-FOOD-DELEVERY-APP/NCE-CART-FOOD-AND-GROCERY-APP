import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../utils/format';
import { ProductImage } from './ProductImage';
import { ServiceWaitlistCard } from './ServiceWaitlistCard';

export interface CartPricingSummary {
  totalMrp: number;
  subtotal: number;
  productDiscount: number;
  couponDiscount: number;
  deliveryCharge: number;
  finalAmount: number;
  totalSavings: number;
}

export function calculateCartPricing(
  items: { price: number; mrp: number; quantity: number }[],
  couponCode: string
): CartPricingSummary {
  const totalMrp = items.reduce((s, i) => s + i.mrp * i.quantity, 0);
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const productDiscount = Math.max(0, totalMrp - subtotal);

  const code = couponCode.trim().toUpperCase();
  let couponDiscount = 0;
  let freeShipOverride = false;

  if (code === 'NCE10' && subtotal > 0) {
    couponDiscount = Math.min(2500, Math.round(subtotal * 0.1));
  } else if (code === 'FRESH50' && subtotal >= 399) {
    couponDiscount = 50;
  } else if (code === 'WELCOME500' && subtotal >= 2999) {
    couponDiscount = 500;
  } else if (code === 'FREESHIP') {
    freeShipOverride = true;
  }

  const afterCoupon = Math.max(0, subtotal - couponDiscount);
  const deliveryCharge = subtotal === 0 ? 0 : afterCoupon >= 499 || freeShipOverride ? 0 : 49;
  const finalAmount = afterCoupon + deliveryCharge;
  const totalSavings = productDiscount + couponDiscount + (subtotal > 0 && deliveryCharge === 0 ? 49 : 0);

  return {
    totalMrp,
    subtotal,
    productDiscount,
    couponDiscount,
    deliveryCharge,
    finalAmount,
    totalSavings,
  };
}

export const CartView: React.FC<{
  appliedCoupon: string;
  setAppliedCoupon: (code: string) => void;
}> = ({ appliedCoupon, setAppliedCoupon }) => {
  const {
    products,
    cartItems,
    savedForLaterItems,
    updateCartQty,
    updateCartItemVariant,
    moveCartSavedStatus,
    deleteFromCart,
    navigateTo,
    goBack,
    notify,
    deliveryLocation,
    storefrontsLoaded,
    isCurrentLocationServiceable,
    closedStorefrontsAtLocation,
    isProductAvailableAtLocation,
  } = useStore();

  const [couponInput, setCouponInput] = useState(appliedCoupon);
  const pricing = useMemo(
    () => calculateCartPricing(cartItems, appliedCoupon),
    [cartItems, appliedCoupon]
  );
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const unavailableCartItems = useMemo(() => {
    if (!storefrontsLoaded) return [];
    return cartItems.filter((item) => {
      const prod = productMap.get(item.productId);
      return prod ? !isProductAvailableAtLocation(prod, deliveryLocation.pincode) : !isCurrentLocationServiceable;
    });
  }, [cartItems, productMap, storefrontsLoaded, isProductAvailableAtLocation, deliveryLocation.pincode, isCurrentLocationServiceable]);
  const cartCheckoutBlocked =
    storefrontsLoaded && (!isCurrentLocationServiceable || unavailableCartItems.length > 0);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    if (code === 'NCE10') {
      setAppliedCoupon(code);
      notify('Applied NCE10 for 10% instant discount (up to ₹2,500)');
    } else if (code === 'FRESH50') {
      if (pricing.subtotal < 399) {
        notify('FRESH50 requires a minimum basket value of ₹399', 'error');
        return;
      }
      setAppliedCoupon(code);
      notify('Applied FRESH50 for ₹50 off your grocery & meal order');
    } else if (code === 'FREESHIP') {
      setAppliedCoupon(code);
      notify('Applied FREESHIP for free express delivery');
    } else if (code === 'WELCOME500') {
      if (pricing.subtotal < 2999) {
        notify('WELCOME500 requires a minimum cart value of ₹2,999', 'error');
        return;
      }
      setAppliedCoupon(code);
      notify('Applied WELCOME500 for ₹500 off');
    } else {
      notify('Invalid coupon code. Try NCE10, FRESH50, or FREESHIP', 'error');
    }
  };

  return (
    <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-8 py-5 sm:py-8 pb-24 lg:pb-12 space-y-6 sm:space-y-10">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="mt-1 p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-900">
              Your Order Basket ({cartItems.reduce((s, i) => s + i.quantity, 0)})
            </h1>
            <p className="text-sm text-zinc-500 mt-0.5">
              Express 15–30 min delivery · Free partner delivery on orders ₹499 and above
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigateTo('catalog', { category: 'All', query: '' })}
          className="text-sm font-bold text-[#FC8019] hover:underline cursor-pointer"
        >
          Add More Items
        </button>
      </div>

      {cartCheckoutBlocked && (
        <ServiceWaitlistCard
          pincode={deliveryLocation.pincode}
          city={deliveryLocation.city}
          closedShopNames={closedStorefrontsAtLocation.map((s) => s.shopName)}
          compact
        />
      )}

      {cartItems.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-12 text-center">
          <ShoppingBag className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-zinc-900">Your basket is empty</h2>
          <p className="text-sm text-zinc-500 mt-1 mb-6">
            Explore chef-prepared biryanis, breakfast tiffins, farm-fresh produce, A2 dairy, and sourdough loaves.
          </p>
          <button
            type="button"
            onClick={() => navigateTo('catalog', { category: 'All', query: '' })}
            className="px-6 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl cursor-pointer"
          >
            Browse Menu &amp; Store
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Cart Line Items */}
          <div className="lg:col-span-8 space-y-4">
            <AnimatePresence mode="popLayout">
              {cartItems.map((item) => {
                const prod = productMap.get(item.productId);
                const multiVariants =
                  prod?.variants && prod.variants.length > 1 ? prod.variants : null;
                return (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -24, scale: 0.96 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="bg-white border border-zinc-200/90 rounded-2xl p-3.5 sm:p-5 flex flex-row gap-3 sm:gap-5"
                >
                <button
                  type="button"
                  onClick={() => navigateTo('product', { productId: item.productId })}
                  className="w-20 h-20 sm:w-28 sm:h-24 rounded-xl bg-zinc-100 overflow-hidden shrink-0 cursor-pointer"
                >
                  <ProductImage
                    src={item.image}
                    alt={item.title}
                    title={item.title}
                    className="w-full h-full object-cover"
                  />
                </button>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                        {item.brand}
                        {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                      </p>
                      <button
                        type="button"
                        onClick={() => navigateTo('product', { productId: item.productId })}
                        className="text-base font-bold text-zinc-900 hover:text-[#FC8019] text-left line-clamp-2 cursor-pointer"
                      >
                        {item.title}
                      </button>
                      {multiVariants && prod && (
                        <div
                          className="mt-2 flex items-center gap-1.5 flex-wrap"
                          role="group"
                          aria-label={`Choose portion for ${item.title}`}
                        >
                          {multiVariants.map((v) => {
                            const vLabel = [v.colorName, v.optionLabel].filter(Boolean).join(' · ');
                            const vPrice = Math.max(1, prod.price + (v.priceDelta || 0));
                            const isSelected =
                              item.variantLabel === vLabel ||
                              (!item.variantLabel && multiVariants[0].id === v.id);
                            return (
                              <button
                                key={v.id}
                                type="button"
                                disabled={v.stock <= 0}
                                onClick={() => void updateCartItemVariant(item.id, prod, v)}
                                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums disabled:opacity-40 ${
                                  isSelected
                                    ? 'border-[#FC8019] bg-orange-50 text-[#FC8019] ring-1 ring-[#FC8019]'
                                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300'
                                }`}
                              >
                                {v.optionLabel} · {formatINR(vPrice)}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <p className="text-base font-extrabold text-zinc-900">
                        {formatINR(item.price * item.quantity)}
                      </p>
                      {item.mrp > item.price && (
                        <p className="text-xs text-zinc-400 line-through">
                          {formatINR(item.mrp * item.quantity)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
                    <div className="inline-flex items-center bg-[#15803D] text-white rounded-xl h-9 shadow-2xs">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.85 }}
                        aria-label="Decrease quantity"
                        disabled={item.quantity <= 1}
                        onClick={() => updateCartQty(item.id, item.quantity - 1)}
                        className="w-8 h-9 flex items-center justify-center hover:bg-black/15 rounded-l-xl disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </motion.button>
                      <motion.span
                        key={item.quantity}
                        initial={{ scale: 0.7, opacity: 0.5 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                        className="w-8 text-center text-xs font-mono font-bold tabular-nums"
                      >
                        {item.quantity}
                      </motion.span>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.85 }}
                        aria-label="Increase quantity"
                        disabled={item.quantity >= 10}
                        onClick={() => updateCartQty(item.id, item.quantity + 1)}
                        className="w-8 h-9 flex items-center justify-center hover:bg-black/15 rounded-r-xl disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </motion.button>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => moveCartSavedStatus(item.id, true)}
                        className="inline-flex items-center gap-1 text-zinc-600 hover:text-[#FC8019] cursor-pointer"
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        Save for Later
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFromCart(item.id)}
                        className="inline-flex items-center gap-1 text-[#E23744] hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
                </motion.div>
                );
              })}
            </AnimatePresence>
          </div>

          {/* Right: Swiggy/Zomato Coupons & Bill Details */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
            {/* Promo Code Box */}
            <div className="bg-white border border-zinc-200/90 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                <Tag className="w-4 h-4 text-[#FC8019]" />
                <span>Apply Coupon</span>
              </div>
              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="NCE10, FRESH50, FREESHIP"
                  className="flex-1 min-w-0 h-10 px-3 border border-zinc-300 rounded-xl font-mono text-xs uppercase focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                />
                <button
                  type="submit"
                  className="h-10 px-4 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-xl cursor-pointer shrink-0"
                >
                  Apply
                </button>
              </form>
              {appliedCoupon && (
                <div className="flex items-center justify-between text-xs bg-emerald-50 text-[#15803D] px-3 py-2 rounded-xl">
                  <span>
                    Code <strong>{appliedCoupon}</strong> applied
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCoupon('');
                      setCouponInput('');
                    }}
                    className="font-bold underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                {['NCE10', 'FRESH50', 'FREESHIP'].map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setCouponInput(code)}
                    className="text-[11px] font-mono font-semibold text-[#FC8019] bg-orange-50 hover:bg-orange-100 px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            {/* Bill Details */}
            <div className="bg-white border border-zinc-200/90 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-zinc-900 border-b border-zinc-100 pb-3">
                Bill Details
              </h2>
              <dl className="space-y-3 text-sm tabular-nums">
                <div className="flex justify-between text-zinc-600">
                  <dt>Item Total (MRP)</dt>
                  <dd>{formatINR(pricing.totalMrp)}</dd>
                </div>
                <div className="flex justify-between text-[#15803D]">
                  <dt>Menu / Store Discount</dt>
                  <dd>- {formatINR(pricing.productDiscount)}</dd>
                </div>
                {pricing.couponDiscount > 0 && (
                  <div className="flex justify-between text-[#15803D]">
                    <dt>Coupon ({appliedCoupon})</dt>
                    <dd>- {formatINR(pricing.couponDiscount)}</dd>
                  </div>
                )}
                <div className="flex justify-between text-zinc-600">
                  <dt>Delivery Partner Fee</dt>
                  <dd className={pricing.deliveryCharge === 0 ? 'text-[#15803D] font-bold' : ''}>
                    {pricing.deliveryCharge === 0 ? 'FREE' : formatINR(pricing.deliveryCharge)}
                  </dd>
                </div>
                <div className="border-t border-zinc-200 pt-3 flex justify-between text-base font-extrabold text-zinc-900">
                  <dt>To Pay</dt>
                  <dd>{formatINR(pricing.finalAmount)}</dd>
                </div>
              </dl>

              {pricing.totalSavings > 0 && (
                <div className="bg-emerald-50 border border-emerald-200 text-[#15803D] text-xs font-bold px-3.5 py-2.5 rounded-xl text-center tabular-nums">
                  You save {formatINR(pricing.totalSavings)} on this order
                </div>
              )}

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={cartCheckoutBlocked}
                onClick={() => navigateTo('checkout')}
                className="w-full h-12 bg-[#15803D] hover:bg-[#166534] disabled:bg-zinc-200 disabled:text-zinc-500 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {cartCheckoutBlocked
                  ? `No Service at ${deliveryLocation.pincode}`
                  : 'Proceed to Checkout'}
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </aside>
        </div>
      )}

      {/* Saved for Later Section */}
      {savedForLaterItems.length > 0 && (
        <section className="space-y-4 border-t border-zinc-200 pt-8">
          <h2 className="font-display text-xl font-bold text-zinc-900">
            Saved for Later ({savedForLaterItems.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedForLaterItems.map((item) => (
              <div key={item.id} className="bg-white border border-zinc-200 rounded-xl p-4 flex gap-4">
                <div className="w-20 h-20 rounded-lg bg-zinc-100 overflow-hidden shrink-0">
                  <ProductImage
                    src={item.image}
                    alt={item.title}
                    title={item.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <p className="text-sm font-bold text-zinc-900 line-clamp-1">{item.title}</p>
                    <p className="text-sm font-bold text-zinc-900 tabular-nums mt-0.5">
                      {formatINR(item.price)}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-semibold pt-2">
                    <button
                      type="button"
                      onClick={() => moveCartSavedStatus(item.id, false)}
                      className="text-[#FC8019] hover:underline cursor-pointer"
                    >
                      Move to Basket
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFromCart(item.id)}
                      className="text-[#E23744] hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sticky Mobile Checkout Bar */}
      {cartItems.length > 0 && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-zinc-200 px-4 py-2.5 flex items-center justify-between gap-3 shadow-lg">
          <div className="tabular-nums">
            <p className="text-xs text-zinc-500">To Pay</p>
            <p className="text-base font-extrabold text-zinc-900">{formatINR(pricing.finalAmount)}</p>
          </div>
          <button
            type="button"
            disabled={cartCheckoutBlocked}
            onClick={() => navigateTo('checkout')}
            className="px-5 py-2.5 bg-[#15803D] disabled:bg-zinc-200 disabled:text-zinc-500 text-white text-xs font-bold rounded-xl"
          >
            {cartCheckoutBlocked
              ? `No Service (${deliveryLocation.pincode})`
              : `Checkout (${cartItems.reduce((s, i) => s + i.quantity, 0)})`}
          </button>
        </div>
      )}
    </main>
  );
};
