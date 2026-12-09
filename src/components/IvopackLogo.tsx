export function IvopackLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      className="shrink-0"
      aria-label="Logo IVOPACK"
    >
      <rect width="512" height="512" rx="112" fill="#0284c7" />
      <rect x="186" y="140" width="140" height="240" rx="28" fill="#ffffff" />
      <rect x="214" y="100" width="84" height="52" rx="14" fill="#ffffff" />
      <rect x="224" y="82" width="64" height="30" rx="10" fill="#e0f2fe" />
      <clipPath id="ivopackBottleClip">
        <rect x="186" y="140" width="140" height="240" rx="28" />
      </clipPath>
      <rect x="186" y="255" width="140" height="125" fill="#bae6fd" clipPath="url(#ivopackBottleClip)" />
      <ellipse cx="256" cy="257" rx="70" ry="12" fill="#7dd3fc" clipPath="url(#ivopackBottleClip)" />
      <text
        x="256"
        y="228"
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily="Plus Jakarta Sans, Arial, sans-serif"
        fontWeight="800"
        fontSize="58"
        fill="#0284c7"
        letterSpacing="-2"
      >
        IP
      </text>
    </svg>
  );
}
