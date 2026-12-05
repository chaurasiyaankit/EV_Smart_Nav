import React from 'react';

export const Logo: React.FC<{ className?: string }> = ({ className = "w-10 h-10" }) => {
  return (
    <div className={`${className} flex items-center justify-center bg-white rounded-xl p-1 shadow-[0_4px_20px_rgba(255,255,255,0.15)]`}>
      <svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
        <defs>
          <mask id="componentLogoMask">
            <rect x="0" y="0" width="200" height="200" fill="white" />
            <rect x="5" y="82" width="190" height="40" fill="black" />
            <rect x="5" y="10" width="75" height="55" fill="black" />
          </mask>
        </defs>
        <circle cx="110" cy="100" r="70" stroke="black" strokeWidth="6" mask="url(#componentLogoMask)" />
        <text x="22" y="65" fill="black" fontFamily="Georgia, serif" fontSize="58" fontWeight="bold">E</text>
        <text x="65" y="55" fill="black" fontFamily="Georgia, serif" fontSize="28">v</text>
        <text x="8" y="112" fill="black" fontFamily="Georgia, serif" fontWeight="bold">
          <tspan fontSize="32">S</tspan>
          <tspan fontSize="24">MART</tspan>
          <tspan fontSize="24"> </tspan>
          <tspan fontSize="32">N</tspan>
          <tspan fontSize="24">AV</tspan>
        </text>
      </svg>
    </div>
  );
};

