import React from 'react';
import { Clock, Heart, Minus, Plus, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { DietaryType, Product } from '../types';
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
      <span>{dietary}</span>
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
  } = useStore();

  const discount = getDiscountPercent(product.mrp, product.price);
  const wishlisted = isInWishlist(product.id);
  const outOfStock = product.stock <= 0;
  const etaMins = product.deliveryMinutes ?? 20;

  const matchingCartItems = cartItems.filter((item) => item.productId === product.id);
  const qtyInCart = matchingCartItems.reduce((sum, item) => sum + item.quantity, 0);
  const primaryCartItem = matchingCartItems[0];

  const handleAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (outOfStock) return;
    await addToCart(product);
  };

  const handleIncrement = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (outOfStock || !primaryCartItem) return;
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
        <div className="relative aspect-[4/3] w-full bg-zinc-100 overflow-hidden">
          <ProductImage
            src={product.images[0]}
            alt={product.title}
            category={product.category}
            title={product.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />

          {discount >= 10 && (
            <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 via-black/35 to-transparent flex items-end px-3.5 pb-2.5 pointer-events-none">
              <span className="font-display text-xs font-extrabold tracking-wide text-white uppercase">
                {discount}% OFF
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleWishlist}
            aria-label={wishlisted ? `Remove ${product.title} from saved items` : `Save ${product.title}`}
            className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-white/95 text-zinc-700 hover:text-[#E23744] shadow-xs flex items-center justify-center transition-colors cursor-pointer"
          >
            <Heart className={`w-4 h-4 ${wishlisted ? 'fill-[#E23744] text-[#E23744]' : ''}`} />
          </button>
        </div>

        {/* Dish / Item Details */}
        <div className="p-4 pb-2">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
            <span className="font-semibold uppercase tracking-wider truncate">
              {product.brand}
            </span>
            <DietaryMark dietary={product.dietary} />
          </div>

          <h3 className="mt-1.5 text-[15px] font-bold text-zinc-900 leading-snug line-clamp-2 min-h-[2.625rem]">
            {product.title}
          </h3>

          {/* Rating + Delivery ETA + Portion */}
          <div className="mt-2 flex items-center gap-2 text-xs text-zinc-600 tabular-nums flex-wrap">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#15803D] text-white text-[11px] font-bold rounded-md">
              {product.rating.toFixed(1)}
              <Star className="w-2.5 h-2.5 fill-white" />
            </span>
            <span className="text-zinc-500">({product.reviewCount.toLocaleString('en-IN')})</span>
            <span aria-hidden="true" className="text-zinc-300">·</span>
            <span className="inline-flex items-center gap-1 font-semibold text-zinc-800">
              <Clock className="w-3 h-3 text-[#FC8019]" />
              {etaMins} mins
            </span>
          </div>

          {product.unitLabel && (
            <p className="mt-1 text-xs text-zinc-500 truncate">{product.unitLabel}</p>
          )}
        </div>
      </div>

      {/* Swiggy/Zomato Price + ADD / Stepper Footer */}
      <div className="px-4 pb-4 pt-2 flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-1.5 flex-wrap tabular-nums">
          <span className="text-base font-extrabold text-zinc-900">{formatINR(product.price)}</span>
          {discount > 0 && (
            <span className="text-xs text-zinc-400 line-through">{formatINR(product.mrp)}</span>
          )}
        </div>

        {outOfStock ? (
          <span className="px-3 py-1.5 rounded-xl bg-zinc-100 text-zinc-400 text-xs font-bold whitespace-nowrap">
            Sold out
          </span>
        ) : qtyInCart > 0 ? (
          <div
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center bg-[#15803D] text-white rounded-xl h-9 shadow-xs shrink-0"
          >
            <button
              type="button"
              aria-label={`Decrease quantity of ${product.title}`}
              onClick={handleDecrement}
              className="w-8 h-9 flex items-center justify-center hover:bg-black/15 rounded-l-xl transition-colors cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-6 text-center text-xs font-mono font-bold tabular-nums">
              {qtyInCart}
            </span>
            <button
              type="button"
              aria-label={`Increase quantity of ${product.title}`}
              disabled={qtyInCart >= 10}
              onClick={handleIncrement}
              className="w-8 h-9 flex items-center justify-center hover:bg-black/15 rounded-r-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleAdd}
            className="h-9 px-4 bg-white hover:bg-orange-50 text-[#15803D] border border-zinc-300 hover:border-[#15803D] rounded-xl text-xs font-extrabold uppercase tracking-wide shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            ADD +
          </button>
        )}
      </div>
    </article>
  );
};
