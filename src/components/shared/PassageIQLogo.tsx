import React, { useId } from 'react';
import { cn } from '@/src/utils/cn';

/**
 * Unique PassageIQ P-shaped logo mark incorporating a folded-corner document symbol
 * inside the counter, with an optional orbital sweep and subtle sparkle stars for the hero.
 */
export function PassageIQMark({
  size = 32,
  orbital = false,
  className,
}: {
  size?: number;
  orbital?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const gradMain = `piq-main-${uid}`;
  const gradStem = `piq-stem-${uid}`;
  const gradOrbit = `piq-orbit-${uid}`;
  const gradTop = `piq-top-${uid}`;

  if (orbital) {
    return (
      <div
        className={cn('relative inline-flex items-center justify-center select-none', className)}
        style={{ width: size, height: size }}
      >
        {/* Soft ambient violet halo behind logo */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(101,56,232,0.18)_0%,rgba(143,117,255,0.08)_45%,rgba(250,249,255,0)_72%)] blur-xl scale-150 pointer-events-none"
        />
        <svg
          width={size}
          height={size}
          viewBox="0 0 180 140"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="PassageIQ"
          className="relative z-10 overflow-visible"
        >
          <defs>
            <linearGradient id={gradMain} x1="48" y1="16" x2="128" y2="124" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8C62FF" />
              <stop offset="48%" stopColor="#6538E8" />
              <stop offset="100%" stopColor="#4938C8" />
            </linearGradient>
            <linearGradient id={gradStem} x1="56" y1="14" x2="72" y2="128" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="35%" stopColor="#6538E8" />
              <stop offset="100%" stopColor="#4938C8" />
            </linearGradient>
            <linearGradient id={gradTop} x1="56" y1="14" x2="118" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.85" />
              <stop offset="55%" stopColor="#8B5CF6" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#6538E8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={gradOrbit} x1="22" y1="98" x2="160" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6538E8" stopOpacity="0.85" />
              <stop offset="52%" stopColor="#8F75FF" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.7" />
            </linearGradient>
          </defs>

          {/* Back arc of the orbital ring */}
          <path
            d="M28 96C20 76 62 46 112 36C146 29 160 36 156 49"
            stroke={`url(#${gradOrbit})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
            opacity="0.7"
          />

          {/* Main italic P-shaped ribbon */}
          <g transform="skewX(-7) translate(8, 0)">
            <path
              d="M52 16H95C118 16 132 30 132 51.5C132 73 118 88 94 88H76L72 119C71.6 122 69 124 66 124H53.5C50 124 47.4 120.8 48 117.3L57 44H49C46 44 43.8 41.3 44.3 38.3L47.1 20.8C47.6 18 49.6 16 52 16Z"
              fill={`url(#${gradMain})`}
            />
            {/* Soft blue-violet top sweep highlight */}
            <path
              d="M52 16H95C118 16 132 30 132 51.5C132 56 131.2 60 129.8 64C126 42 111 33 88 33H58L57 44H49C46 44 43.8 41.3 44.3 38.3L47.1 20.8C47.6 18 49.6 16 52 16Z"
              fill={`url(#${gradTop})`}
            />
            {/* Subtle left stem edge accent */}
            <path
              d="M57 44L48 117.3C47.4 120.8 50 124 53.5 124H63L71 44H57Z"
              fill={`url(#${gradStem})`}
              opacity="0.5"
            />
            {/* Crisp white folded-corner document nestled inside the P counter */}
            <g transform="translate(76, 33)">
              <path
                d="M4 0H21.5L33 11.5V35C33 37.2 31.2 39 29 39H4C1.8 39 0 37.2 0 35V4C0 1.8 1.8 0 4 0Z"
                fill="#FFFFFF"
                filter="drop-shadow(0 4px 10px rgba(73, 56, 200, 0.25))"
              />
              {/* Folded corner flap */}
              <path d="M21 0V9.5C21 10.9 22.1 12 23.5 12H33L21 0Z" fill="#B6A5FA" />
              {/* Text lines on page */}
              <rect x="6" y="13" width="11" height="3.2" rx="1.6" fill="#6538E8" />
              <rect x="6" y="19.5" width="20" height="3.2" rx="1.6" fill="#7D5CF0" opacity="0.88" />
              <rect x="6" y="26" width="15" height="3.2" rx="1.6" fill="#A590F6" opacity="0.8" />
            </g>
          </g>

          {/* Front lower sweep of the orbital ring */}
          <path
            d="M156 49C162 67 125 94 74 103C44 108 26 104 28 96"
            stroke={`url(#${gradOrbit})`}
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M118 82C102 92 84 99 66 103"
            stroke="#FFFFFF"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.7"
          />

          {/* Sparkle stars top-right */}
          <path
            d="M137 16L139.6 24.4L148 27L139.6 29.6L137 38L134.4 29.6L126 27L134.4 24.4L137 16Z"
            fill="#8F75FF"
          />
          <path
            d="M154 7L155.3 11.2L159.5 12.5L155.3 13.8L154 18L152.7 13.8L148.5 12.5L152.7 11.2L154 7Z"
            fill="#6538E8"
            opacity="0.8"
          />
        </svg>
      </div>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="PassageIQ"
      className={cn('shrink-0', className)}
    >
      <defs>
        <linearGradient id={gradMain} x1="4" y1="3" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8C62FF" />
          <stop offset="50%" stopColor="#6538E8" />
          <stop offset="100%" stopColor="#4938C8" />
        </linearGradient>
      </defs>
      <g transform="skewX(-6) translate(2, 0)">
        <path
          d="M7 4H22.5C30.8 4 36 9 36 16.5C36 24 30.8 29.5 22 29.5H15.5L14 36.2C13.8 37.3 12.8 38 11.7 38H7.8C6.6 38 5.7 36.9 5.9 35.7L9 14H6.2C5.2 14 4.4 13.1 4.6 12.1L5.6 5.4C5.8 4.6 6.3 4 7 4Z"
          fill={`url(#${gradMain})`}
        />
        <g transform="translate(15.5, 9.5)">
          <path
            d="M1.8 0H8.4L13 4.6V13.4C13 14.3 12.3 15 11.4 15H1.8C0.9 15 0.2 14.3 0.2 13.4V1.6C0.2 0.7 0.9 0 1.8 0Z"
            fill="#FFFFFF"
          />
          <path d="M8.2 0V3.8C8.2 4.4 8.7 4.9 9.3 4.9H13L8.2 0Z" fill="#C4B5FD" />
          <rect x="2.6" y="5.6" width="5" height="1.4" rx="0.7" fill="#6538E8" />
          <rect x="2.6" y="8.2" width="7.8" height="1.4" rx="0.7" fill="#7D5CF0" />
          <rect x="2.6" y="10.8" width="6" height="1.4" rx="0.7" fill="#A590F6" />
        </g>
      </g>
      <path d="M35.5 3.5L36.5 6.3L39.3 7.3L36.5 8.3L35.5 11.1L34.5 8.3L31.7 7.3L34.5 6.3L35.5 3.5Z" fill="#6538E8" />
    </svg>
  );
}

/**
 * Full PassageIQ brand lockup: standalone P-document mark + wordmark.
 */
export function PassageIQLogo({
  markSize = 28,
  textClassName,
  className,
}: {
  markSize?: number;
  textClassName?: string;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2 shrink-0 select-none', className)}>
      <PassageIQMark size={markSize} />
      <span
        className={cn(
          'font-display font-bold tracking-tight text-[#171735] whitespace-nowrap leading-none',
          textClassName ?? 'text-[17px]'
        )}
      >
        Passage<span className="text-[#6538E8]">IQ</span>
      </span>
    </span>
  );
}
