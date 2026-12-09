// Confetti for the moments that earn it (the intro's first sudoku, a restore's "Welcome back!"): 30 sticker-colored
// bits fall once (D-screens confetti()). Nothing with motion off. Decorative.
import { useMemo, type CSSProperties } from 'react';
import { useMotionOn } from '../ui/motion';
import './Confetti.css';

const COLORS = ['sun', 'mint', 'tang', 'pink', 'blue', 'grape'] as const;

export function Confetti({ seed = 1 }: { seed?: number }) {
  const motion = useMotionOn();
  const bits = useMemo(() => {
    const state = { x: seed * 9301 + 49297 };
    const rnd = () => {
      state.x = (state.x * 9301 + 49297) % 233280;
      return state.x / 233280;
    };
    return Array.from({ length: 30 }, (_, k) => ({
      left: `${String(rnd() * 100)}%`,
      '--c': `var(--${COLORS[k % 6] ?? 'sun'})`,
      '--x': `${String(rnd() * 120 - 60)}px`,
      '--r': `${String(rnd() * 720 - 360)}deg`,
      '--dur': `${String(1400 + rnd() * 900)}ms`,
      '--d': `${String(300 + rnd() * 500)}ms`,
    }));
  }, [seed]);
  if (!motion) return null;
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((style, k) => (
        <i key={k} style={style as CSSProperties} />
      ))}
    </div>
  );
}
