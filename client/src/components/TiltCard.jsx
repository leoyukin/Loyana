import { useRef } from 'react';

export default function TiltCard({
    children,
    as: Tag = 'div',
    className = '',
    wrapperClassName = '',
    maxDeg = 7,
    disabled = false,
    onClick,
    title,
    type,
}) {
    const innerRef = useRef(null);

    function handleMouseMove(e) {
        const inner = innerRef.current;
        if (!inner || disabled) return;
        if (window.matchMedia('(hover: none)').matches) return;

        // Measure the stationary outer hitbox so rotating the inner card
        // never shifts the hit boundary out from under the cursor at the edges!
        const rect = e.currentTarget.getBoundingClientRect();
        const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

        const rotateY = (px - 0.5) * (maxDeg * 2);
        const rotateX = (0.5 - py) * (maxDeg * 2);

        inner.style.setProperty('--rx', `${rotateX.toFixed(2)}deg`);
        inner.style.setProperty('--ry', `${rotateY.toFixed(2)}deg`);
    }

    function handleMouseLeave() {
        const inner = innerRef.current;
        if (!inner) return;
        inner.style.setProperty('--rx', '0deg');
        inner.style.setProperty('--ry', '0deg');
    }

    return (
        <div
            className={`tilt-hitbox ${wrapperClassName}`}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
        >
            <Tag
                ref={innerRef}
                type={Tag === 'button' ? type || 'button' : undefined}
                title={title}
                className={`tilt-card ${className}`}
                onClick={onClick}
            >
                {children}
            </Tag>
        </div>
    );
}
