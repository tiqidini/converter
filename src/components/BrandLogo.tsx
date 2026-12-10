import React from 'react';

interface BrandLogoProps {
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-8 h-8' }) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        className="fill-slate-900 dark:fill-slate-800 stroke-slate-800 dark:stroke-slate-700"
        strokeWidth="1.5"
      />
      <circle
        cx="32"
        cy="32"
        r="21"
        className="stroke-slate-400/35"
        strokeWidth="1.25"
      />
      <line x1="10" y1="32" x2="54" y2="32" className="stroke-slate-400/30" strokeWidth="1" />
      <line x1="32" y1="10" x2="32" y2="54" className="stroke-slate-400/30" strokeWidth="1" />
      <line x1="32" y1="9" x2="32" y2="13.5" className="stroke-slate-200/80" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="32" y1="50.5" x2="32" y2="55" className="stroke-slate-200/80" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M11 32H17C19.5 32 20.5 20 23.5 20C26.5 20 27.5 44 30.5 44C33.5 44 35 16 38.5 16C41.8 16 42.5 37 45.2 37C47.2 37 48 32 50 32H53"
        className="stroke-sky-400"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="38.5"
        cy="16"
        r="2.6"
        className="fill-white stroke-blue-600"
        strokeWidth="1.3"
      />
    </svg>
  );
};
