import React, { useEffect, useRef, useState } from 'react';
import { Clock, Heart, Minus, Plus, Star } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import type { DietaryType, Product } from '../types';
import { triggerFlyToCart } from '../utils/flyToCart';
import { formatINR, getDiscountPercent } from '../utils/format';
import { ProductImage } from './ProductImage';

interface ProductCardProps {
  product: Product;
  compact?: boolean;
}

export const DietaryMark: React.FC<{ dietary?: DietaryType }> = ({ dietary }) => {
  if (!dietary) return null;
  const isNonVeg = dietary === 'Non-Veg';
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 shrink-0">
      <span
        aria-hidden="true"
        className={`w-3.5 h-3.5 border rounded-[3px] flex items-center justify-center ${
          isNonVeg ? 'border-[#E23744]' : 'border-[#15803D]'
        }`}
      >
        {isNonVeg ? (
          <span className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[7px] border-b-[#E23744]" />
        ) : (
          <span className="w-2 h-2 rounded-full bg-[#15803D]" />
        )}
      </span>
      <span>
        <span className="hidden sm:inline">{dietary}</span>
      </span>
    </span>
  );
};

export const ProductCard: React.FC<ProductCardProps> = ({ product, compact = false }) => {
  const {
    cartItems,
    navigateTo,
    addToCart,
    updateCartQty,
    deleteFromCart,
    toggleWishlist,
    isInWishlist,
    storefrontsLoaded,
    isProductAvailableAtLocation,
    openOverlay,
  } = useStore();

  const imageContainerRef = useRef<HTMLDivElement>(null);

  const multiVariants = product.variants && product.variants.length > 1 ? product.variants : null;
  const matchingCartItems = cartItems.filter((item) => item.productId === product.id);

  const [selectedVariantId, setSelectedVariantId] = useState<string>(() => {
    if (multiVariants && matchingCartItems.length > 0) {
      const inCart = multiVariants.find((v) => {
        const lbl = [v.colorName, v.optionLabel].filter(Boolean).join(' · ');
        return matchingCartItems.some((c) => c.variantLabel === lbl);
      });
      if (inCart) return inCart.id;
    }
    return product.variants?.[0]?.id || '';
  });

  useEffect(() => {
    if (multiVariants && matchingCartItems.length > 0) {
      const inCart = multiVariants.find((v) => {
        const lbl = [v.colorName, v.optionLabel].filter(Boolean).join(' · ');
        return matchingCartItems.some((c) => c.variantLabel === lbl);
      });
      if (inCart) {
        setSelectedVariantId(inCart.id);
        return;
      }
    }
    setSelectedVariantId(product.variants?.[0]?.id || '');
  }, [product.id]);

  const activeVariant = multiVariants
    ? multiVariants.find((v) => v.id === selectedVariantId) || multiVariants[0]
    : product.variants?.[0];

  const selectedVariantLabel = activeVariant
    ? [activeVariant.colorName, activeVariant.optionLabel].filter(Boolean).join(' · ')
    : undefined;

  const effectivePrice = Math.max(1, product.price + (activeVariant?.priceDelta || 0));
  const effectiveMrp = Math.max(effectivePrice, product.mrp + (activeVariant?.priceDelta || 0));
  const effectiveStock = activeVariant ? activeVariant.stock : product.stock;

  const discount = getDiscountPercent(effectiveMrp, effectivePrice);
  const wishlisted = isInWishlist(product.id);
  const outOfStock = effectiveStock <= 0;
  const unavailableAtLocation = storefrontsLoaded && !isProductAvailableAtLocation(product);
  const etaMins = product.deliveryMinutes ?? 20;

  const primaryCartItem = multiVariants
    ? matchingCartItems.find((item) => item.variantLabel === selectedVariantLabel)
    : matchingCartItems[0];
  const qtyInCart = primaryCartItem?.quantity || 0;

  const handleAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (outOfStock || unavailableAtLocation) return;
    triggerFlyToCart({
      sourceEl: imageContainerRef.current,
      imageSrc: product.images[0],
      title: product.title,
      category: product.category,
    });
    await addToCart(
      product,
      activeVariant
        ? {
            variantLabel: selectedVariantLabel,
            price: effectivePrice,
            mrp: effectiveMrp,
          }
        : undefined
    );
  };

  const handleIncrement = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (outOfStock || !primaryCartItem) return;
    triggerFlyToCart({
      sourceEl: imageContainerRef.current,
      imageSrc: product.images[0],
      title: product.title,
      category: product.category,
    });
    await updateCartQty(primaryCartItem.id, primaryCartItem.quantity + 1);
  };

  const handleDecrement = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!primaryCartItem) return;
    if (primaryCartItem.quantity <= 1) {
      await deleteFromCart(primaryCartItem.id);
    } else {
      await updateCartQty(primaryCartItem.id, primaryCartItem.quantity - 1);
    }
  };

  const handleWishlist = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await toggleWishlist(product);
  };

  return (
    <article
      onClick={() => navigateTo('product', { productId: product.id })}
      className={`group bg-white border border-zinc-200/90 rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${
        compact ? 'min-w-[240px] w-[240px] sm:min-w-[260px] sm:w-[260px] shrink-0' : 'w-full'
      }`}
    >
      <div>
        {/* 4:3 Dish & Grocery Photography */}
        <div ref={imageContainerRef} className="relative aspect-[4/3] w-full bg-zinc-100 overflow-hidden">
          <ProductImage
            src={product.images[0]}
            alt={product.title}
            category={product.category}
            title={product.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />

          {discount >= 10 && (
            <div className="absolute inset-x-0 bottom-0 h-12 sm:h-14 bg-gradient-to-t from-black/75 via-black/35 to-transparent flex items-end px-2.5 sm:px-3.5 pb-2 sm:pb-2.5 pointer-events-none">
              <span className="font-display text-[10px] sm:text-xs font-extrabold tracking-wide text-white uppercase">
                {discount}% OFF
              </span>
            </div>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.85 }}
            onClick={handleWishlist}
            aria-label={wishlisted ? `Remove ${product.title} from saved items` : `Save ${product.title}`}
            className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 text-zinc-700 hover:text-[#E23744] shadow-xs flex items-center justify-center transition-colors cursor-pointer"
          >
            <motion.span
              className="inline-flex"
              animate={wishlisted ? { scale: [1, 1.35, 0.92, 1] } : { scale: 1 }}
              transition={{ duration: 0.32 }}
            >
              <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${wishlisted ? 'fill-[#E23744] text-[#E23744]' : ''}`} />
            </motion.span>
          </motion.button>
        </div>

        {/* Dish / Item Details */}
        <div className="p-2.5 sm:p-4 pb-1.5 sm:pb-2">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-zinc-500">
            <span className="font-semibold uppercase tracking-wider truncate">
              {product.shopName || product.brand}
            </span>
            <DietaryMark dietary={product.dietary} />
          </div>

          <h3 className="mt-1 sm:mt-1.5 text-[13px] sm:text-[15px] font-bold text-zinc-900 leading-snug line-clamp-2 min-h-[2.25rem] sm:min-h-[2.625rem]">
            {product.title}
          </h3>

          {/* Rating + Delivery ETA */}
          <div className="mt-1.5 sm:mt-2 flex items-center gap-1 sm:gap-2 text-[11px] sm:text-xs text-zinc-600 tabular-nums flex-wrap">
            <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1 sm:px-1.5 py-0.5 bg-[#15803D] text-white text-[10px] sm:text-[11px] font-bold rounded-md">
              {product.rating.toFixed(1)}
              <Star className="w-2.5 h-2.5 fill-white" />
            </span>
            <span className="hidden sm:inline text-zinc-500">({product.reviewCount.toLocaleString('en-IN')})</span>
            <span aria-hidden="true" className="text-zinc-300">·</span>
            <span className="inline-flex items-center gap-0.5 sm:gap-1 font-semibold text-zinc-800">
              <Clock className="w-3 h-3 text-[#FC8019]" />
              {etaMins}m
            </span>
          </div>

          {/* Interactive Half/Full or Pack Selector */}
          {multiVariants ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-2 flex items-center gap-1 flex-wrap"
              role="group"
              aria-label={`Choose portion for ${product.title}`}
            >
              {multiVariants.map((v) => {
                const vPrice = Math.max(1, product.price + (v.priceDelta || 0));
                const isSelected = activeVariant?.id === v.id;
                const shortLabel = v.optionLabel.replace(/\s*Plate$/i, '');
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedVariantId(v.id);
                    }}
                    className={`px-2 py-0.5 sm:py-1 rounded-lg border text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      isSelected
                        ? 'border-[#FC8019] bg-orange-50 text-[#FC8019]'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300'
                    }`}
                  >
                    {shortLabel} · {formatINR(vPrice)}
                  </button>
                );
              })}
            </div>
          ) : product.unitLabel ? (
            <p className="mt-1 text-[11px] sm:text-xs text-zinc-500 truncate">{product.unitLabel}</p>
          ) : null}
        </div>
      </div>

      {/* Swiggy/Zomato Price + ADD / Stepper Footer */}
      <div className="px-2.5 sm:px-4 pb-3 sm:pb-4 pt-1.5 sm:pt-2 flex items-center justify-between gap-1.5 sm:gap-3">
        <div className="flex items-baseline gap-1 sm:gap-1.5 flex-wrap tabular-nums min-w-0">
          <span className="text-sm sm:text-base font-extrabold text-zinc-900">{formatINR(effectivePrice)}</span>
          {discount > 0 && (
            <span className="text-[10px] sm:text-xs text-zinc-400 line-through">{formatINR(effectiveMrp)}</span>
          )}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {outOfStock ? (
            <span
              key="sold-out"
              className="px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-zinc-100 text-zinc-400 text-[10px] sm:text-xs font-bold whitespace-nowrap"
            >
              Sold out
            </span>
          ) : unavailableAtLocation ? (
            <button
              key="no-service"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openOverlay('pincode');
              }}
              title="No service available here. We will inform you when we will be available."
              className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-[10px] sm:text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              No Service
            </button>
          ) : qtyInCart > 0 ? (
            <motion.div
              key={`stepper-${activeVariant?.id || 'std'}`}
              initial={{ scale: 0.88, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.88, opacity: 0 }}
              transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center bg-[#15803D] text-white rounded-xl h-8 sm:h-9 shadow-xs shrink-0"
            >
              <motion.button
                type="button"
                whileTap={{ scale: 0.85 }}
                aria-label={`Decrease quantity of ${product.title}`}
                onClick={handleDecrement}
                className="w-6.5 sm:w-8 h-8 sm:h-9 flex items-center justify-center hover:bg-black/15 rounded-l-xl transition-colors cursor-pointer"
              >
                <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </motion.button>
              <motion.span
                key={qtyInCart}
                initial={{ scale: 0.65, opacity: 0.5 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                className="w-5 sm:w-6 text-center text-[11px] sm:text-xs font-mono font-bold tabular-nums"
              >
                {qtyInCart}
              </motion.span>
              <motion.button
                type="button"
                whileTap={{ scale: 0.85 }}
                aria-label={`Increase quantity of ${product.title}`}
                disabled={qtyInCart >= 10}
                onClick={handleIncrement}
                className="w-6.5 sm:w-8 h-8 sm:h-9 flex items-center justify-center hover:bg-black/15 rounded-r-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </motion.button>
            </motion.div>
          ) : (
            <motion.button
              key={`add-btn-${activeVariant?.id || 'std'}`}
              type="button"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              whileTap={{ scale: 0.92 }}
              transition={{ duration: 0.14 }}
              onClick={handleAdd}
              className="h-8 sm:h-9 px-2.5 sm:px-4 bg-white hover:bg-orange-50 text-[#15803D] border border-zinc-300 hover:border-[#15803D] rounded-xl text-[11px] sm:text-xs font-extrabold uppercase tracking-wide shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              ADD +
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </article>
  );
};
