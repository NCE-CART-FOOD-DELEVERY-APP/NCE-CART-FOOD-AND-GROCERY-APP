import React, { useRef } from 'react';
import { ArrowLeft, Heart, ShoppingBag, Star, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { triggerFlyToCart } from '../utils/flyToCart';
import { formatINR, getDiscountPercent } from '../utils/format';
import { ProductImage } from './ProductImage';

export const WishlistView: React.FC = () => {
  const { wishlistItems, products, addToCart, toggleWishlist, navigateTo, goBack } = useStore();
  const cardImageRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const handleMoveToCart = async (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    triggerFlyToCart({
      sourceEl: cardImageRefs.current[productId] || null,
      imageSrc: prod.images[0],
      title: prod.title,
      category: prod.category,
    });
    await addToCart(prod);
    await toggleWishlist(prod);
  };

  return (
    <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-8 py-5 sm:py-8 pb-24 space-y-5 sm:space-y-6">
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
              Saved Favorites ({wishlistItems.length})
            </h1>
            <p className="text-sm text-zinc-500 mt-0.5">
              Dishes and grocery staples you saved for quick reordering
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigateTo('catalog', { category: 'All', query: '' })}
          className="text-sm font-bold text-[#FC8019] hover:underline cursor-pointer"
        >
          Explore Menu
        </button>
      </div>

      {wishlistItems.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-12 text-center">
          <Heart className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-zinc-900">No saved favorites yet</h2>
          <p className="text-sm text-zinc-500 mt-1 mb-6">
            Tap the heart icon on any dish or grocery pack to save it here.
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
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          <AnimatePresence mode="popLayout">
            {wishlistItems.map((item) => {
              const discount = getDiscountPercent(item.mrp, item.price);
              const fullProduct = products.find((p) => p.id === item.productId);
              return (
                <motion.article
                  key={item.productId}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.92 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="bg-white border border-zinc-200/90 rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div
                    onClick={() => navigateTo('product', { productId: item.productId })}
                    className="cursor-pointer"
                  >
                    <div
                      ref={(el) => {
                        cardImageRefs.current[item.productId] = el;
                      }}
                      className="aspect-[4/3] w-full bg-zinc-100 overflow-hidden"
                    >
                      <ProductImage
                        src={item.image}
                        alt={item.title}
                        category={item.category}
                        title={item.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        {item.brand} · {item.category}
                      </p>
                      <h3 className="mt-1 text-[15px] font-bold text-zinc-900 line-clamp-2 min-h-[2.625rem]">
                        {item.title}
                      </h3>
                      {item.rating !== undefined && (
                        <div className="mt-2 inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#15803D] text-white text-[11px] font-bold rounded-md tabular-nums">
                          <span>{item.rating.toFixed(1)}</span>
                          <Star className="w-2.5 h-2.5 fill-white" />
                        </div>
                      )}
                      <div className="mt-2.5 flex items-baseline gap-2 tabular-nums">
                        <span className="text-base font-extrabold text-zinc-900">{formatINR(item.price)}</span>
                        {discount > 0 && (
                          <>
                            <span className="text-xs text-zinc-400 line-through">{formatINR(item.mrp)}</span>
                            <span className="text-xs font-bold text-[#15803D]">{discount}% off</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 pb-4 flex items-center gap-2">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleMoveToCart(item.productId)}
                      className="flex-1 py-2 px-3 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      Add to Cart
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      aria-label={`Remove ${item.title} from saved items`}
                      onClick={() => fullProduct && toggleWishlist(fullProduct)}
                      className="p-2 border border-zinc-200 hover:bg-rose-50 hover:text-[#E23744] rounded-xl text-zinc-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </motion.button>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </main>
  );
};
