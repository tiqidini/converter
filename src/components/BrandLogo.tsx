import React, { useState } from 'react';
import logoImg from '../assets/images/metrolog_pro_logo_1796899111049.jpg';

interface BrandLogoProps {
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-9 h-9' }) => {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <circle cx="32" cy="32" r="30" className="fill-slate-900 stroke-slate-700" strokeWidth="1.5" />
        <circle cx="32" cy="32" r="21" className="stroke-slate-400/40" strokeWidth="1.25" />
        <line x1="10" y1="32" x2="54" y2="32" className="stroke-slate-400/35" strokeWidth="1" />
        <line x1="32" y1="10" x2="32" y2="54" className="stroke-slate-400/35" strokeWidth="1" />
        <path
          d="M14 32C17 18 21 18 24 32C27 46 31 46 34 32C37 18 41 18 44 32C47 46 50 42 52 32"
          className="stroke-sky-400"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="39" cy="21" r="2.8" className="fill-white stroke-sky-400" strokeWidth="1.2" />
      </svg>
    );
  }

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden bg-[#0D1628] ring-1 ring-slate-900/15 dark:ring-white/15 shadow-sm ${className}`}
    >
      <img
        src={logoImg}
        alt="Метролог Про"
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="w-full h-full object-cover scale-[1.02] select-none pointer-events-none"
      />
    </span>
  );
};
