import { useEffect, useRef } from 'react';

const LIGHT_THEMES = new Set(['white-shade', 'sakura', 'sky-mist']);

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

        const isLight = LIGHT_THEMES.has(theme);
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

        // Batch into 3 depth tiers (3 stroke() calls total/frame instead of 130 gradient allocations)
        const layers = isLight
            ? [
                  { color: 'rgba(64, 86, 178, 0.16)', width: 0.9 },
                  { color: 'rgba(64, 86, 178, 0.24)', width: 1.15 },
                  { color: 'rgba(64, 86, 178, 0.32)', width: 1.4 },
              ]
            : [
                  { color: 'rgba(202, 218, 255, 0.16)', width: 0.9 },
                  { color: 'rgba(212, 226, 255, 0.25)', width: 1.15 },
                  { color: 'rgba(224, 236, 255, 0.35)', width: 1.4 },
              ];

        function spawnStreak(randomY = false) {
            const tier = Math.floor(Math.random() * 3);
            const depth = 0.35 + (tier + Math.random()) * 0.22;
            return {
                tier,
                x: Math.random() * (width + 160) - 80,
                y: randomY ? Math.random() * height : -40 - Math.random() * 180,
                len: 18 + depth * 28,
                vx: -(0.55 + depth * 0.8),
                vy: 5.0 + depth * 6.0,
            };
        }

        resize();
        const isMobile = width < 700;
        const streakCount = isMobile ? 42 : Math.min(95, Math.max(54, Math.floor(width / 16)));
        const streaks = Array.from({ length: streakCount }, () => spawnStreak(true));

        function tick() {
            ctx.clearRect(0, 0, width, height);
            ctx.lineCap = 'round';

            for (let t = 0; t < 3; t += 1) {
                ctx.strokeStyle = layers[t].color;
                ctx.lineWidth = layers[t].width;
                ctx.beginPath();
                for (let i = 0; i < streaks.length; i += 1) {
                    const s = streaks[i];
                    if (s.tier !== t) continue;
                    s.x += s.vx;
                    s.y += s.vy;
                    if (s.y - s.len > height || s.x < -100) {
                        streaks[i] = spawnStreak(false);
                        continue;
                    }
                    ctx.moveTo(s.x - s.vx * 2.4, s.y - s.len);
                    ctx.lineTo(s.x, s.y);
                }
                ctx.stroke();
            }

            rafId = requestAnimationFrame(tick);
        }

        function handleVisibility() {
            if (document.hidden) {
                if (rafId) cancelAnimationFrame(rafId);
                rafId = null;
            } else if (!rafId) {
                rafId = requestAnimationFrame(tick);
            }
        }

        window.addEventListener('resize', resize);
        document.addEventListener('visibilitychange', handleVisibility);
        if (!document.hidden) {
            rafId = requestAnimationFrame(tick);
        }

        return () => {
            window.removeEventListener('resize', resize);
            document.removeEventListener('visibilitychange', handleVisibility);
            if (rafId) cancelAnimationFrame(rafId);
        };
    }, [theme]);

    return <canvas ref={canvasRef} className="rain-overlay-canvas" aria-hidden="true" />;
}
