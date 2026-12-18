/** Shared helpers for the page sections (images, ornaments, the procession's cut-outs). */
import dims from '../data/images.json';
import cutouts from '../data/fleet-cutouts.json';
import { fleet } from '../data/content';

export const D = dims as Record<string, [number, number]>;
export const CUT = cutouts as Record<string, { w: number; h: number; keel: number }>;

/** cut-out (background removed) photo for each ship of the procession */
export const CUT_NAME: Record<string, string> = {
  minoan: 'minoan-6', pentekontoros: 'pente-3b', trireme: 'trireme-1', polyreme: 'poly-6',
  roman: 'roman-3', dromon: 'dromon-4', brig: 'brig-3', corvette: 'corvette-5',
};
/** ships of the procession — each needs a cut-out photo (tools/cutout.py) to be shown */
export const allShips = fleet.ships
  .filter((sh) => CUT_NAME[sh.id] || sh.img)
  .map((sh) => ({ ...sh, img: CUT_NAME[sh.id] ?? sh.img }));

export const pic = (name: string) => ({
  src: `/img/${name}-900.webp`,
  srcset: `/img/${name}-900.webp 900w, /img/${name}-1700.webp ${D[name]?.[0] ?? 1700}w`,
  width: D[name]?.[0],
  height: D[name]?.[1],
});

/** Running-wave ("κύμα") ornament: a row of crests curling toward +x. */
export function waves(count: number, s = 1, base = 40) {
  let d = '';
  for (let i = 0; i < count; i++) {
    const x = i * 100 * s;
    const p = (dx: number, dy: number) => `${+(x + dx * s).toFixed(1)} ${+(base - dy * s).toFixed(1)}`;
    d += `M${p(0, 0)}C${p(30, 0)} ${p(38, 9)} ${p(46, 19)}C${p(56, 33)} ${p(80, 35)} ${p(86, 21)}C${p(90, 11)} ${p(80, 3)} ${p(71, 8)}C${p(64, 12)} ${p(67, 21)} ${p(75, 19)}`;
  }
  return d;
}
/** Same crests, closed downward so the band can be filled. */
export function wavesFill(count: number, s = 1, base = 40, depth = 400) {
  let d = `M0 ${base}`;
  for (let i = 0; i < count; i++) {
    const x = i * 100 * s;
    const p = (dx: number, dy: number) => `${+(x + dx * s).toFixed(1)} ${+(base - dy * s).toFixed(1)}`;
    d += `C${p(30, 0)} ${p(38, 9)} ${p(46, 19)}C${p(56, 33)} ${p(80, 35)} ${p(86, 21)}C${p(90, 11)} ${p(84, 4)} ${p(100, 0)}`;
  }
  return `${d}L${count * 100 * s} ${base + depth}L0 ${base + depth}Z`;
}
export const WAVE_UNITS = 56; // 5600px strip — loops every 2000px
export const words = (s: string) => s.split(' ');
