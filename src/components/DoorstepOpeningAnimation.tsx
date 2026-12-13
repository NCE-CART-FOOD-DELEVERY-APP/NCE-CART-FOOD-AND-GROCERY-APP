import React, { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext';

export const DoorstepOpeningAnimation: React.FC = () => {
  const { showLoginWelcome } = useStore();
  const [visible, setVisible] = useState(true);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (showLoginWelcome) {
      setVisible(false);
      return;
    }

    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, 2850);

    return () => {
      window.clearTimeout(exitTimer);
    };
  }, [visible, showLoginWelcome]);

  useEffect(() => {
    if (!exiting) return;
    const unmountTimer = window.setTimeout(() => {
      setVisible(false);
    }, 360);
    return () => window.clearTimeout(unmountTimer);
  }, [exiting]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#141417] text-white overflow-hidden select-none pointer-events-none transition-[opacity,transform] duration-350 ease-out no-print ${
        exiting ? 'opacity-0 scale-[1.04]' : 'opacity-100 scale-100'
      }`}
    >
      {/* Ambient Warm Dusk Glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_48%,rgba(252,128,25,0.18)_0%,rgba(20,20,23,0)_65%)]" />

      <div className="relative z-10 w-full max-w-2xl mx-auto px-4 sm:px-8 flex flex-col items-center">
        {/* 1. NCE CART Logo Reveal */}
        <div className="flex flex-col items-center text-center mb-3 sm:mb-5">
          <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl bg-[#FC8019] text-white shadow-[0_16px_48px_rgba(252,128,25,0.38)] flex items-center justify-center overflow-hidden animate-nce-logo-badge">
            <span className="absolute inset-y-0 w-8 bg-white/45 blur-[1px] animate-nce-logo-sheen" />
            <svg
              viewBox="0 0 24 24"
              className="w-8 h-8 sm:w-10 sm:h-10 relative z-10"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 6h15l-1.5 9h-12z" className="animate-nce-cart-draw" />
              <path d="M6 6L4.5 3H2" className="animate-nce-cart-draw" />
              <circle cx="9.5" cy="19.5" r="1.5" fill="currentColor" stroke="none" />
              <circle cx="17.5" cy="19.5" r="1.5" fill="currentColor" stroke="none" />
            </svg>
          </div>

          <div className="mt-4 font-display text-4xl sm:text-5xl font-extrabold tracking-tight flex items-center justify-center gap-2.5 leading-none">
            <span className="text-white animate-nce-wordmark-left">NCE</span>
            <span className="text-[#FC8019] animate-nce-wordmark-right">CART</span>
          </div>

          <span className="mt-2.5 h-0.5 w-24 rounded-full bg-gradient-to-r from-white/75 via-[#FC8019] to-emerald-400 animate-nce-logo-bar" />

          <p className="mt-2.5 text-xs sm:text-sm font-medium text-zinc-400 animate-nce-rise-3">
            Freshness Delivered to Your Doorstep
          </p>
        </div>

        {/* 2. Seamless Rider-at-Doorstep Intro Scene */}
        <svg
          viewBox="0 0 560 205"
          className="w-full h-auto block overflow-visible"
        >
          <defs>
            <radialGradient id="nceIntroPorchGlow" cx="50%" cy="40%" r="55%">
              <stop offset="0%" stopColor="#FC8019" stopOpacity="0.45" />
              <stop offset="65%" stopColor="#FDBA74" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#141417" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="nceIntroHeadlight" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="nceIntroHallway" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FDBA74" stopOpacity="0.54" />
              <stop offset="100%" stopColor="#FC8019" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="nceIntroRoadFade" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#141417" stopOpacity="0" />
              <stop offset="15%" stopColor="#3F3F46" stopOpacity="1" />
              <stop offset="85%" stopColor="#3F3F46" stopOpacity="1" />
              <stop offset="100%" stopColor="#141417" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Distant Subtle City Silhouettes */}
          <rect x="44" y="88" width="42" height="84" rx="4" fill="#1F1F25" opacity="0.7" />
          <rect x="98" y="64" width="52" height="108" rx="4" fill="#1F1F25" opacity="0.55" />
          <rect x="162" y="102" width="46" height="70" rx="4" fill="#1F1F25" opacity="0.6" />

          {/* Porch Lamp Atmospheric Glow */}
          <circle cx="430" cy="70" r="102" fill="url(#nceIntroPorchGlow)" />

          {/* Street Ground Line Fading Smoothly Left & Right */}
          <line x1="0" y1="172" x2="560" y2="172" stroke="url(#nceIntroRoadFade)" strokeWidth="2" />
          <line
            x1="40"
            y1="188"
            x2="340"
            y2="188"
            stroke="#3F3F46"
            strokeWidth="2"
            strokeDasharray="16 14"
            strokeLinecap="round"
          />

          {/* Home Facade & Doorstep */}
          <g>
            <path d="M 350 44 L 512 44 L 502 56 L 342 56 Z" fill="#3F3F46" />
            <rect x="360" y="56" width="146" height="116" rx="2" fill="#232329" />
            <rect x="360" y="56" width="4" height="116" fill="#3F3F46" />

            {/* Porch Lantern */}
            <rect x="427" y="56" width="10" height="5" rx="1.5" fill="#52525B" />
            <rect x="425" y="61" width="14" height="12" rx="3" fill="#FDBA74" />

            {/* Front Door & Window */}
            <rect x="398" y="80" width="66" height="90" rx="4" fill="#09090B" />
            <rect x="403" y="84" width="56" height="86" rx="2" fill="#9A3412" />
            <rect x="414" y="94" width="34" height="22" rx="2" fill="#FDE68A" opacity="0.86" />
            <rect x="414" y="126" width="34" height="30" rx="2" fill="#7C2D12" />
            <circle cx="410" cy="130" r="3" fill="#FBBF24" />

            {/* Warm Interior Light Spill */}
            <polygon
              points="403,86 320,172 403,172"
              fill="url(#nceIntroHallway)"
              className="animate-nce-door-glow"
            />

            {/* Doorbell Chime + Ripples */}
            <rect x="380" y="116" width="9" height="14" rx="3" fill="#3F3F46" />
            <circle cx="384.5" cy="123" r="2.5" fill="#FC8019" />
            <circle
              cx="384.5"
              cy="123"
              r="11"
              fill="none"
              stroke="#FC8019"
              strokeWidth="2"
              className="animate-nce-bell-ripple"
            />

            {/* Porch Step & Welcome Mat */}
            <rect x="340" y="168" width="174" height="5" rx="2" fill="#52525B" />
            <rect x="350" y="164" width="46" height="4" rx="1.5" fill="#FC8019" />
          </g>

          {/* Parcel Bag Placed at Doorstep */}
          <g className="animate-nce-bag-drop">
            <path
              d="M 367 133 Q 364 126 368 120"
              fill="none"
              stroke="#FDBA74"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="animate-nce-steam"
            />
            <path
              d="M 377 132 Q 380 125 376 119"
              fill="none"
              stroke="#FDBA74"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="animate-nce-steam"
            />
            <path
              d="M 366 140 C 366 133, 380 133, 380 140"
              fill="none"
              stroke="#FDBA74"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <rect x="359" y="140" width="28" height="24" rx="3.5" fill="#F97316" />
            <rect x="362" y="145" width="22" height="14" rx="2" fill="#FFFFFF" opacity="0.94" />
            <path
              d="M 368 152 L 372 155.5 L 379 148.5"
              fill="none"
              stroke="#15803D"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Delivery Rider Riding Scooter to Doorstep */}
          <g className="animate-nce-rider-arrive">
            <ellipse cx="250" cy="173" rx="64" ry="5" fill="#000000" opacity="0.45" />
            <polygon points="302,133 370,122 370,152 302,138" fill="url(#nceIntroHeadlight)" />

            {/* Insulated NCE Box */}
            <rect x="182" y="96" width="38" height="32" rx="5" fill="#FC8019" />
            <rect x="185" y="100" width="32" height="6" rx="2" fill="#EA580C" />
            <text
              x="201"
              y="119"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="9"
              fontWeight="800"
              fontFamily="Outfit, sans-serif"
            >
              NCE
            </text>

            {/* Scooter Chassis */}
            <path
              d="M 194 146 L 224 146 L 250 156 L 282 156 L 300 136 L 286 122 L 274 144 L 230 144 L 216 130 L 194 134 Z"
              fill="#E4E4E7"
            />
            <path d="M 222 126 Q 240 124 252 130 L 220 132 Z" fill="#27272A" />
            <path
              d="M 284 124 L 280 108 L 290 108"
              fill="none"
              stroke="#D4D4D8"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="299" cy="134" r="4.5" fill="#FDE68A" />

            {/* Rider */}
            <path
              d="M 236 126 L 252 134 L 254 152 L 242 152 L 240 138 L 230 134 Z"
              fill="#3F3F46"
            />
            <path d="M 232 102 Q 248 100 258 116 L 248 130 L 228 128 Z" fill="#FC8019" />
            <path
              d="M 248 110 L 268 114 L 281 110"
              fill="none"
              stroke="#FDBA74"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="250" cy="89" r="12.5" fill="#FFFFFF" />
            <path d="M 238 88 A 12.5 12.5 0 0 1 262 88 Z" fill="#FC8019" />
            <rect x="252" y="85" width="11" height="7" rx="3" fill="#18181B" />

            {/* Rear Wheel */}
            <g className="animate-nce-wheel">
              <circle cx="210" cy="156" r="15" fill="#09090B" stroke="#52525B" strokeWidth="3" />
              <circle cx="210" cy="156" r="5" fill="#D4D4D8" />
              <line x1="210" y1="144" x2="210" y2="168" stroke="#71717A" strokeWidth="2" />
              <line x1="198" y1="156" x2="222" y2="156" stroke="#71717A" strokeWidth="2" />
            </g>

            {/* Front Wheel */}
            <g className="animate-nce-wheel">
              <circle cx="292" cy="156" r="15" fill="#09090B" stroke="#52525B" strokeWidth="3" />
              <circle cx="292" cy="156" r="5" fill="#D4D4D8" />
              <line x1="292" y1="144" x2="292" y2="168" stroke="#71717A" strokeWidth="2" />
              <line x1="280" y1="156" x2="304" y2="156" stroke="#71717A" strokeWidth="2" />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
};
