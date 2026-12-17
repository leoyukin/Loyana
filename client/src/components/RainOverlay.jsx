import { useEffect, useRef } from 'react';

export default function RainOverlay({ theme = 'y2k' }) {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            return undefined;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const isLight = theme === 'white-shade';
        let width = window.innerWidth;
        let height = window.innerHeight;
        let rafId = null;

        function resize() {
            const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        function spawnStreak(randomY = false) {
            const depth = 0.35 + Math.random() * 0.65;
            return {
                x: Math.random() * (width + 160) - 80,
                y: randomY ? Math.random() * height : -40 - Math.random() * 180,
                len: 18 + depth * 32,
                vx: -(0.55 + depth * 0.85),
                vy: 5.2 + depth * 6.4,
                alpha: (isLight ? 0.2 : 0.18) + depth * (isLight ? 0.24 : 0.28),
                width: 0.85 + depth * 0.85,
            };
        }

        resize();
        const streakCount = Math.min(130, Math.max(58, Math.floor(width / 12)));
        const streaks = Array.from({ length: streakCount }, () => spawnStreak(true));

        function tick() {
            if (document.hidden) {
                rafId = requestAnimationFrame(tick);
                return;
            }
            ctx.clearRect(0, 0, width, height);
            ctx.lineCap = 'round';

            for (let i = 0; i < streaks.length; i += 1) {
                const s = streaks[i];
                s.x += s.vx;
                s.y += s.vy;

                if (s.y - s.len > height || s.x < -100) {
                    streaks[i] = spawnStreak(false);
                    continue;
                }

                const grad = ctx.createLinearGradient(s.x, s.y - s.len, s.x + s.vx * 2.2, s.y);
                if (isLight) {
                    grad.addColorStop(0, 'rgba(64, 86, 178, 0)');
                    grad.addColorStop(1, `rgba(64, 86, 178, ${s.alpha})`);
                } else {
                    grad.addColorStop(0, 'rgba(202, 218, 255, 0)');
                    grad.addColorStop(1, `rgba(220, 232, 255, ${s.alpha})`);
                }
                ctx.strokeStyle = grad;
                ctx.lineWidth = s.width;
                ctx.beginPath();
                ctx.moveTo(s.x - s.vx * 2.6, s.y - s.len);
                ctx.lineTo(s.x, s.y);
                ctx.stroke();
            }

            rafId = requestAnimationFrame(tick);
        }

        window.addEventListener('resize', resize);
        rafId = requestAnimationFrame(tick);

        return () => {
            window.removeEventListener('resize', resize);
            if (rafId) cancelAnimationFrame(rafId);
        };
    }, [theme]);

    return <canvas ref={canvasRef} className="rain-overlay-canvas" aria-hidden="true" />;
}
