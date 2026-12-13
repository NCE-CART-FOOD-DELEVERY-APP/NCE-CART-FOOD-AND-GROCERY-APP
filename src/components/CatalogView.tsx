import React, { useMemo } from 'react';
import { ArrowLeft, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { CATEGORIES, type CategoryName, type SortOption } from '../types';
import { formatINR, getDiscountPercent } from '../utils/format';
import { searchProductsWithCorrection } from '../utils/searchCorrection';
import { ProductCard } from './ProductCard';
import { ServiceWaitlistCard } from './ServiceWaitlistCard';

export const CatalogView: React.FC = () => {
  const {
    products,
    filters,
    setFilters,
    resetFilters,
    selectCatalogCategory,
    activeOverlay,
    openOverlay,
    closeOverlay,
    goBack,
    deliveryLocation,
    storefrontsLoaded,
    isCurrentLocationServiceable,
    closedStorefrontsAtLocation,
  } = useStore();
  const mobileFiltersOpen = activeOverlay === 'mobileFilters';

  const availableBrands = useMemo(() => {
    const scoped =
      filters.category === 'All'
        ? products
        : products.filter((p) => p.category === filters.category);
    return Array.from(new Set(scoped.map((p) => p.brand))).sort();
  }, [products, filters.category]);

  const availableShops = useMemo(() => {
    const scoped =
      filters.category === 'All'
        ? products
        : products.filter((p) => p.category === filters.category);
    const seen = new Set<string>();
    for (const p of scoped) {
      const label = (p.shopName || p.brand || '').trim();
      if (label) seen.add(label);
    }
    return Array.from(seen).sort();
  }, [products, filters.category]);

  const searchResult = useMemo(() => {
    const scoped = products.filter((p) => {
      if (filters.category !== 'All' && p.category !== filters.category) return false;
      if (filters.dealsOnly && !p.isDealOfDay) return false;
      if (filters.inStockOnly && p.stock <= 0) return false;
      if (filters.vegOnly && p.dietary !== 'Veg' && p.dietary !== 'Vegan') return false;
      if (filters.expressOnly && (p.deliveryMinutes ?? 25) > 20) return false;
      if (p.price > filters.maxPrice) return false;
      if (p.rating < filters.minRating) return false;
      if (getDiscountPercent(p.mrp, p.price) < filters.minDiscount) return false;
      if (
        filters.selectedShop &&
        (p.shopName || p.brand || '').trim() !== filters.selectedShop
      ) {
        return false;
      }
      if (filters.selectedBrands.length > 0 && !filters.selectedBrands.includes(p.brand)) {
        return false;
      }
      return true;
    });

    return searchProductsWithCorrection(scoped, filters.searchQuery);
  }, [products, filters]);

  const filteredProducts = useMemo(() => {
    const list = searchResult.items;
    const hasQuery = filters.searchQuery.trim().length > 0;

    switch (filters.sortBy) {
      case 'price_asc':
        return [...list].sort((a, b) => a.price - b.price);
      case 'price_desc':
        return [...list].sort((a, b) => b.price - a.price);
      case 'rating_desc':
        return [...list].sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
      case 'newest':
        return [...list].reverse();
      default:
        return hasQuery
          ? list
          : [...list].sort((a, b) => (b.isBestSeller ? 1 : 0) - (a.isBestSeller ? 1 : 0));
    }
  }, [searchResult.items, filters.sortBy, filters.searchQuery]);

  const toggleBrand = (brand: string) => {
    setFilters((prev) => ({
      ...prev,
      selectedBrands: prev.selectedBrands.includes(brand)
        ? prev.selectedBrands.filter((b) => b !== brand)
        : [...prev.selectedBrands, brand],
    }));
  };

  const hasActiveFilters =
    filters.category !== 'All' ||
    filters.searchQuery.trim() !== '' ||
    filters.selectedBrands.length > 0 ||
    filters.selectedShop !== '' ||
    filters.minRating > 0 ||
    filters.minDiscount > 0 ||
    filters.maxPrice < 2000 ||
    filters.inStockOnly ||
    filters.dealsOnly ||
    filters.vegOnly ||
    filters.expressOnly;

  const filterSidebarContent = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-zinc-900">Filters</h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-bold text-[#FC8019] hover:underline cursor-pointer"
          >
            Reset All
          </button>
        )}
      </div>

      {/* Category */}
      <div className="space-y-2 border-t border-zinc-100 pt-4">
        <p className="text-xs font-bold text-zinc-700">Menu &amp; Aisles</p>
        <div className="space-y-1.5">
          {(['All', ...CATEGORIES] as const).map((cat) => (
            <label key={cat} className="flex items-center gap-2.5 text-sm text-zinc-700 cursor-pointer">
              <input
                type="radio"
                name="category-filter"
                checked={filters.category === cat}
                onChange={() => selectCatalogCategory(cat as CategoryName | 'All')}
                className="accent-[#FC8019]"
              />
              <span>{cat === 'All' ? 'All Items' : cat}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Price Range Slider */}
      <div className="space-y-2.5 border-t border-zinc-100 pt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-zinc-700">Max Price</span>
          <span className="font-mono font-bold text-zinc-900 tabular-nums">
            {formatINR(filters.maxPrice)}
          </span>
        </div>
        <input
          type="range"
          min={10}
          max={2000}
          step={10}
          value={filters.maxPrice}
          onChange={(e) => setFilters((prev) => ({ ...prev, maxPrice: Number(e.target.value) }))}
          className="w-full accent-[#FC8019] cursor-pointer"
        />
        <div className="flex justify-between text-[11px] font-mono text-zinc-400 tabular-nums">
          <span>₹10</span>
          <span>₹2,000</span>
        </div>
      </div>

      {/* Kitchens & Brands */}
      <div className="space-y-2 border-t border-zinc-100 pt-4">
        <p className="text-xs font-bold text-zinc-700">Kitchens &amp; Brands</p>
        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
          {availableBrands.map((brand) => (
            <label key={brand} className="flex items-center gap-2.5 text-sm text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.selectedBrands.includes(brand)}
                onChange={() => toggleBrand(brand)}
                className="accent-[#FC8019] rounded"
              />
              <span className="truncate">{brand}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Customer Ratings */}
      <div className="space-y-2 border-t border-zinc-100 pt-4">
        <p className="text-xs font-bold text-zinc-700">Rating</p>
        <div className="space-y-1.5">
          {[4, 3, 0].map((ratingVal) => (
            <label key={ratingVal} className="flex items-center gap-2 text-sm text-zinc-700 cursor-pointer">
              <input
                type="radio"
                name="rating-filter"
                checked={filters.minRating === ratingVal}
                onChange={() => setFilters((prev) => ({ ...prev, minRating: ratingVal }))}
                className="accent-[#FC8019]"
              />
              {ratingVal === 0 ? (
                <span>All Ratings</span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  {ratingVal}
                  <Star className="w-3.5 h-3.5 fill-[#15803D] text-[#15803D]" />
                  <span>&amp; above</span>
                </span>
              )}
            </label>
          ))}
        </div>
      </div>

      {/* Discount % */}
      <div className="space-y-2 border-t border-zinc-100 pt-4">
        <p className="text-xs font-bold text-zinc-700">Offers</p>
        <div className="space-y-1.5">
          {[0, 10, 25, 35].map((disc) => (
            <label key={disc} className="flex items-center gap-2 text-sm text-zinc-700 cursor-pointer">
              <input
                type="radio"
                name="discount-filter"
                checked={filters.minDiscount === disc}
                onChange={() => setFilters((prev) => ({ ...prev, minDiscount: disc }))}
                className="accent-[#FC8019]"
              />
              <span>{disc === 0 ? 'Any Offer' : `${disc}% or more off`}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Dietary, Express & Stock Toggles */}
      <div className="border-t border-zinc-100 pt-4 space-y-3">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-sm font-medium text-zinc-700">Pure Veg / Vegan</span>
          <input
            type="checkbox"
            checked={filters.vegOnly}
            onChange={(e) => setFilters((prev) => ({ ...prev, vegOnly: e.target.checked }))}
            className="w-4 h-4 accent-[#15803D]"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-sm font-medium text-zinc-700">Express (≤ 20 mins)</span>
          <input
            type="checkbox"
            checked={filters.expressOnly}
            onChange={(e) => setFilters((prev) => ({ ...prev, expressOnly: e.target.checked }))}
            className="w-4 h-4 accent-[#FC8019]"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-sm font-medium text-zinc-700">In Stock Only</span>
          <input
            type="checkbox"
            checked={filters.inStockOnly}
            onChange={(e) => setFilters((prev) => ({ ...prev, inStockOnly: e.target.checked }))}
            className="w-4 h-4 accent-[#FC8019]"
          />
        </label>
      </div>
    </div>
  );

  return (
    <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-8 py-4 sm:py-6 pb-24 space-y-4 sm:space-y-5">
      {storefrontsLoaded && !isCurrentLocationServiceable && (
        <ServiceWaitlistCard
          pincode={deliveryLocation.pincode}
          city={deliveryLocation.city}
          closedShopNames={closedStorefrontsAtLocation.map((s) => s.shopName)}
          compact
        />
      )}

      {/* Horizontal Category Switcher (Swiggy/Zomato Menu Tabs) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {(['All', ...CATEGORIES] as const).map((cat) => {
          const active = filters.category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => selectCatalogCategory(cat as CategoryName | 'All')}
              className={`px-4 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-zinc-900 border-zinc-900 text-white'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-400'
              }`}
            >
              {cat === 'All' ? 'All Menu & Store' : cat}
            </button>
          );
        })}
      </div>

      {/* Restaurants & Kitchens Quick Filter Strip */}
      {availableShops.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 whitespace-nowrap shrink-0 pr-1">
            Kitchens:
          </span>
          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, selectedShop: '' }))}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              !filters.selectedShop
                ? 'bg-[#FC8019] border-[#FC8019] text-white'
                : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-400'
            }`}
          >
            All Kitchens
          </button>
          {availableShops.map((shopLabel) => {
            const active = filters.selectedShop === shopLabel;
            return (
              <button
                key={shopLabel}
                type="button"
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    selectedShop: prev.selectedShop === shopLabel ? '' : shopLabel,
                  }))
                }
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#15803D] border-[#15803D] text-white'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-400'
                }`}
              >
                {shopLabel}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Desktop Sidebar Filters */}
        <aside className="hidden lg:block w-64 shrink-0 bg-white border border-zinc-200/90 rounded-2xl p-5 sticky top-24">
          {filterSidebarContent}
        </aside>

        {/* Results Column */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {/* Header, Real-Time Search & Swiggy/Zomato Quick Filter Controls */}
          <div className="bg-white border border-zinc-200/90 rounded-2xl p-4 sm:px-5 sm:py-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={goBack}
                  aria-label="Go back"
                  className="mt-0.5 p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <h1 className="font-display text-xl font-extrabold text-zinc-900">
                    {filters.dealsOnly
                      ? 'Today’s Top Offers'
                      : filters.category === 'All'
                        ? 'All Dishes & Groceries'
                        : filters.category}
                  </h1>
                  <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                    {filteredProducts.length} of {products.length} items
                    {filters.searchQuery.trim() ? ` · matching "${filters.searchQuery.trim()}"` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, vegOnly: !prev.vegOnly }))}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    filters.vegOnly
                      ? 'bg-[#15803D] border-[#15803D] text-white'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-400'
                  }`}
                >
                  Pure Veg
                </button>
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, expressOnly: !prev.expressOnly }))}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    filters.expressOnly
                      ? 'bg-[#FC8019] border-[#FC8019] text-white'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-400'
                  }`}
                >
                  ≤ 20 mins
                </button>

                <button
                  type="button"
                  onClick={() => openOverlay('mobileFilters')}
                  className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 border border-zinc-300 rounded-xl text-xs font-semibold text-zinc-700 bg-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Filters
                </button>

                <select
                  aria-label="Sort menu items"
                  value={filters.sortBy}
                  onChange={(e) => setFilters((prev) => ({ ...prev, sortBy: e.target.value as SortOption }))}
                  className="h-9 px-3 border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-800 bg-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#FC8019] cursor-pointer"
                >
                  <option value="relevance">Relevance</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="rating_desc">Rating: High to Low</option>
                  <option value="newest">Newest</option>
                </select>
              </div>
            </div>

            {/* Real-Time Catalog Search Bar */}
            <div className="relative flex items-center bg-[#F4F4F5] focus-within:bg-white border border-zinc-200 focus-within:border-[#FC8019] focus-within:ring-2 focus-within:ring-[#FC8019]/20 rounded-xl transition-colors">
              <Search className="w-4 h-4 text-zinc-500 ml-3.5 shrink-0 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                role="searchbox"
                aria-label="Search products by name, category, or description"
                value={filters.searchQuery}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))
                }
                placeholder="Search in catalog by name, category, or description..."
                className="w-full h-11 sm:h-10 pl-2.5 pr-10 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none"
              />
              {filters.searchQuery && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, searchQuery: '' }))}
                  aria-label="Clear catalog search"
                  className="absolute right-1.5 p-2 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/60 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {searchResult.wasCorrected && (
              <div className="flex items-center justify-between gap-3 flex-wrap px-3.5 py-2.5 rounded-xl bg-orange-50/70 border border-orange-200/80 text-xs text-zinc-700">
                <span>
                  Showing results for{' '}
                  <strong className="text-zinc-900">&ldquo;{searchResult.correctedQuery}&rdquo;</strong>{' '}
                  <span className="text-zinc-500">
                    · auto-corrected from &ldquo;{searchResult.originalQuery}&rdquo;
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, searchQuery: searchResult.correctedQuery }))
                  }
                  className="font-semibold text-[#FC8019] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Update search text
                </button>
              </div>
            )}
          </div>

          {/* Active Filter Controls */}
          {hasActiveFilters && (
            <div className="flex items-center gap-2 flex-wrap">
              {filters.category !== 'All' && (
                <button
                  type="button"
                  onClick={() => selectCatalogCategory('All')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-zinc-300 rounded-xl text-xs font-medium text-zinc-700 hover:border-zinc-400 cursor-pointer"
                >
                  {filters.category}
                  <X className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              )}
              {filters.searchQuery && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, searchQuery: '' }))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-zinc-300 rounded-xl text-xs font-medium text-zinc-700 hover:border-zinc-400 cursor-pointer"
                >
                  &ldquo;{filters.searchQuery}&rdquo;
                  <X className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              )}
              {filters.selectedShop && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, selectedShop: '' }))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-zinc-300 rounded-xl text-xs font-medium text-zinc-700 hover:border-zinc-400 cursor-pointer"
                >
                  Kitchen: {filters.selectedShop}
                  <X className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              )}
              {filters.selectedBrands.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => toggleBrand(b)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-zinc-300 rounded-xl text-xs font-medium text-zinc-700 hover:border-zinc-400 cursor-pointer"
                >
                  {b}
                  <X className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              ))}
              {filters.minRating > 0 && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, minRating: 0 }))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-zinc-300 rounded-xl text-xs font-medium text-zinc-700 hover:border-zinc-400 cursor-pointer"
                >
                  {filters.minRating}★ &amp; above
                  <X className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              )}
              {filters.minDiscount > 0 && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, minDiscount: 0 }))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-zinc-300 rounded-xl text-xs font-medium text-zinc-700 hover:border-zinc-400 cursor-pointer"
                >
                  {filters.minDiscount}%+ off
                  <X className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              )}
              {filters.maxPrice < 2000 && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, maxPrice: 2000 }))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-zinc-300 rounded-xl text-xs font-medium text-zinc-700 hover:border-zinc-400 cursor-pointer"
                >
                  Under {formatINR(filters.maxPrice)}
                  <X className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              )}
              {filters.dealsOnly && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, dealsOnly: false }))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-zinc-300 rounded-xl text-xs font-medium text-zinc-700 hover:border-zinc-400 cursor-pointer"
                >
                  Offers Only
                  <X className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              )}
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-bold text-[#FC8019] hover:underline px-2 cursor-pointer"
              >
                Clear All
              </button>
            </div>
          )}

          {/* Product Grid or Empty State */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-12 text-center">
              <p className="text-lg font-bold text-zinc-900">No dishes or groceries match these filters</p>
              <p className="text-sm text-zinc-500 mt-1 mb-5">
                Try clearing dietary or price filters, or search another keyword.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-5 py-2.5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-5 lg:gap-6">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filters Drawer */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-zinc-950/60"
              onClick={closeOverlay}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-80 max-w-[85vw] bg-white h-full p-5 overflow-y-auto z-10 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="font-display font-bold text-lg text-zinc-900">Filter Menu</span>
                <button
                  type="button"
                  onClick={closeOverlay}
                  aria-label="Close filters"
                  className="p-1.5 rounded-lg hover:bg-zinc-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {filterSidebarContent}
              <button
                type="button"
                onClick={closeOverlay}
                className="w-full mt-6 py-2.5 bg-[#FC8019] text-white text-sm font-bold rounded-xl cursor-pointer"
              >
                Show {filteredProducts.length} Items
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </main>
  );
};
