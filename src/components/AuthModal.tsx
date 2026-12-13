import React, { useState } from 'react';
import { Loader2, ShieldCheck, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export const AuthModal: React.FC = () => {
  const { showAuthModal, setShowAuthModal, signInWithGoogle } = useStore();
  const [signingIn, setSigningIn] = useState(false);

  if (!showAuthModal) return null;

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !signingIn) setShowAuthModal(false);
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60"
    >
      <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-zinc-200">
        <div className="bg-zinc-900 text-white p-6 relative">
          <button
            type="button"
            disabled={signingIn}
            onClick={() => setShowAuthModal(false)}
            aria-label="Close sign in dialog"
            className="absolute top-4 right-4 p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
          <p className="text-xs font-bold uppercase tracking-widest text-[#FC8019]">
            NCE CART Express Account
          </p>
          <h2 className="font-display text-2xl font-extrabold mt-1">
            Sign in with Google
          </h2>
          <p className="text-sm text-zinc-300 mt-1.5">
            Sign in quickly with Google, then add your mobile number &amp; delivery address for 15–30 min doorstep delivery.
          </p>
        </div>

        <div className="p-6 space-y-5">
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleGoogleSignIn()}
            className="w-full h-12 px-4 bg-white border border-zinc-300 hover:border-[#FC8019] hover:bg-orange-50/40 disabled:opacity-70 text-zinc-900 font-bold text-sm rounded-xl flex items-center justify-center gap-3 shadow-xs transition-colors cursor-pointer"
          >
            {signingIn ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-[#FC8019]" />
                Signing you in...
              </>
            ) : (
              <>
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                  />
                </svg>
                Sign in with Google
              </>
            )}
          </button>

          <div className="bg-[#F8F8F8] border border-zinc-200/80 rounded-xl p-3.5 space-y-1.5 text-xs text-zinc-600">
            <p className="font-bold text-zinc-900">Quick 2-Step Setup:</p>
            <p>1. Verify instantly with your Google account</p>
            <p>2. Complete mobile number, landmark &amp; rider instructions</p>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-zinc-500">
            <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
            <span>
              Your phone number, delivery addresses, and orders remain private and encrypted with Firebase Authentication.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
