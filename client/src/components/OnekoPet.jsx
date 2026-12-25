import { useEffect, useRef } from 'react';

// 32x32 sprite sheet coordinates 

const SPRITE_SETS = {
    idle: [[-3, -3]],
    alert: [[-7, -3]],
    scratchSelf: [
        [-5, 0],
        [-6, 0],
        [-7, 0],
    ],
    scratchWallN: [
        [0, 0],
        [0, -1],
    ],
    scratchWallS: [
        [-7, -1],
        [-6, -2],
    ],
    scratchWallE: [
        [-2, -2],
        [-2, -3],
    ],
    scratchWallW: [
        [-4, 0],
        [-4, -1],
    ],
    tired: [[-3, -2]],
    sleeping: [
        [-2, 0],
        [-2, -1],
    ],
    N: [
        [-1, -2],
        [-1, -3],
    ],
    NE: [
        [0, -2],
        [0, -3],
    ],
    E: [
        [-3, 0],
        [-3, -1],
    ],
    SE: [
        [-5, -1],
        [-5, -2],
    ],
    S: [
        [-6, -3],
        [-7, -2],
    ],
    SW: [
        [-5, -3],
        [-6, -1],
    ],
    W: [
        [-4, -2],
        [-4, -3],
    ],
    NW: [
        [-1, 0],
        [-1, -1],
    ],
};

const NEKO_SPEED = 10;

export default function OnekoPet({ variant = 'white' }) {
    const elRef = useRef(null);

    useEffect(() => {
        const el = elRef.current;
        if (!el) return undefined;

        const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const touchOnly = window.matchMedia?.('(hover: none)').matches;
        if (reducedMotion || touchOnly) {
            el.style.display = 'none';
            return undefined;
        }
        el.style.display = 'block';

        // Mutable animation state

        let nekoX = 32;
        let nekoY = 32;
        let mouseX = 32;
        let mouseY = 32;
        let frameCount = 0;
        let idleTime = 0;
        let idleAnimation = null;
        let idleAnimationFrame = 0;
        let lastFrameTime = 0;
        let rafId = null;

        function setSprite(name, frame) {
            const set = SPRITE_SETS[name];
            if (!set) return;
            const [col, row] = set[frame % set.length];
            el.style.backgroundPosition = `${col * 32}px ${row * 32}px`;
        }

        function resetIdleAnimation() {
            idleAnimation = null;
            idleAnimationFrame = 0;
        }

        function handleIdle() {
            idleTime += 1;

            if (idleTime > 10 && Math.floor(Math.random() * 200) === 0 && !idleAnimation) {
                const choices = ['sleeping', 'scratchSelf'];
                if (nekoX < 32) choices.push('scratchWallW');
                if (nekoY < 32) choices.push('scratchWallN');
                if (nekoX > window.innerWidth - 32) choices.push('scratchWallE');
                if (nekoY > window.innerHeight - 32) choices.push('scratchWallS');
                idleAnimation = choices[Math.floor(Math.random() * choices.length)];
            }

            switch (idleAnimation) {
                case 'sleeping':
                    if (idleAnimationFrame < 8) {
                        setSprite('tired', 0);
                        break;
                    }
                    setSprite('sleeping', Math.floor(idleAnimationFrame / 4));
                    if (idleAnimationFrame > 192) resetIdleAnimation();
                    break;
                case 'scratchWallN':
                case 'scratchWallS':
                case 'scratchWallE':
                case 'scratchWallW':
                case 'scratchSelf':
                    setSprite(idleAnimation, idleAnimationFrame);
                    if (idleAnimationFrame > 9) resetIdleAnimation();
                    break;
                default:
                    setSprite('idle', 0);
                    return;
            }
            idleAnimationFrame += 1;
        }

        function stepFrame() {
            frameCount += 1;
            const diffX = nekoX - mouseX;
            const diffY = nekoY - mouseY;
            const distance = Math.hypot(diffX, diffY);

            if (distance < NEKO_SPEED || distance < 48) {
                handleIdle();
                return;
            }

            idleAnimation = null;
            idleAnimationFrame = 0;

            if (idleTime > 1) {
                setSprite('alert', 0);
                idleTime = Math.min(idleTime, 7);
                idleTime -= 1;
                return;
            }

            let direction = '';
            direction += diffY / distance > 0.5 ? 'N' : '';
            direction += diffY / distance < -0.5 ? 'S' : '';
            direction += diffX / distance > 0.5 ? 'W' : '';
            direction += diffX / distance < -0.5 ? 'E' : '';
            setSprite(direction || 'idle', frameCount);

            nekoX -= (diffX / distance) * NEKO_SPEED;
            nekoY -= (diffY / distance) * NEKO_SPEED;

            nekoX = Math.min(Math.max(16, nekoX), window.innerWidth - 16);
            nekoY = Math.min(Math.max(16, nekoY), window.innerHeight - 16);

            el.style.left = `${nekoX - 16}px`;
            el.style.top = `${nekoY - 16}px`;
        }

        function onAnimationFrame(timestamp) {
            if (!lastFrameTime) lastFrameTime = timestamp;
            if (timestamp - lastFrameTime > 100) {
                lastFrameTime = timestamp;
                stepFrame();
            }
            rafId = requestAnimationFrame(onAnimationFrame);
        }

        function handleVisibility() {
            if (document.hidden) {
                if (rafId) cancelAnimationFrame(rafId);
                rafId = null;
            } else if (!rafId) {
                lastFrameTime = 0;
                rafId = requestAnimationFrame(onAnimationFrame);
            }
        }

        function handleMouseMove(e) {
            mouseX = e.clientX;
            mouseY = e.clientY;
        }

        setSprite('idle', 0);
        el.style.left = `${nekoX - 16}px`;
        el.style.top = `${nekoY - 16}px`;

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('visibilitychange', handleVisibility);
        if (!document.hidden) {
            rafId = requestAnimationFrame(onAnimationFrame);
        }

        return () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('visibilitychange', handleVisibility);
            if (rafId) cancelAnimationFrame(rafId);
        };
    }, []);

    const spriteMap = {
        white: '/oneko.gif',
        maia: '/oneko-maia.gif',
        dog: '/oneko-dog.gif',
        fox: '/oneko-fox.png',
        eevee: '/oneko-eevee.png',
        bunny: '/oneko-bunny.png',
        ghost: '/oneko-ghost.png',
        kirby: '/oneko-kirby.png',
        vaporwave: '/oneko-vaporwave.gif',
    };
    const spriteUrl = spriteMap[variant] || '/oneko.gif';

    return (
        <div
            ref={elRef}
            className="oneko-pet"
            style={{ backgroundImage: `url('${spriteUrl}')`, backgroundSize: '256px 128px' }}
            aria-hidden="true"
        />
    );
}
