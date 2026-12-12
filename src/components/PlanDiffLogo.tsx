import React from 'react';

interface PlanDiffLogoProps {
  className?: string;
}

export const PlanDiffLogo: React.FC<PlanDiffLogoProps> = ({ className = 'w-8 h-8' }) => {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Navy rounded square base */}
      <rect x="1" y="1" width="38" height="38" rx="9" fill="#0F2847" />
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="8.5"
        stroke="#2B5288"
        strokeOpacity="0.65"
      />

      {/* Diagonal / triangular MPP accent in upper-left */}
      <path d="M4 10C4 6.68629 6.68629 4 10 4H26L4 26V10Z" fill="#1D4ED8" fillOpacity="0.85" />

      {/* MPP label in upper-left triangle */}
      <text
        x="7.5"
        y="13.5"
        fill="#E0EEFF"
        fontSize="6.5"
        fontWeight="700"
        fontFamily="JetBrains Mono, ui-monospace, monospace"
        letterSpacing="0.03em"
      >
        MPP
      </text>

      {/* Directional arrow from MPP to CSV */}
      <path
        d="M15.5 16.5L23.5 23.5M23.5 23.5H18.5M23.5 23.5V18.5"
        stroke="#60A5FA"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* CSV badge in lower-right */}
      <rect x="14.5" y="25.5" width="21.5" height="10.5" rx="3" fill="#1E3A8A" stroke="#60A5FA" strokeWidth="0.9" />
      <text
        x="25.25"
        y="33"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="6.8"
        fontWeight="700"
        fontFamily="JetBrains Mono, ui-monospace, monospace"
        letterSpacing="0.06em"
      >
        CSV
      </text>
    </svg>
  );
};
