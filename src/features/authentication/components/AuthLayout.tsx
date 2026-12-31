import React from 'react';
import { PassageIQLogo } from '@/src/components/shared/PassageIQLogo';

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#FAF9FF] flex flex-col justify-between px-4 py-8 sm:px-6 relative overflow-hidden">
      {/* Subtle soft lavender ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-[380px] w-[680px] rounded-full bg-[radial-gradient(circle,rgba(101,56,232,0.10)_0%,rgba(241,237,255,0.08)_50%,transparent_75%)] blur-2xl"
      />

      {/* Subtle top brand mark */}
      <div className="relative z-10 w-full max-w-md mx-auto flex items-center justify-center pt-2">
        <PassageIQLogo markSize={32} textClassName="text-[20px]" />
      </div>

      {/* Centered auth card */}
      <main className="relative z-10 w-full max-w-[420px] mx-auto my-8">
        <div className="text-center mb-7">
          <h1 className="text-2xl font-bold text-[#171735] tracking-tight">
            {title}
          </h1>
          <p className="text-sm text-[#74748C] mt-2 leading-relaxed">
            {subtitle}
          </p>
        </div>

        <div className="bg-white/95 backdrop-blur-sm border border-[#E6E1F8] rounded-2xl p-6 sm:p-8 shadow-[0_14px_44px_rgba(101,56,232,0.07)]">
          {children}
        </div>

        {footer && <div className="mt-6 text-center">{footer}</div>}
      </main>

      <footer className="relative z-10 w-full max-w-md mx-auto text-center pb-2">
        <p className="text-[11px] text-[#74748C]">
          PassageIQ · Verified page-level citation intelligence
        </p>
      </footer>
    </div>
  );
}
