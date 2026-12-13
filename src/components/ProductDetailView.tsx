import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Heart,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DEFAULT_PRODUCT_REVIEWS } from '../data/seedProducts';
import { useStore } from '../context/StoreContext';
import { addProductReview, subscribeReviews } from '../services/marketplaceService';
import type { Review } from '../types';
import { triggerFlyToCart } from '../utils/flyToCart';
import {
  formatDateTime,
  formatExpressEta,
  formatINR,
  getDiscountPercent,
  lookupPincode,
} from '../utils/format';
import { DietaryMark } from './ProductCard';
import { ProductImage } from './ProductImage';
import { ServiceWaitlistCard } from './ServiceWaitlistCard';

export const ProductDetailView: React.FC = () => {
  const {
    user,
    products,
    catalogSeededInDb,
    selectedProductId,
    navigateTo,
    goBack,
    canGoBack,
    addToCart,
    toggleWishlist,
    isInWishlist,
    deliveryLocation,
    setDeliveryPincode,
    storefrontsLoaded,
    checkPincodeServiceability,
    isProductAvailableAtLocation,
    setShowAuthModal,
    notify,
  } = useStore();

  const product = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0],
    [products, selectedProductId]
  );

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number } | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState(deliveryLocation.pincode);
  const [pinStatus, setPinStatus] = useState(deliveryLocation);
  const [pinError, setPinError] = useState('');

  const [dbReviews, setDbReviews] = useState<Review[]>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const heroImageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveImageIdx(0);
    setSelectedVariantId(product?.variants?.[0]?.id || null);
  }, [product?.id]);

  useEffect(() => {
    setPinInput(deliveryLocation.pincode);
    setPinStatus(deliveryLocation);
  }, [deliveryLocation]);

  useEffect(() => {
    if (!product?.id || !catalogSeededInDb) {
      setDbReviews([]);
      return;
    }
    const unsub = subscribeReviews(product.id, setDbReviews);
    return () => unsub();
  }, [product?.id, catalogSeededInDb]);

  if (!product) {
    return (
      <main className="max-w-[1440px] mx-auto px-4 lg:px-8 py-12 text-center">
        <p className="text-zinc-600">Item not found.</p>
      </main>
    );
  }

  const activeVariant =
    product.variants?.find((v) => v.id === selectedVariantId) || product.variants?.[0];

  const effectivePrice = Math.max(1, product.price + (activeVariant?.priceDelta || 0));
  const effectiveMrp = Math.max(effectivePrice, product.mrp + (activeVariant?.priceDelta || 0));
  const effectiveStock = activeVariant ? activeVariant.stock : product.stock;
  const discount = getDiscountPercent(effectiveMrp, effectivePrice);
  const wishlisted = isInWishlist(product.id);
  const variantLabel = activeVariant
    ? [activeVariant.colorName, activeVariant.optionLabel].filter(Boolean).join(' · ')
    : undefined;
  const pinServiceInfo = checkPincodeServiceability(pinStatus.pincode);
  const productAvailableAtLocation = !storefrontsLoaded || isProductAvailableAtLocation(product, deliveryLocation.pincode);

  const displayedReviews: Review[] = useMemo(() => {
    const seeded = (DEFAULT_PRODUCT_REVIEWS[product.id] || []).map((r) => ({
      ...r,
      createdAt: '2026-10-18T10:00:00.000Z',
    }));
    const merged = [...dbReviews];
    for (const s of seeded) {
      if (!merged.some((m) => m.id === s.id)) {
        merged.push(s);
      }
    }
    return merged;
  }, [dbReviews, product.id]);

  const ratingBreakdown = useMemo(() => {
    const baseCounts = { 5: 68, 4: 21, 3: 7, 2: 2, 1: 2 };
    if (displayedReviews.length > 0 && product.reviewCount < 20) {
      const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
      for (const r of displayedReviews) {
        const star = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
        counts[star] += 1;
      }
      const total = displayedReviews.length;
      return [5, 4, 3, 2, 1].map((star) => ({
        star,
        pct: Math.round((counts[star as 1 | 2 | 3 | 4 | 5] / total) * 100),
      }));
    }
    return [5, 4, 3, 2, 1].map((star) => ({
      star,
      pct: baseCounts[star as 1 | 2 | 3 | 4 | 5],
    }));
  }, [displayedReviews, product.reviewCount]);

  const handleCheckPin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = lookupPincode(pinInput);
    if (!res) {
      setPinError('Enter a valid 6-digit Indian pincode');
      return;
    }
    setPinError('');
    setPinStatus(res);
    setDeliveryPincode(res.pincode);
  };

  const handleAddToCart = async () => {
    if (effectiveStock <= 0) return;
    if (storefrontsLoaded && !productAvailableAtLocation) {
      notify('No service available here. We will inform you when we will be available.', 'error');
      return;
    }
    triggerFlyToCart({
      sourceEl: heroImageRef.current,
      imageSrc: product.images[activeImageIdx] || product.images[0],
      title: product.title,
      category: product.category,
    });
    await addToCart(product, {
      variantLabel,
      price: effectivePrice,
      mrp: effectiveMrp,
      quantity: 1,
    });
  };

  const handleBuyNow = async () => {
    if (effectiveStock <= 0) return;
    if (storefrontsLoaded && !productAvailableAtLocation) {
      notify('No service available here. We will inform you when we will be available.', 'error');
      return;
    }
    await addToCart(product, {
      variantLabel,
      price: effectivePrice,
      mrp: effectiveMrp,
      quantity: 1,
    });
    navigateTo('checkout');
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    if (!catalogSeededInDb) {
      notify('Reviews sync once catalog is initialized in database by an admin', 'info');
      return;
    }
    if (reviewTitle.trim().length < 2 || reviewComment.trim().length < 5) {
      notify('Please enter a review headline and at least 5 characters of feedback', 'error');
      return;
    }
    setSubmittingReview(true);
    try {
      await addProductReview(product.id, {
        userId: user.uid,
        userName: user.displayName || 'Verified Shopper',
        rating: reviewRating,
        title: reviewTitle.trim(),
        comment: reviewComment.trim(),
        verifiedPurchase: true,
      });
      setReviewTitle('');
      setReviewComment('');
      setReviewRating(5);
      notify('Your review has been published');
    } catch {
      notify('Could not submit review right now', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-8 py-4 sm:py-6 pb-24 lg:pb-12">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-zinc-500 mb-5 flex-wrap">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-1 text-[#FC8019] font-semibold hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {canGoBack ? 'Back' : `Back to ${product.category}`}
        </button>
        <span aria-hidden="true">/</span>
        <button
          type="button"
          onClick={() => navigateTo('catalog', { category: product.category, query: '' })}
          className="hover:text-[#FC8019] hover:underline cursor-pointer"
        >
          {product.category}
        </button>
        <span aria-hidden="true">/</span>
        <span>{product.brand}</span>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-800 font-medium truncate max-w-xs">{product.title}</span>
      </nav>

      {/* Main Split: Sticky Gallery Left + Contiguous Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Image Gallery */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-3">
          <div
            ref={heroImageRef}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = ((e.clientX - rect.left) / rect.width) * 100;
              const y = ((e.clientY - rect.top) / rect.height) * 100;
              setZoomOrigin({ x, y });
            }}
            onMouseLeave={() => setZoomOrigin(null)}
            className="relative aspect-[4/3] w-full bg-zinc-100 border border-zinc-200 rounded-2xl overflow-hidden cursor-zoom-in"
          >
            <div
              style={
                zoomOrigin
                  ? {
                      transform: 'scale(1.45)',
                      transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                    }
                  : undefined
              }
              className="w-full h-full transition-transform duration-150"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${product.id}_${activeImageIdx}`}
                  initial={{ opacity: 0.35 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0.35 }}
                  transition={{ duration: 0.18 }}
                  className="w-full h-full"
                >
                  <ProductImage
                    src={product.images[activeImageIdx] || product.images[0]}
                    alt={product.title}
                    category={product.category}
                    title={product.title}
                    className="w-full h-full object-cover"
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.85 }}
              onClick={() => toggleWishlist(product)}
              aria-label={wishlisted ? 'Remove from saved items' : 'Save item'}
              className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/95 shadow-sm flex items-center justify-center text-zinc-700 hover:text-[#E23744] cursor-pointer"
            >
              <motion.span
                className="inline-flex"
                animate={wishlisted ? { scale: [1, 1.35, 0.92, 1] } : { scale: 1 }}
                transition={{ duration: 0.32 }}
              >
                <Heart className={`w-5 h-5 ${wishlisted ? 'fill-[#E23744] text-[#E23744]' : ''}`} />
              </motion.span>
            </motion.button>
          </div>

          {product.images.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-1 no-scrollbar">
              {product.images.map((img, idx) => (
                <button
                  key={`${img}_${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`w-20 h-16 shrink-0 rounded-xl overflow-hidden border-2 transition-all cursor-pointer bg-zinc-100 ${
                    activeImageIdx === idx
                      ? 'border-[#FC8019] ring-2 ring-[#FC8019]/20'
                      : 'border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <ProductImage
                    src={img}
                    alt={`${product.title} view ${idx + 1}`}
                    category={product.category}
                    title={product.title}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Contiguous Purchase Module + Highlights + Specs */}
        <div className="lg:col-span-7 space-y-6 sm:space-y-8">
          <div className="bg-white border border-zinc-200/90 rounded-2xl p-4 sm:p-8 space-y-5 sm:space-y-6">
            <div>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => navigateTo('catalog', { category: product.category, query: product.brand })}
                  className="text-xs font-bold uppercase tracking-wider text-[#FC8019] hover:underline cursor-pointer"
                >
                  {product.brand} · {product.category}
                </button>
                <DietaryMark dietary={product.dietary} />
              </div>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-zinc-900 leading-tight [text-wrap:balance]">
                {product.title}
              </h1>
              {product.unitLabel && (
                <p className="mt-1 text-sm font-medium text-zinc-500">
                  Pack / Portion: <span className="text-zinc-800 font-semibold">{product.unitLabel}</span>
                </p>
              )}

              {/* Rating Summary */}
              <div className="mt-3 flex items-center gap-3 text-sm tabular-nums flex-wrap">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#15803D] text-white text-xs font-bold rounded-md">
                  {product.rating.toFixed(1)}
                  <Star className="w-3 h-3 fill-white" />
                </span>
                <span className="text-zinc-600 font-medium">
                  {(product.reviewCount + dbReviews.length).toLocaleString('en-IN')} Verified Ratings
                </span>
                <span aria-hidden="true" className="text-zinc-300">·</span>
                <span className={effectiveStock > 0 ? 'text-[#15803D] font-semibold' : 'text-rose-600 font-semibold'}>
                  {effectiveStock > 5
                    ? 'Fresh Stock Ready'
                    : effectiveStock > 0
                      ? `Only ${effectiveStock} left`
                      : 'Currently Sold Out'}
                </span>
              </div>
            </div>

            {/* Pricing */}
            <div className="border-y border-zinc-100 py-4 space-y-1">
              <div className="flex items-baseline gap-3 flex-wrap tabular-nums">
                <span className="font-display text-3xl font-extrabold text-zinc-900">
                  {formatINR(effectivePrice)}
                </span>
                {discount > 0 && (
                  <>
                    <span className="text-base text-zinc-400 line-through">
                      {formatINR(effectiveMrp)}
                    </span>
                    <span className="text-sm font-bold text-[#15803D]">{discount}% off</span>
                  </>
                )}
              </div>
              <p className="text-xs text-zinc-500">
                Inclusive of GST · Use code <span className="font-mono font-semibold text-zinc-700">NCE10</span> at checkout for extra 10% off
              </p>
            </div>

            {/* Variant Selectors */}
            {product.variants && product.variants.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Choose Portion / Pack {variantLabel ? `— ${variantLabel}` : ''}
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {product.variants.map((v) => {
                    const selected = activeVariant?.id === v.id;
                    const variantPrice = Math.max(1, product.price + v.priceDelta);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#FC8019] bg-orange-50 text-[#FC8019]'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                        }`}
                      >
                        {v.colorHex && (
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-zinc-300 shrink-0"
                            style={{ backgroundColor: v.colorHex }}
                          />
                        )}
                        <span>
                          {v.colorName ? `${v.colorName} (${v.optionLabel})` : v.optionLabel}
                          {product.variants && product.variants.length > 1
                            ? ` · ${formatINR(variantPrice)}`
                            : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Primary CTA Buttons (Desktop) */}
            <div className="hidden sm:grid grid-cols-2 gap-3 pt-1">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                disabled={effectiveStock <= 0 || (storefrontsLoaded && !productAvailableAtLocation)}
                onClick={handleAddToCart}
                className="h-12 px-5 bg-[#15803D] hover:bg-[#166534] disabled:bg-zinc-200 disabled:text-zinc-400 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                {storefrontsLoaded && !productAvailableAtLocation ? 'No Service Here' : 'Add to Cart'}
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                disabled={effectiveStock <= 0 || (storefrontsLoaded && !productAvailableAtLocation)}
                onClick={handleBuyNow}
                className="h-12 px-5 bg-[#FC8019] hover:bg-[#E86F0C] disabled:bg-zinc-200 disabled:text-zinc-400 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                {storefrontsLoaded && !productAvailableAtLocation ? 'Unavailable at Pincode' : 'Order Now'}
              </motion.button>
            </div>

            {/* Pincode Delivery Checker */}
            <div className="bg-[#F8F8F8] border border-zinc-200/80 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-zinc-800 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#E23744]" />
                  Delivery &amp; Serviceability
                </span>
                <form onSubmit={handleCheckPin} className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="Pincode"
                    className="w-28 h-8 px-2.5 bg-white border border-zinc-300 rounded-lg font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  />
                  <button
                    type="submit"
                    className="h-8 px-3 bg-white border border-zinc-300 hover:border-[#FC8019] text-xs font-bold text-[#FC8019] rounded-lg cursor-pointer"
                  >
                    Check
                  </button>
                </form>
              </div>
              {pinError && <p className="text-xs text-rose-600">{pinError}</p>}
              {storefrontsLoaded && (!pinServiceInfo.isServiceable || !productAvailableAtLocation) ? (
                <ServiceWaitlistCard
                  pincode={pinStatus.pincode}
                  city={pinStatus.city}
                  closedShopNames={pinServiceInfo.closedStorefronts.map((s) => s.shopName)}
                  compact
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-700">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-[#15803D] shrink-0" />
                    <span>
                      Express delivery{' '}
                      <strong>{formatExpressEta(product.deliveryMinutes || pinStatus.estimatedMinutes)}</strong> to{' '}
                      {pinStatus.city} ({pinStatus.pincode})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#FC8019] shrink-0" />
                    <span>
                      {pinStatus.codAvailable
                        ? 'Cash / UPI on Delivery Available'
                        : 'Prepaid UPI / Card Only for this zone'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Description & Highlights */}
            <div className="space-y-4 pt-2">
              <div>
                <h2 className="text-sm font-bold text-zinc-900 mb-1.5">About this item</h2>
                <p className="text-sm text-zinc-600 leading-relaxed">{product.description}</p>
              </div>

              {product.highlights && product.highlights.length > 0 && (
                <div>
                  <h2 className="text-sm font-bold text-zinc-900 mb-2">Freshness Highlights</h2>
                  <ul className="space-y-1.5">
                    {product.highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-zinc-700">
                        <Check className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Full Specifications Table */}
          {product.specs && product.specs.length > 0 && (
            <section className="bg-white border border-zinc-200/90 rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-zinc-100">
                <h2 className="font-display text-lg font-bold text-zinc-900">Nutrition &amp; Pack Details</h2>
              </div>
              <dl className="divide-y divide-zinc-100">
                {product.specs.map((spec, idx) => (
                  <div key={idx} className="px-6 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
                    <dt className="text-zinc-500 font-medium">{spec.label}</dt>
                    <dd className="sm:col-span-2 text-zinc-900 font-semibold tabular-nums">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* Customer Reviews & Ratings Breakdown */}
          <section className="bg-white border border-zinc-200/90 rounded-2xl p-6 sm:p-8 space-y-8">
            <div className="flex flex-col md:flex-row gap-8 items-start md:items-center justify-between border-b border-zinc-100 pb-6">
              <div>
                <h2 className="font-display text-xl font-bold text-zinc-900">Ratings &amp; Diner Reviews</h2>
                <div className="mt-3 flex items-baseline gap-3">
                  <span className="font-display text-4xl font-extrabold text-zinc-900 tabular-nums">
                    {product.rating.toFixed(1)}
                  </span>
                  <div className="text-xs text-zinc-500">
                    <div className="flex items-center gap-0.5 text-[#15803D] mb-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-4 h-4 ${n <= Math.round(product.rating) ? 'fill-[#15803D]' : 'text-zinc-200'}`}
                        />
                      ))}
                    </div>
                    <span>{(product.reviewCount + dbReviews.length).toLocaleString('en-IN')} verified ratings</span>
                  </div>
                </div>
              </div>

              {/* 5★ to 1★ Progress Bars */}
              <div className="w-full md:w-80 space-y-2">
                {ratingBreakdown.map((row) => (
                  <div key={row.star} className="flex items-center gap-3 text-xs tabular-nums">
                    <span className="w-8 font-medium text-zinc-700">{row.star} ★</span>
                    <div className="flex-1 h-2 bg-zinc-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#15803D] rounded-full"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                    <span className="w-9 text-right text-zinc-500">{row.pct}%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Write a Review Form */}
            <form onSubmit={handleSubmitReview} className="bg-[#F8F8F8] border border-zinc-200/80 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-sm font-bold text-zinc-900">Rate this Dish or Product</h3>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      aria-label={`Rate ${star} stars`}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= reviewRating ? 'fill-[#FC8019] text-[#FC8019]' : 'text-zinc-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Headline (e.g., Super fresh & piping hot arrival)"
                className="w-full h-10 px-3.5 bg-white border border-zinc-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
              />
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share how fresh, tasty, or well-packed this order was..."
                className="w-full p-3.5 bg-white border border-zinc-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
              />
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="text-xs text-zinc-500">
                  {user
                    ? `Posting as ${user.displayName || user.email}`
                    : 'Sign in with Google to submit a verified review'}
                </span>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="px-4 py-2 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                >
                  {user ? (submittingReview ? 'Submitting...' : 'Submit Review') : 'Sign in with Google to Review'}
                </button>
              </div>
            </form>

            {/* Review List */}
            <div className="space-y-5">
              {displayedReviews.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  No written reviews yet. Be the first diner to review this item.
                </p>
              ) : (
                displayedReviews.map((rev) => (
                  <article key={rev.id} className="border-b border-zinc-100 last:border-0 pb-5 last:pb-0 space-y-1.5">
                    <div className="flex items-center gap-2.5 text-xs">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#15803D] text-white font-bold rounded-md">
                        {rev.rating} ★
                      </span>
                      <h4 className="text-sm font-semibold text-zinc-900">{rev.title}</h4>
                    </div>
                    <p className="text-sm text-zinc-700 leading-relaxed">{rev.comment}</p>
                    <div className="flex items-center gap-2 text-xs text-zinc-500 pt-1">
                      <span className="font-medium text-zinc-700">{rev.userName}</span>
                      {rev.verifiedPurchase && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#15803D]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verified Order
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(rev.createdAt)}</span>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Mobile Sticky Bottom Buy Bar (Compact <= 64px height) */}
      <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-zinc-200 px-4 py-2.5 flex items-center justify-between gap-3 shadow-lg">
        <div className="tabular-nums">
          <p className="text-base font-extrabold text-zinc-900">{formatINR(effectivePrice)}</p>
          {discount > 0 && <p className="text-[11px] text-[#15803D] font-bold">{discount}% off</p>}
        </div>
        <div className="flex items-center gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={effectiveStock <= 0 || (storefrontsLoaded && !productAvailableAtLocation)}
            onClick={handleAddToCart}
            className="px-4 py-2.5 bg-[#15803D] disabled:bg-zinc-200 disabled:text-zinc-400 text-white text-xs font-bold rounded-xl"
          >
            {storefrontsLoaded && !productAvailableAtLocation ? 'No Service' : 'Add to Cart'}
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={effectiveStock <= 0 || (storefrontsLoaded && !productAvailableAtLocation)}
            onClick={handleBuyNow}
            className="px-4 py-2.5 bg-[#FC8019] disabled:bg-zinc-200 disabled:text-zinc-400 text-white text-xs font-bold rounded-xl"
          >
            Order Now
          </motion.button>
        </div>
      </div>
    </main>
  );
};
