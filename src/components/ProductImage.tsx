import React, { useEffect, useState } from 'react';
import {
  Apple,
  Coffee,
  Cookie,
  Croissant,
  Drumstick,
  Flame,
  Package,
  ShoppingBasket,
  Utensils,
} from 'lucide-react';
import type { CategoryName } from '../types';

interface ProductImageProps {
  src?: string;
  alt: string;
  category?: CategoryName | string;
  title?: string;
  className?: string;
}

function CategoryIcon({ category }: { category?: string }) {
  switch (category) {
    case 'Roti / Naan / Paratha':
      return <Flame className="w-10 h-10 text-amber-600/70" />;
    case 'Paneer Dishes':
    case 'Indian Vegetable':
    case 'Dal Dishes':
      return <Utensils className="w-10 h-10 text-orange-600/70" />;
    case 'Veg Starters':
      return <Flame className="w-10 h-10 text-rose-600/70" />;
    case 'Chicken Curry Items':
    case 'Mutton Items':
    case 'Non-Veg Starters':
    case 'Chicken Tandoori & Kebabs':
      return <Drumstick className="w-10 h-10 text-rose-700/70" />;
    case 'Chinese':
    case 'Egg Items':
    case 'Biryani / Rice / Pulao':
    case 'Soup':
      return <Utensils className="w-10 h-10 text-amber-700/70" />;
    case 'Raita':
    case 'Salad':
    case 'Fresh Produce':
      return <Apple className="w-10 h-10 text-emerald-600/70" />;
    case 'Dairy & Bakery':
      return <Croissant className="w-10 h-10 text-amber-600/70" />;
    case 'Hot Meals & Tiffins':
      return <Flame className="w-10 h-10 text-orange-600/70" />;
    case 'Snacks & Street Food':
      return <Utensils className="w-10 h-10 text-amber-600/70" />;
    case 'Staples & Grains':
      return <ShoppingBasket className="w-10 h-10 text-slate-500" />;
    case 'Beverages & Coffee':
      return <Coffee className="w-10 h-10 text-amber-800/70" />;
    case 'Sweets & Desserts':
      return <Cookie className="w-10 h-10 text-rose-500/70" />;
    case 'Meat & Seafood':
      return <Drumstick className="w-10 h-10 text-rose-700/70" />;
    default:
      return <Package className="w-10 h-10 text-slate-400" />;
  }
}

function isSafeImageSrc(src?: string): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  category,
  title,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!isSafeImageSrc(src) || failed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-slate-100 to-slate-200/80 flex flex-col items-center justify-center p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <CategoryIcon category={category} />
        <span className="mt-2 text-xs font-medium text-slate-500 line-clamp-2 max-w-[160px]">
          {title || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
