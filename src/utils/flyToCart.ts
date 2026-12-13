export const NCE_FLY_TO_CART_EVENT = 'nce-fly-to-cart';
export const NCE_CART_LANDED_EVENT = 'nce-cart-landed';

export interface FlyToCartInput {
  sourceEl: HTMLElement | null;
  imageSrc?: string;
  title: string;
  category?: string;
}

export interface FlyToCartPayload {
  id: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  imageSrc?: string;
  title: string;
  category?: string;
}

export function notifyCartLanded(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(NCE_CART_LANDED_EVENT));
}

export function triggerFlyToCart(input: FlyToCartInput): void {
  if (typeof window === 'undefined') return;

  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    notifyCartLanded();
    return;
  }

  const navbarCartEl = document.getElementById('nce-navbar-cart-btn');
  const bottomCartEl = document.getElementById('nce-bottom-cart-btn');
  const navbarRect = navbarCartEl?.getBoundingClientRect();
  const bottomRect = bottomCartEl?.getBoundingClientRect();

  const targetRect =
    navbarRect && navbarRect.width > 0 && navbarRect.height > 0
      ? navbarRect
      : bottomRect && bottomRect.width > 0 && bottomRect.height > 0
        ? bottomRect
        : null;

  if (!targetRect) {
    notifyCartLanded();
    return;
  }

  const endX = targetRect.left + targetRect.width / 2;
  const endY = targetRect.top + targetRect.height / 2;

  let startX = window.innerWidth / 2;
  let startY = window.innerHeight / 2;

  if (input.sourceEl) {
    const sourceRect = input.sourceEl.getBoundingClientRect();
    if (sourceRect.width > 0 && sourceRect.height > 0) {
      startX = sourceRect.left + sourceRect.width / 2;
      startY = sourceRect.top + sourceRect.height / 2;
    }
  }

  const payload: FlyToCartPayload = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    startX,
    startY,
    endX,
    endY,
    imageSrc: input.imageSrc,
    title: input.title,
    category: input.category,
  };

  window.dispatchEvent(new CustomEvent<FlyToCartPayload>(NCE_FLY_TO_CART_EVENT, { detail: payload }));
}
