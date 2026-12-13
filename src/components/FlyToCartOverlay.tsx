import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  NCE_FLY_TO_CART_EVENT,
  notifyCartLanded,
  type FlyToCartPayload,
} from '../utils/flyToCart';
import { ProductImage } from './ProductImage';

const THUMB_SIZE = 72;

export const FlyToCartOverlay: React.FC = () => {
  const [flights, setFlights] = useState<FlyToCartPayload[]>([]);

  useEffect(() => {
    const handleLaunch = (event: Event) => {
      const detail = (event as CustomEvent<FlyToCartPayload>).detail;
      if (!detail) return;
      setFlights((prev) => [...prev.slice(-6), detail]);
    };

    window.addEventListener(NCE_FLY_TO_CART_EVENT, handleLaunch);
    return () => window.removeEventListener(NCE_FLY_TO_CART_EVENT, handleLaunch);
  }, []);

  const handleComplete = useCallback((flightId: string) => {
    setFlights((prev) => prev.filter((item) => item.id !== flightId));
    notifyCartLanded();
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[120] overflow-hidden"
    >
      <AnimatePresence>
        {flights.map((flight) => {
          const dx = flight.endX - flight.startX;
          const dy = flight.endY - flight.startY;
          const arcLift = Math.min(-75, dy * 0.35 - 70);
          const duration = 0.62;

          return (
            <motion.div
              key={flight.id}
              style={{
                position: 'fixed',
                left: flight.startX - THUMB_SIZE / 2,
                top: flight.startY - THUMB_SIZE / 2,
                width: THUMB_SIZE,
                height: THUMB_SIZE,
              }}
              initial={{ x: 0, opacity: 1 }}
              animate={{
                x: dx,
                opacity: [1, 1, 0.92, 0.15],
              }}
              transition={{
                x: { duration, ease: [0.22, 0.9, 0.35, 1] },
                opacity: { duration, times: [0, 0.65, 0.9, 1], ease: 'easeIn' },
              }}
              onAnimationComplete={() => handleComplete(flight.id)}
            >
              <motion.div
                className="w-full h-full"
                initial={{ y: 0, scale: 0.95, rotate: -4 }}
                animate={{
                  y: [0, arcLift, dy],
                  scale: [0.95, 1.14, 0.28],
                  rotate: [-4, 6, 14],
                }}
                transition={{
                  y: {
                    duration,
                    times: [0, 0.34, 1],
                    ease: ['easeOut', 'easeIn'],
                  },
                  scale: {
                    duration,
                    times: [0, 0.26, 1],
                    ease: ['easeOut', 'easeIn'],
                  },
                  rotate: {
                    duration,
                    ease: 'easeInOut',
                  },
                }}
              >
                <div className="relative w-full h-full rounded-2xl bg-white p-1 shadow-[0_14px_32px_rgba(252,128,25,0.4)] ring-2 ring-[#FC8019] overflow-hidden">
                  <ProductImage
                    src={flight.imageSrc}
                    alt={flight.title}
                    category={flight.category}
                    title={flight.title}
                    className="w-full h-full object-cover rounded-xl"
                  />
                  <span className="absolute -top-0.5 -right-0.5 px-1.5 py-0.5 rounded-bl-lg bg-[#15803D] text-white font-mono text-[10px] font-extrabold shadow-xs">
                    +1
                  </span>
                </div>
              </motion.div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
