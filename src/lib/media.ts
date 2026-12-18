/**
 * Photos managed in Keystatic live in src/assets/. Keystatic stores each one as its path
 * ("/src/assets/log/…/x.webp"), which is exactly the key Vite gives it below — so a path from the
 * content resolves to the image, and Astro resizes and converts it at build time.
 */
import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';

const files = import.meta.glob<{ default: ImageMetadata }>('/src/assets/**/*.{jpg,jpeg,png,webp,avif}', {
  eager: true,
});

export function asset(path: string): ImageMetadata {
  const file = files[path];
  if (!file) throw new Error(`[content] photo not found: ${path}`);
  return file.default;
}

export type Pic = { src: string; srcset: string; width: number; height: number };

/** WebP sources at the given widths (never upscaled); src is the smallest, srcset lists all. */
export async function picture(path: string, widths: number[] = [900, 1700]): Promise<Pic> {
  const meta = asset(path);
  const ws = [...new Set(widths.map((w) => Math.min(w, meta.width)))].sort((a, b) => a - b);
  const out = await Promise.all(ws.map((width) => getImage({ src: meta, width, format: 'webp' })));
  return {
    src: out[0].src,
    srcset: out.map((o, i) => `${o.src} ${ws[i]}w`).join(', '),
    width: meta.width,
    height: meta.height,
  };
}

/** the largest rendition, for the photograph viewer */
export async function full(path: string, max = 1700) {
  const meta = asset(path);
  const img = await getImage({ src: meta, width: Math.min(max, meta.width), format: 'webp' });
  return { src: img.src, width: meta.width, height: meta.height };
}
