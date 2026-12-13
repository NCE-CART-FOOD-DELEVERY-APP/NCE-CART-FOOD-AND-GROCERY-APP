import React, { useEffect } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

const BURST_PARTICLES: { tx: string; ty: string; rot: string; color: string; size: string }[] = [
  { tx: '-74px', ty: '-44px', rot: '-25deg', color: '#FC8019', size: 'w-2.5 h-2.5 rounded-sm' },
  { tx: '76px', ty: '-42px', rot: '32deg', color: '#34D399', size: 'w-2.5 h-2.5 rounded-full' },
  { tx: '-92px', ty: '10px', rot: '45deg', color: '#FBBF24', size: 'w-2 h-2 rounded-full' },
  { tx: '92px', ty: '14px', rot: '-35deg', color: '#FC8019', size: 'w-2 h-2 rounded-sm' },
  { tx: '-54px', ty: '-72px', rot: '18deg', color: '#FDE68A', size: 'w-2 h-2 rounded-full' },
  { tx: '58px', ty: '-70px', rot: '-22deg', color: '#FB923C', size: 'w-2 h-2 rounded-sm' },
  { tx: '-64px', ty: '48px', rot: '28deg', color: '#6EE7B7', size: 'w-2 h-2 rounded-full' },
  { tx: '66px', ty: '46px', rot: '-18deg', color: '#FBBF24', size: 'w-2.5 h-2.5 rounded-sm' },
];

export const LoginWelcomeOverlay: React.FC = () => {
  const {
    user,
    userProfile,
    deliveryLocation,
    needsProfileCompletion,
    showLoginWelcome,
    dismissLoginWelcome,
  } = useStore();

  useEffect(() => {
    if (!showLoginWelcome) return;
    const timer = setTimeout(() => {
      dismissLoginWelcome();
    }, 3600);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissLoginWelcome();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [showLoginWelcome, dismissLoginWelcome]);

  if (!showLoginWelcome || !user) return null;

  const fullName = userProfile?.displayName || user.displayName || 'Foodie';
  const firstName = fullName.trim().split(/\s+/)[0] || 'Foodie';
  const initial = firstName.charAt(0).toUpperCase();
  const isReturning = Boolean(userProfile?.profileCompleted);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nce-welcome-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismissLoginWelcome();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/65 backdrop-blur-xs animate-nce-fade no-print"
    >
      <div className="relative bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-zinc-200 animate-nce-welcome-card">
        {/* Top Dark Celebration Stage */}
        <div className="relative bg-zinc-900 px-6 pt-8 pb-7 flex flex-col items-center justify-center overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(252,128,25,0.28)_0%,rgba(24,24,27,0)_68%)] pointer-events-none"
          />

          <button
            type="button"
            onClick={dismissLoginWelcome}
            aria-label="Close welcome message"
            className="absolute top-4 right-4 p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer z-10"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Animated Avatar + Ring + Burst */}
          <div className="relative w-24 h-24 flex items-center justify-center">
            {BURST_PARTICLES.map((p, idx) => (
              <span
                key={idx}
                aria-hidden="true"
                style={
                  {
                    backgroundColor: p.color,
                    '--tx': p.tx,
                    '--ty': p.ty,
                    '--rot': p.rot,
                  } as React.CSSProperties
                }
                className={`absolute ${p.size} animate-nce-burst pointer-events-none`}
              />
            ))}

            <svg
              viewBox="0 0 100 100"
              className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
              aria-hidden="true"
            >
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="4"
              />
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                stroke="#FC8019"
                strokeWidth="4"
                strokeLinecap="round"
                className="animate-nce-ring"
              />
            </svg>

            <div className="w-[74px] h-[74px] rounded-full overflow-hidden bg-[#FC8019] text-white flex items-center justify-center shadow-lg animate-nce-avatar">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display text-2xl font-extrabold">{initial}</span>
              )}
            </div>

            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 right-0.5 w-7 h-7 rounded-full bg-[#15803D] border-2 border-zinc-900 text-white flex items-center justify-center shadow-md animate-nce-check"
            >
              <Check className="w-4 h-4 stroke-[3]" />
            </span>
          </div>
        </div>

        {/* Welcome Body */}
        <div className="px-6 pt-6 pb-6 text-center space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#FC8019] animate-nce-rise-1">
              NCE CART · Signed in successfully
            </p>
            <h2
              id="nce-welcome-heading"
              className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-zinc-900 leading-tight [text-wrap:balance] animate-nce-rise-2"
            >
              {isReturning ? `Welcome back, ${firstName}!` : `Welcome to NCE CART, ${firstName}!`}
            </h2>
            <p className="text-sm text-zinc-600 leading-relaxed animate-nce-rise-2">
              {isReturning
                ? `Great to see you again. Fresh meals and daily essentials in ${deliveryLocation.city} are ready for you.`
                : `Your account is ready for fresh hot meals and express grocery delivery across ${deliveryLocation.city}.`}
            </p>
          </div>

          <div className="grid grid-cols-3 divide-x divide-zinc-200 border-y border-zinc-100 py-3 text-center animate-nce-rise-3">
            <div className="px-2">
              <p className="text-xs font-bold text-zinc-900 tabular-nums">
                {deliveryLocation.estimatedMinutes} Mins
              </p>
              <p className="text-[11px] text-zinc-500">Express ETA</p>
            </div>
            <div className="px-2">
              <p className="font-mono text-xs font-bold text-[#FC8019]">NCE10</p>
              <p className="text-[11px] text-zinc-500">10% Off Orders</p>
            </div>
            <div className="px-2">
              <p className="text-xs font-bold text-[#15803D]">FSSAI</p>
              <p className="text-[11px] text-zinc-500">Fresh Kitchens</p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissLoginWelcome}
            className="w-full h-11 px-5 bg-[#FC8019] hover:bg-[#E86F0C] text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer animate-nce-rise-3"
          >
            <span>{needsProfileCompletion ? 'Continue to Quick Setup' : 'Start Exploring Menu'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Subtle Auto-Dismiss Progress Strip */}
        <div className="h-1 w-full bg-zinc-100 overflow-hidden">
          <div className="h-full w-full bg-[#FC8019] animate-nce-countdown" />
        </div>
      </div>
    </div>
  );
};
