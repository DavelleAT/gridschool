// Prints the spring easings in src/styles/tokens.css (--e-pop, --e-press, --e-rise, --e-wobble) as CSS linear().
// A damped spring from 0 to 1, its time scaled so it settles (within `eps` of 1, for good) at the end of the
// animation's duration: the duration sets the speed, the damping ratio the shape. Run: node scripts/springs.mjs
const SPRINGS = {
  pop: { zeta: 0.62, eps: 0.002 }, // a digit, a tick: about 8% past the end and back, once
  press: { zeta: 1, eps: 0.001 }, // no bounce: fast off the mark, a long soft landing
  rise: { zeta: 1, eps: 0.01 }, // no bounce: an even glide in (panels, sheets, toasts, pop-ins)
  wobble: { zeta: 0.42, eps: 0.003 }, // celebrations only: about 23% past, a second small swing
};

function x(zeta, w, t) {
  if (zeta >= 1) return 1 - (1 + w * t) * Math.exp(-w * t);
  const wd = w * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + ((zeta * w) / wd) * Math.sin(wd * t));
}

/** The natural frequency at which the spring last leaves the eps band at t = 1. */
function omega(zeta, eps) {
  const settled = (w) => {
    for (let t = 1; t <= 3; t += 0.002) if (Math.abs(1 - x(zeta, w, t)) > eps) return false;
    for (let t = 0.999; t > 0.9; t -= 0.002) if (Math.abs(1 - x(zeta, w, t)) > eps) return true;
    return true;
  };
  let lo = 1,
    hi = 200;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (settled(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

function linear({ zeta, eps }, n = 60) {
  const w = omega(zeta, eps);
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    pts.push(k === n ? 1 : Math.round(x(zeta, w, t) * 1000) / 1000);
  }
  // keep the fewest points: from each kept point, reach as far as a straight line stays within 0.003 of the curve
  const all = pts.map((p, k) => [k / n, p]);
  const keep = [all[0]];
  let a = 0;
  while (a < n) {
    let b = a + 1;
    const fits = (to) =>
      all.slice(a + 1, to).every(([t, p]) => {
        const [t0, p0] = all[a],
          [t1, p1] = all[to];
        return Math.abs(p0 + ((p1 - p0) * (t - t0)) / (t1 - t0) - p) <= 0.003;
      });
    while (b + 1 <= n && fits(b + 1)) b++;
    keep.push(all[b]);
    a = b;
  }
  const peak = Math.max(...pts);
  const body = keep
    .map(([t, p], k) => (k === 0 || k === keep.length - 1 ? String(p) : `${p} ${Math.round(t * 1000) / 10}%`))
    .join(', ');
  return { css: `linear(${body})`, peak };
}

for (const [name, s] of Object.entries(SPRINGS)) {
  const { css, peak } = linear(s);
  console.log(`  --e-${name}: ${css}; /* damping ${s.zeta}, peak ${peak.toFixed(3)} */`);
}
