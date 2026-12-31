import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { useAuth } from '@/src/services/auth/AuthContext';

export function LoginForm() {
  const navigate = useNavigate();
  const { signInWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      toast.success('Signed in to PassageIQ.');
      navigate('/', { replace: true });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup was blocked by your browser. Allow popups for this site and retry.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {authError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{authError}</span>
        </div>
      )}

      <Button
        type="button"
        size="lg"
        className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium flex items-center justify-center gap-2.5"
        loading={loading}
        onClick={handleGoogleLogin}
      >
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.27-2.09 3.58-5.17 3.58-8.84z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3.01c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.1-6.7-4.93H1.29v3.1A12 12 0 0 0 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.3 14.31A7.2 7.2 0 0 1 4.92 12c0-.8.14-1.58.38-2.31v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.41l4.01-3.1z"
          />
          <path
            fill="#EA4335"
            d="M12 4.76c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.59l4.01 3.1C6.24 6.86 8.88 4.76 12 4.76z"
          />
        </svg>
        <span>Continue with Google</span>
      </Button>

      <div className="rounded-lg border border-slate-200/90 bg-slate-50/80 px-3.5 py-3 flex items-start gap-2.5 text-[11px] text-slate-600 leading-relaxed">
        <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
        <span>
          Your documents, vector embeddings, and conversations are isolated to your verified Google account inside Cloud Firestore.
        </span>
      </div>
    </div>
  );
}
