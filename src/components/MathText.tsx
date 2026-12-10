import React from 'react';
import { parseMathTokens } from '../utils/mathFormat';

interface MathTextProps {
  text: string;
  className?: string;
}

/**
 * Renders mathematical & metrology notation (subscripts like u_c, t_r, U_СКЗ, G_диполь,
 * exponents like 10^(x), D^2, and scientific notation like 1,000e-6 -> 1,000 × 10⁻⁶)
 * using crisp HTML <sub> and <sup> elements with stable line-height.
 */
export const MathText: React.FC<MathTextProps> = ({ text, className }) => {
  const tokens = parseMathTokens(text);

  const rendered = tokens.map((token, idx) => {
    if (token.type === 'sub') {
      return (
        <sub
          key={idx}
          className="text-[0.73em] leading-none align-baseline relative top-[0.22em] font-normal tracking-normal"
        >
          {token.content}
        </sub>
      );
    }
    if (token.type === 'sup') {
      return (
        <sup
          key={idx}
          className="text-[0.73em] leading-none align-baseline relative -top-[0.42em] font-normal tracking-normal"
        >
          {token.content}
        </sup>
      );
    }
    return <React.Fragment key={idx}>{token.content}</React.Fragment>;
  });

  if (className) {
    return <span className={className}>{rendered}</span>;
  }

  return <>{rendered}</>;
};
