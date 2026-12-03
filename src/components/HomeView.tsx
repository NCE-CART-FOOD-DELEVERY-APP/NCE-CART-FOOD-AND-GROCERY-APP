import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  ShieldCheck,
  Truck,
  Undo2,
} from 'lucide-react';
import { HERO_SLIDES } from '../data/seedProducts';
import { useStore } from '../context/StoreContext';
import { CATEGORIES, type CategoryName } from '../types';
import { ProductCard } from './ProductCard';
import { ProductImage } from './ProductImage';

const CATEGORY_VISUALS: Record<CategoryName, { image: string; shortLabel: string }> = {
  'Roti / Naan / Paratha': {
    image: '/src/assets/images/dish_tandoori_naan_roti_1796277215874.jpg',
    shortLabel: 'Roti & Naan',
  },
  'Paneer Dishes': {
    image: '/src/assets/images/dish_paneer_masala_curry_1796277285179.jpg',
    shortLabel: 'Paneer Dishes',
  },
  'Indian Vegetable': {
    image: '/src/assets/images/dish_indian_veg_sabzi_1796277215512.jpg',
    shortLabel: 'Indian Veg',
  },
  'Veg Starters': {
    image: '/src/assets/images/dish_veg_starters_platter_1796277215198.jpg',
    shortLabel: 'Veg Starters',
  },
  'Dal Dishes': {
    image: '/src/assets/images/dish_dal_tadka_makhani_1796277215701.jpg',
    shortLabel: 'Dal Dishes',
  },
  'Chicken Curry Items': {
    image: '/src/assets/images/dish_chicken_curry_handi_1796277756260.jpg',
    shortLabel: 'Chicken Curry',
  },
  Chinese: {
    image: '/src/assets/images/dish_chinese_noodles_chilli_1796277756449.jpg',
    shortLabel: 'Chinese',
  },
  'Egg Items': {
    image: '/src/assets/images/dish_egg_curry_masala_1796277755659.jpg',
    shortLabel: 'Egg Items',
  },
  'Biryani / Rice / Pulao': {
    image: '/src/assets/images/prod_hot_biryani_meal_1795458065216.jpg',
    shortLabel: 'Biryani & Rice',
  },
  'Chicken Tandoori & Kebabs': {
    image: '/src/assets/images/dish_chicken_tandoori_kebab_1796277755421.jpg',
    shortLabel: 'Tandoori & Kebab',
  },
  'Non-Veg Starters': {
    image: '/src/assets/images/dish_nonveg_starters_lollipop_1796277758308.jpg',
    shortLabel: 'Non-Veg Starters',
  },
  'Mutton Items': {
    image: '/src/assets/images/dish_mutton_champaran_curry_1796277757256.jpg',
    shortLabel: 'Mutton Items',
  },
  Soup: {
    image: '/src/assets/images/dish_veg_manchow_soup_1796278041765.jpg',
    shortLabel: 'Soups',
  },
  Raita: {
    image: '/src/assets/images/dish_boondi_mix_raita_1796278041330.jpg',
    shortLabel: 'Raita',
  },
  Salad: {
    image: '/src/assets/images/dish_green_onion_salad_1796278043526.jpg',
    shortLabel: 'Salads',
  },
  'Hot Meals & Tiffins': {
    image: '/src/assets/images/prod_hot_biryani_meal_1795458065216.jpg',
    shortLabel: 'Hot Meals',
  },
  'Fresh Produce': {
    image: '/src/assets/images/prod_fresh_produce_1795458065108.jpg',
    shortLabel: 'Fresh Produce',
  },
  'Dairy & Bakery': {
    image: '/src/assets/images/prod_dairy_bakery_1795458065228.jpg',
    shortLabel: 'Dairy & Bread',
  },
  'Snacks & Street Food': {
    image: '/src/assets/images/prod_breakfast_dosa_idli_1795458066408.jpg',
    shortLabel: 'Street Food',
  },
  'Staples & Grains': {
    image: '/src/assets/images/prod_healthy_salad_bowl_1795458066074.jpg',
    shortLabel: 'Staples',
  },
  'Beverages & Coffee': {
    image: '/src/assets/images/prod_specialty_coffee_groceries_1795457036447.jpg',
    shortLabel: 'Coffee & Tea',
  },
  'Sweets & Desserts': {
    image: '/src/assets/images/prod_artisan_desserts_1795458067145.jpg',
    shortLabel: 'Desserts',
  },
  'Meat & Seafood': {
    image: '/src/assets/images/prod_fresh_eggs_meat_1795458065798.jpg',
    shortLabel: 'Eggs & Meat',
  },
};

type HomeQuickFilter = 'all' | 'veg' | 'express' | 'bestsellers' | 'deals' | 'toprated';

export const HomeView: React.FC = () => {
  const { products, deliveryLocation, navigateTo } = useStore();
  const [slideIdx, setSlideIdx] = useState(0);
  const [quickFilter, setQuickFilter] = useState<HomeQuickFilter>('all');

  useEffect(() => {
    const carouselTimer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => clearInterval(carouselTimer);
  }, []);

  const filteredHomeProducts = useMemo(() => {
    let list = [...products];
    switch (quickFilter) {
      case 'veg':
        list = list.filter((p) => p.dietary === 'Veg' || p.dietary === 'Vegan');
        break;
      case 'express':
        list = list.filter((p) => (p.deliveryMinutes ?? 25) <= 20);
        break;
      case 'bestsellers':
        list = list.filter((p) => p.isBestSeller);
        break;
      case 'deals':
        list = list.filter((p) => p.isDealOfDay);
        break;
      case 'toprated':
        list = list.filter((p) => p.rating >= 4.7);
        break;
      default:
        break;
    }
    return list
      .sort((a, b) => (b.isBestSeller ? 1 : 0) - (a.isBestSeller ? 1 : 0) || b.rating - a.rating)
      .slice(0, 12);
  }, [products, quickFilter]);

  const activeSlide = HERO_SLIDES[slideIdx];

  return (
    <main className="max-w-[1440px] mx-auto px-4 lg:px-8 py-6 pb-24 space-y-12">
      {/* 1. Split Editorial Swiggy/Zomato Hero Banner */}
      <section
        aria-label="Featured promotions"
        className="bg-white border border-zinc-200/90 rounded-2xl overflow-hidden shadow-xs"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#FC8019] tabular-nums">
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                {deliveryLocation.city} ({deliveryLocation.pincode}) · {deliveryLocation.estimatedMinutes} min delivery
              </span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold text-zinc-900 leading-[1.12] [text-wrap:balance]">
              {activeSlide.title}
            </h1>

            <p className="text-sm sm:text-base text-zinc-600 max-w-xl leading-relaxed">
              {activeSlide.subtitle}
            </p>

            <div className="pt-1 flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => navigateTo('catalog', { category: activeSlide.targetCategory, query: '' })}
                className="px-6 py-3 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                {activeSlide.ctaLabel}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigateTo('catalog', { category: 'All', query: '', dealsOnly: true })}
                className="px-5 py-3 bg-white border border-zinc-300 hover:border-[#FC8019] text-zinc-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                Explore Offers
              </button>
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-zinc-100">
              <div className="flex items-center gap-2">
                {HERO_SLIDES.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Go to slide ${i + 1}`}
                    onClick={() => setSlideIdx(i)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      i === slideIdx ? 'w-7 bg-[#FC8019]' : 'w-2 bg-zinc-300 hover:bg-zinc-400'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
                  aria-label="Previous campaign slide"
                  className="w-8 h-8 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-zinc-700 flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
                  aria-label="Next campaign slide"
                  className="w-8 h-8 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-zinc-700 flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[240px] sm:min-h-[320px] lg:min-h-[410px] bg-zinc-100">
            <img
              src={activeSlide.image}
              alt={activeSlide.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
          </div>
        </div>
      </section>

      {/* 2. "What's on your mind?" Swiggy Visual Category Rail */}
      <section aria-labelledby="categories-heading" className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 id="categories-heading" className="font-display text-xl sm:text-2xl font-extrabold text-zinc-900">
            What&rsquo;s on your mind?
          </h2>
          <button
            type="button"
            onClick={() => navigateTo('catalog', { category: 'All', query: '' })}
            className="text-sm font-bold text-[#FC8019] hover:underline cursor-pointer whitespace-nowrap"
          >
            See all aisles
          </button>
        </div>

        <div className="flex items-start gap-3 sm:gap-5 overflow-x-auto pb-2 no-scrollbar">
          {CATEGORIES.map((category) => {
            const visual = CATEGORY_VISUALS[category];
            return (
              <button
                key={category}
                type="button"
                onClick={() => navigateTo('catalog', { category, query: '' })}
                className="group shrink-0 w-20 sm:w-28 flex flex-col items-center text-center gap-2 p-1.5 rounded-2xl hover:bg-white transition-colors cursor-pointer"
              >
                <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-full overflow-hidden border-2 border-white shadow-sm bg-zinc-100 transition-transform duration-200 group-hover:scale-105">
                  <ProductImage
                    src={visual.image}
                    alt={category}
                    category={category}
                    title={category}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-xs sm:text-sm font-semibold text-zinc-800 group-hover:text-[#FC8019] leading-tight line-clamp-2">
                  {visual.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Swiggy/Zomato Filterable Top Kitchens & Dark Store Picks */}
      <section aria-labelledby="bestsellers-heading" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 id="bestsellers-heading" className="font-display text-xl sm:text-2xl font-extrabold text-zinc-900">
              Top kitchens &amp; fresh picks in {deliveryLocation.city}
            </h2>
            <p className="text-sm text-zinc-500 mt-0.5">
              Chef-crafted meals and daily essentials ready in 15–25 minutes
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('catalog', { category: 'All', query: '' })}
            className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap w-fit"
          >
            Explore All ({products.length})
          </button>
        </div>

        {/* Interactive Swiggy/Zomato Filter Controls */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {(
            [
              { id: 'all', label: 'All Picks' },
              { id: 'veg', label: 'Pure Veg' },
              { id: 'express', label: 'Fast Delivery (≤ 20m)' },
              { id: 'bestsellers', label: 'Bestsellers' },
              { id: 'toprated', label: 'Ratings 4.7+' },
              { id: 'deals', label: 'Great Offers' },
            ] as const
          ).map((tab) => {
            const active = quickFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQuickFilter(tab.id)}
                className={`px-4 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FC8019] border-[#FC8019] text-white'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-400'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredHomeProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 4. Value & Freshness Guarantees */}
      <section aria-label="Marketplace guarantees" className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
        <div className="bg-white border border-zinc-200/90 rounded-2xl px-5 py-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FC8019] flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-zinc-900">15–25 Min Express Delivery</p>
            <p className="text-xs text-zinc-500">Hot kitchens &amp; dark stores · Free above ₹499</p>
          </div>
        </div>
        <div className="bg-white border border-zinc-200/90 rounded-2xl px-5 py-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#15803D] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-zinc-900">Farm-Fresh &amp; FSSAI Kitchens</p>
            <p className="text-xs text-zinc-500">Cold-chain dairy &amp; meats · Freshly cooked on order</p>
          </div>
        </div>
        <div className="bg-white border border-zinc-200/90 rounded-2xl px-5 py-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-[#E23744] flex items-center justify-center shrink-0">
            <Undo2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-zinc-900">Instant Freshness Guarantee</p>
            <p className="text-xs text-zinc-500">Zero-hassle replacement or UPI refund anytime</p>
          </div>
        </div>
      </section>
    </main>
  );
};
