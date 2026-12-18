/**
 * Geometry of the line-drawn trireme (viewBox 0 0 1000 280, bow to the right).
 * Shared by the Astro component (static first paint) and the client script
 * (which re-computes the oar paths every frame while the ship rows).
 */

export interface Bank {
  key: 'thranite' | 'zygite' | 'thalamite';
  y: number;
  x0: number;
  x1: number;
  n: number;
  len: number;
  /** phase lag (radians) — the three tiers pull almost, not exactly, together */
  lag: number;
}

export const BANKS: Bank[] = [
  { key: 'thranite', y: 162, x0: 252, x1: 808, n: 25, len: 112, lag: 0 },
  { key: 'zygite', y: 178, x0: 262, x1: 798, n: 24, len: 96, lag: 0.16 },
  { key: 'thalamite', y: 195, x0: 272, x1: 788, n: 23, len: 80, lag: 0.32 },
];

/** Max sweep of an oar either side of vertical, in degrees. */
export const SWEEP = 24;

/**
 * One rowing cycle, φ ∈ [0, 2π):
 *  drive    (0 → π):  blade in the water, sweeping from bow (catch) to stern (finish)
 *  recovery (π → 2π): blade lifted clear, swinging forward again
 */
export function strokeAt(phi: number) {
  const angle = -SWEEP * Math.cos(phi);
  const lift = Math.max(0, -Math.sin(phi));
  return { angle, lift };
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Path data for one tier of oars: shafts and (thicker) blades. */
export function bankPaths(bank: Bank, angleDeg: number, lift: number) {
  const a = (angleDeg * Math.PI) / 180;
  const L = bank.len * (1 - 0.18 * lift);
  const dx = -Math.sin(a) * L; // positive angle → blade aft (left)
  const dy = Math.cos(a) * L;
  const step = (bank.x1 - bank.x0) / (bank.n - 1);
  let shaft = '';
  let blade = '';
  for (let i = 0; i < bank.n; i++) {
    const x = bank.x0 + i * step;
    shaft += `M${r1(x)} ${bank.y}l${r1(dx)} ${r1(dy)}`;
    blade += `M${r1(x + dx * 0.72)} ${r1(bank.y + dy * 0.72)}l${r1(dx * 0.28)} ${r1(dy * 0.28)}`;
  }
  return { shaft, blade };
}

/** Hull, rig and ornament strokes, in drawing order (used by the line-draw intro). */
export const HULL: string[] = [
  // keel and bottom
  'M128 194C158 216 214 226 296 227L782 227C826 227 856 221 872 213',
  // bronze ram (embolon) with its three fins
  'M872 213L942 208L948 204L942 200L872 199',
  'M884 206L938 205',
  'M884 202L936 202',
  // bow post curling forward
  'M872 199C888 190 898 174 902 156C905 142 912 132 924 129C930 128 934 132 931 137',
  // proembolion
  'M890 178L916 176L890 171',
  // gunwale with its sheer
  'M902 156C862 158 826 158 770 158L300 158C246 158 206 153 172 141',
  // stern rising into the aphlaston
  'M172 141C146 131 126 112 119 88C114 70 119 54 133 49C143 46 150 53 147 61',
  'M119 88C112 122 113 166 128 194',
  'M121 96C104 84 98 66 103 50',
  'M124 104C102 98 91 82 92 64',
  'M128 112C102 112 86 100 82 84',
  // outrigger (parexeiresia)
  'M236 150L826 150M236 163L826 163M236 150L236 163M826 150L826 163',
  // wales (zosteres)
  'M146 172C196 180 256 183 320 183L790 183C834 183 862 180 884 173',
  'M138 186C186 198 248 203 320 203L790 203C832 203 856 199 874 194',
  // deck rail
  'M250 143L812 143',
  // steering oar
  'M196 146L170 236',
];

export const RIG: string[] = [
  'M528 158L528 34', // mast
  'M452 50L604 50', // yard
  'M458 52L598 52L590 124L466 124Z', // square sail
  'M487 52L489 124M514 52L515 124M542 52L541 124M570 52L567 124', // brails
  'M528 36L900 150', // forestay
  'M528 36L178 140', // backstay
];

/** Rail stanchions along the deck. */
export const STANCHIONS = Array.from({ length: 15 }, (_, i) => {
  const x = 262 + i * 39.5;
  return `M${r1(x)} 143L${r1(x)} 150`;
}).join('');
