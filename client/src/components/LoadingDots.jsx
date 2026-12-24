export default function LoadingDots({ size = 16 }) {
    return (
        <span
            className="ps2-mini-orbs"
            style={{ width: `${size}px`, height: `${size}px` }}
            aria-hidden="true"
        >
            <svg viewBox="0 0 24 24" width={size} height={size}>
                {/* Subtle orbital sapphire ribbon */}
                <circle
                    cx="12"
                    cy="12"
                    r="8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeDasharray="17 8 13 12"
                    strokeLinecap="round"
                    opacity="0.35"
                />
                {/* Upper 4-orb cluster */}
                <circle className="ps2-mini-dot" cx="7.2" cy="5.8" r="1.45" />
                <circle className="ps2-mini-dot" cx="10.4" cy="4.2" r="1.65" />
                <circle className="ps2-mini-dot" cx="13.9" cy="4.3" r="1.65" />
                <circle className="ps2-mini-dot" cx="17.0" cy="6.0" r="1.4" />
                {/* Lower 3-orb cluster */}
                <circle className="ps2-mini-dot" cx="16.4" cy="18.6" r="1.45" />
                <circle className="ps2-mini-dot" cx="12.5" cy="19.9" r="1.65" />
                <circle className="ps2-mini-dot" cx="8.6" cy="18.9" r="1.4" />
            </svg>
        </span>
    );
}
