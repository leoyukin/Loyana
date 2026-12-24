import { useEffect, useRef } from 'react';

// Flowing 3D tumbling 7-orb PS2 BIOS swirl in luminous Y2K purple/violet.
// Evenly spaced 7-orb ring tumbling smoothly across 3D axes with perspective projection
// and continuous tapered silk trails, transparent over every theme.
const ORB_COUNT = 7;
const TRAIL_LEN = 34;
const LIGHT_THEMES = new Set(['sakura', 'sky-mist', 'white-shade']);

export default function Ps2Orbs({ size = 88, className = '' }) {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        ctx.scale(dpr, dpr);

        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const trails = Array.from({ length: ORB_COUNT }, () => []);
        let rafId = null;
        let t = 2.4;
        let lastTime = performance.now();

        function computePoint(idx, time) {
            const cx = size / 2;
            const cy = size / 2;
            const radius = size * 0.31;

            // Evenly spaced 7 orbs spinning around the ring with gentle harmonic wave
            const theta = (idx / ORB_COUNT) * Math.PI * 2 + time * 1.55;
            const waveZ = Math.sin(theta * 2 - time * 1.1) * (radius * 0.22);

            let x = Math.cos(theta) * radius;
            let y = Math.sin(theta) * radius;
            let z = waveZ;

            // Full continuous 3D tumble (face-on circle -> tilted swoop -> edge-on line)
            const rx = time * 0.62;
            const ry = time * 0.48;
            const rz = time * 0.28;

            // Rotate X
            const y1 = y * Math.cos(rx) - z * Math.sin(rx);
            const z1 = y * Math.sin(rx) + z * Math.cos(rx);
            y = y1;
            z = z1;

            // Rotate Y
            const x2 = x * Math.cos(ry) + z * Math.sin(ry);
            const z2 = -x * Math.sin(ry) + z * Math.cos(ry);
            x = x2;
            z = z2;

            // Rotate Z
            const x3 = x * Math.cos(rz) - y * Math.sin(rz);
            const y3 = x * Math.sin(rz) + y * Math.cos(rz);
            x = x3;
            y = y3;

            // Perspective projection so closer orbs loom slightly larger & brighter
            const fov = size * 2.2;
            const scale = fov / (fov - z);
            const depth = Math.max(0.68, Math.min(1.25, scale));

            return {
                x: cx + x * scale,
                y: cy + y * scale,
                z,
                depth,
            };
        }

        function drawFrame(now) {
            const dt = Math.min((now - lastTime) / 1000, 0.04);
            lastTime = now;
            if (!reduceMotion) t += dt;

            const theme = document.documentElement.dataset.theme || 'y2k';
            const isLight = LIGHT_THEMES.has(theme);

            ctx.clearRect(0, 0, size, size);
            ctx.globalCompositeOperation = isLight ? 'source-over' : 'lighter';
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            const currentPts = [];
            for (let i = 0; i < ORB_COUNT; i++) {
                const pt = computePoint(i, t);
                const hist = trails[i];
                hist.push(pt);
                if (hist.length > TRAIL_LEN) hist.shift();
                currentPts.push({ idx: i, pt, hist });
            }

            // Sort back-to-front by z for crisp depth layering on light themes
            currentPts.sort((a, b) => a.pt.z - b.pt.z);

            for (const { pt, hist } of currentPts) {
                // Continuous tapered luminous purple ribbon trail
                for (let j = 1; j < hist.length; j++) {
                    const prev = hist[j - 1];
                    const curr = hist[j];
                    const frac = j / (hist.length - 1);
                    const ease = frac * frac;

                    // Soft violet outer trail
                    ctx.beginPath();
                    ctx.moveTo(prev.x, prev.y);
                    ctx.lineTo(curr.x, curr.y);
                    ctx.lineWidth = Math.max(0.6, size * 0.1 * frac * curr.depth);
                    ctx.strokeStyle = isLight
                        ? `rgba(116, 68, 212, ${ease * 0.18})`
                        : `rgba(128, 72, 245, ${ease * 0.24})`;
                    ctx.stroke();

                    // Bright lilac inner silk filament
                    ctx.beginPath();
                    ctx.moveTo(prev.x, prev.y);
                    ctx.lineTo(curr.x, curr.y);
                    ctx.lineWidth = Math.max(0.4, size * 0.038 * frac * curr.depth);
                    ctx.strokeStyle = isLight
                        ? `rgba(164, 122, 244, ${ease * 0.34})`
                        : `rgba(210, 178, 255, ${ease * 0.4})`;
                    ctx.stroke();
                }

                // Lush soft purple halo + hot lilac-white orb core
                const haloR = size * 0.135 * pt.depth;
                const orbGrad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, haloR);
                if (isLight) {
                    orbGrad.addColorStop(0, 'rgba(255, 253, 255, 0.98)');
                    orbGrad.addColorStop(0.24, 'rgba(176, 132, 248, 0.88)');
                    orbGrad.addColorStop(0.56, 'rgba(116, 64, 212, 0.36)');
                    orbGrad.addColorStop(1, 'rgba(116, 64, 212, 0)');
                } else {
                    orbGrad.addColorStop(0, 'rgba(252, 248, 255, 1)');
                    orbGrad.addColorStop(0.22, 'rgba(198, 154, 255, 0.88)');
                    orbGrad.addColorStop(0.55, 'rgba(124, 68, 240, 0.34)');
                    orbGrad.addColorStop(1, 'rgba(84, 34, 196, 0)');
                }
                ctx.fillStyle = orbGrad;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, haloR, 0, Math.PI * 2);
                ctx.fill();
            }

            if (!reduceMotion) {
                rafId = requestAnimationFrame(drawFrame);
            }
        }

        // Seed smooth trail history so frame 1 already renders flowing silk ribbons
        for (let step = TRAIL_LEN; step >= 1; step--) {
            const sampleT = t - step * 0.016;
            for (let i = 0; i < ORB_COUNT; i++) {
                trails[i].push(computePoint(i, sampleT));
            }
        }

        function handleVisibility() {
            if (document.hidden) {
                if (rafId) cancelAnimationFrame(rafId);
                rafId = null;
            } else if (!reduceMotion && !rafId) {
                lastTime = performance.now();
                rafId = requestAnimationFrame(drawFrame);
            }
        }

        document.addEventListener('visibilitychange', handleVisibility);
        rafId = requestAnimationFrame(drawFrame);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibility);
            if (rafId) cancelAnimationFrame(rafId);
        };
    }, [size]);

    return (
        <canvas
            ref={canvasRef}
            className={`ps2-orbs-canvas ${className}`}
            style={{ width: `${size}px`, height: `${size}px` }}
            aria-hidden="true"
        />
    );
}
