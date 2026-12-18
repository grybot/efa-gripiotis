/**
 * Motion for the Grypiotis Collection.
 * Signature idea: scroll is the stroke of the oar — scroll velocity drives the
 * rowing of every line-drawn trireme on the page and the speed of the sea.
 */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin';
import Lenis from 'lenis';
import { BANKS, bankPaths, strokeAt, type Bank } from '../data/trireme';
import { ERAS } from '../data/eras';
import { Tide } from './tide';

gsap.registerPlugin(ScrollTrigger, SplitText, MorphSVGPlugin);

const root = document.documentElement;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => el.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => Array.from(el.querySelectorAll<T>(s));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;

/* ───────────── Smooth scroll ───────────── */
let lenis: Lenis | null = null;
if (!reduce) {
  lenis = new Lenis({ autoRaf: false, lerp: 0.09 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis?.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

/* ───────────── Scroll velocity, shared by rowers, sea and marquees ───────────── */
let velocity = 0;
ScrollTrigger.create({
  start: 0,
  end: 'max',
  onUpdate: (self) => {
    velocity = self.getVelocity();
  },
});

/* ───────────── Rower: makes a line-drawn trireme row ───────────── */
class Rower {
  phase = Math.PI / 2; // oars vertical, blades in the water
  visible = false;
  idle: number;
  /** 0 = oars shipped (drawn in), 1 = fully run out */
  extend = 1;
  banks: Bank[];
  private paths: { shaft: SVGPathElement; blade: SVGPathElement }[];

  constructor(svg: SVGSVGElement, idle = 0, banks: Bank[] = BANKS) {
    this.idle = idle;
    this.banks = banks;
    this.paths = [0, 1, 2].map((i) => ({
      shaft: svg.querySelector<SVGPathElement>(`[data-bank="${i}"] .trireme__shaft`)!,
      blade: svg.querySelector<SVGPathElement>(`[data-bank="${i}"] .trireme__blade`)!,
    }));
    new IntersectionObserver(([e]) => (this.visible = e.isIntersecting)).observe(svg);
  }

  /** drive ∈ [0,1]: how hard the crew pulls (from scroll speed) */
  step(dt: number, drive: number) {
    const rate = this.idle + drive * 8.5; // rad/s — full drive ≈ 1.35 strokes/s
    if (rate > 0.25) {
      this.phase += rate * dt;
    } else {
      // ease the oars back to rest at the next catch-to-vertical point
      const rest = Math.ceil((this.phase - Math.PI / 2) / TAU) * TAU + Math.PI / 2;
      const d = rest - this.phase;
      if (Math.abs(d) < 0.002) return;
      this.phase += Math.min(d, Math.max(0.6, d * 3) * dt);
    }
    this.render();
  }

  render() {
    this.paths.forEach((path, i) => {
      const bank = this.banks[i];
      if (!path.shaft) return;
      if (!bank || this.extend < 0.02) {
        path.shaft.setAttribute('d', '');
        path.blade.setAttribute('d', '');
        return;
      }
      const { angle, lift } = strokeAt(this.phase - bank.lag);
      const p = bankPaths({ ...bank, len: bank.len * this.extend }, angle, lift);
      path.shaft.setAttribute('d', p.shaft);
      path.blade.setAttribute('d', p.blade);
    });
  }
}

const rowers = new Map<Element, Rower>();
const rowerFor = (svg: SVGSVGElement | null, idle = 0, banks?: Bank[]) => {
  if (!svg) return null;
  const r = new Rower(svg, idle, banks);
  rowers.set(svg, r);
  return r;
};

/* ───────────── Looping sea & marquees (speed follows the oars) ───────────── */
const loops: { tween: gsap.core.Tween; base: number; gain: number }[] = [];

function initSea() {
  $$<SVGSVGElement>('[data-sea]').forEach((svg) => {
    const front = svg.classList.contains('sea--front');
    const loop = front ? 2000 : 1400; // whole number of wave units
    const speed = parseFloat(svg.dataset.sea || '1');
    // the ship faces left and sails left, so the water streams to the right
    const tween = gsap.fromTo(svg, { x: -loop }, { x: 0, duration: 34 / speed, ease: 'none', repeat: -1 });
    if (reduce) tween.pause(0.5);
    loops.push({ tween, base: 1, gain: front ? 5 : 3 });
  });
}

function initMarquees() {
  $$('[data-marquee]').forEach((track) => {
    const dir = Number(track.dataset.marqueeDir || 1);
    const tween =
      dir > 0
        ? gsap.fromTo(track, { xPercent: 0 }, { xPercent: -50, duration: 46, ease: 'none', repeat: -1 })
        : gsap.fromTo(track, { xPercent: -50 }, { xPercent: 0, duration: 60, ease: 'none', repeat: -1 });
    if (reduce) tween.pause(0);
    loops.push({ tween, base: 1, gain: 6 });
  });
}

/* ───────────── The engine room ───────────── */
let drive = 0;
let tide: Tide | null = null;
let heel: ((deg: number) => void) | null = null; // fleet vitrines lean with speed
let lastHeel = 0;
gsap.ticker.add((_t, deltaMs) => {
  const dt = Math.min(deltaMs, 64) / 1000;
  velocity *= Math.pow(0.02, dt); // decay when the wheel stops
  const target = clamp(Math.abs(velocity) / 1600, 0, 1);
  drive += (target - drive) * Math.min(1, dt * 6);
  if (reduce) return;
  rowers.forEach((r) => r.visible && r.step(dt, drive));
  loops.forEach((l) => l.tween.timeScale(l.base + drive * l.gain));
  tide?.tick(dt);
  if (heel) {
    const deg = Math.round(clamp(velocity / 420, -3.2, 3.2) * 20) / 20;
    if (deg !== lastHeel) {
      lastHeel = deg;
      heel(deg);
    }
  }
});

/* ───────────── Loader ───────────── */
function runLoader(): Promise<void> {
  const loader = $('[data-loader]');
  if (!loader || reduce || root.classList.contains('visited') || getComputedStyle(loader).display === 'none') {
    loader?.remove();
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    lenis?.stop();
    const svg = $<SVGSVGElement>('.loader__ship', loader)!;
    const rower = rowerFor(svg, 0)!;
    rower.visible = true;
    const lines = $$<SVGGeometryElement>('.trireme__hull .trireme__line, .trireme__rig .trireme__line', svg);
    lines.forEach((p) => {
      const len = p.getTotalLength();
      p.style.strokeDasharray = `${len}`;
      p.style.strokeDashoffset = `${len}`;
    });
    const done = () => {
      try {
        sessionStorage.setItem('sg-visited', '1');
      } catch {
        /* private mode: the loader simply plays again */
      }
      rowers.delete(svg);
      loader.remove();
      lenis?.start();
      resolve();
    };
    const oars = $('.trireme__oars', svg);
    gsap
      .timeline({ defaults: { ease: 'power2.inOut' }, onComplete: done })
      .set(oars, { opacity: 0 }, 0)
      .to(lines, { strokeDashoffset: 0, duration: 1.15, stagger: 0.028 }, 0)
      .to(oars, { opacity: 1, duration: 0.5 }, 0.55)
      .from($$('.trireme__pennant, .trireme__pupil', svg), { opacity: 0, duration: 0.4 }, 1.1)
      .from('.loader__sea', { scaleX: 0, transformOrigin: '0 50%', duration: 1.1 }, 0.2)
      .from('.loader__logo', { clipPath: 'inset(100% 0% 0% 0%)', y: 10, duration: 1.3, ease: 'expo.out' }, 0.35)
      .from('.loader__name, .loader__sub', { y: 14, opacity: 0, stagger: 0.1, duration: 0.8, ease: 'power3.out' }, 0.5)
      .add(() => {
        rower.idle = 9;
      }, 0.9)
      .to({}, { duration: 1.25 })
      .add(() => {
        rower.idle = 0;
      })
      .to(loader, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.05, ease: 'expo.inOut' });
  });
}

/* ───────────── Hero ───────────── */
function heroIntro() {
  if (reduce || !$('[data-hero]')) return;
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.from('[data-hero-line]', { yPercent: 115, duration: 1.4, stagger: 0.11 }, 0)
    .from('[data-hero-in]', { y: 18, opacity: 0, duration: 1.1, stagger: 0.08 }, 0.35)
    .from('[data-hero-ship]', { xPercent: 22, opacity: 0, duration: 2.4, ease: 'power3.out' }, 0.05)
    .from('[data-chart]', { opacity: 0, duration: 2.8, ease: 'power2.out' }, 0)
    .from('.sea--back, .sea-front', { yPercent: 18, opacity: 0, duration: 1.6, ease: 'power2.out' }, 0)
    .from('[data-note-dot]', { scale: 0, duration: 0.6, stagger: 0.1, ease: 'back.out(3)' }, 1.5)
    .from('[data-note-line]', { opacity: 0, duration: 0.8, stagger: 0.1, ease: 'power1.out' }, 1.65)
    .from('[data-note]', { y: 8, opacity: 0, duration: 0.9, stagger: 0.1 }, 1.8)
    .from('.hero__foot', { opacity: 0, duration: 1 }, 1.4);
}

function heroScroll() {
  const hero = $('[data-hero]');
  if (!hero || reduce) return;
  // the chart drifts slower than the page, like a sheet under glass
  gsap.to('[data-chart]', {
    yPercent: 10,
    scale: 1.05,
    ease: 'none',
    scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
  });
  // the trireme rides the swell
  gsap.to('[data-hero-bob]', { y: -6, rotation: -0.55, duration: 2.9, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  gsap.to('[data-hero-bob]', { x: 6, duration: 4.3, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  // …and sails out of frame, bow first, as the page scrolls
  gsap.to('[data-hero-ship]', {
    xPercent: -32,
    ease: 'none',
    scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
  });
  gsap.to('.hero__text', {
    yPercent: -18,
    opacity: 0.25,
    ease: 'none',
    scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
  });
  gsap.to('.notes', {
    opacity: 0,
    ease: 'none',
    scrollTrigger: { trigger: hero, start: 'top top', end: '30% top', scrub: true },
  });
}

/* ───────────── Generic reveals ───────────── */
function reveals() {
  if (reduce) return;
  if ($('[data-reveal]')) gsap.set('[data-reveal]', { y: 34, opacity: 0 });
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 90%',
    once: true,
    onEnter: (els) => gsap.to(els, { y: 0, opacity: 1, duration: 1.2, stagger: 0.09, ease: 'power3.out', overwrite: true }),
  });

  // statement: words surface one by one, like ink soaking into paper
  const words = $$('.statement .w');
  if (words.length) {
    gsap.to(words, {
      opacity: 1,
      stagger: 0.06,
      ease: 'none',
      scrollTrigger: { trigger: '.statement', start: 'top 82%', end: 'bottom 45%', scrub: true },
    });
  }

  // collage: parallax drift + an image that settles into its frame
  $$('[data-speed]').forEach((fig) => {
    const speed = parseFloat(fig.dataset.speed || '0');
    const img = $('img', fig);
    gsap.to(fig, {
      yPercent: speed * -100,
      ease: 'none',
      scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true },
    });
    if (img) {
      gsap.fromTo(
        img,
        { scale: 1.22 },
        { scale: 1, ease: 'none', scrollTrigger: { trigger: fig, start: 'top bottom', end: 'center center', scrub: true } },
      );
    }
    gsap.fromTo(
      $('.collage__img', fig),
      { clipPath: 'inset(100% 0% 0% 0%)' },
      {
        clipPath: 'inset(0% 0% 0% 0%)',
        duration: 1.4,
        ease: 'expo.inOut',
        scrollTrigger: { trigger: fig, start: 'top 88%', once: true },
      },
    );
  });

  // maker portrait
  const portrait = $('[data-reveal-img]');
  if (portrait) {
    gsap.fromTo(
      portrait,
      { clipPath: 'inset(0% 0% 100% 0%)' },
      { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.6, ease: 'expo.inOut', scrollTrigger: { trigger: portrait, start: 'top 80%', once: true } },
    );
    gsap.fromTo(
      $('img', portrait),
      { scale: 1.25 },
      { scale: 1, ease: 'none', scrollTrigger: { trigger: portrait, start: 'top bottom', end: 'bottom top', scrub: true } },
    );
  }

  // logbook: entries are written one after another
  if ($('[data-log]')) gsap.set('[data-log]', { opacity: 0, x: -16 });
  ScrollTrigger.batch('[data-log]', {
    start: 'top 92%',
    once: true,
    onEnter: (els) => gsap.to(els, { opacity: 1, x: 0, duration: 0.9, stagger: 0.07, ease: 'power3.out' }),
  });
}

/* ───────────── Counters ───────────── */
function counters() {
  if (reduce) return;
  $$('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    const locale = el.dataset.locale || 'el-GR';
    const obj = { v: 0 };
    el.textContent = '0';
    ScrollTrigger.create({
      trigger: el,
      start: 'top 88%',
      once: true,
      onEnter: () =>
        gsap.to(obj, {
          v: end,
          duration: 2.2,
          ease: 'power2.out',
          onUpdate: () => {
            el.textContent = Math.round(obj.v).toLocaleString(locale);
          },
        }),
    });
  });
}

/* ───────────── Βʹ Fleet: the procession of the centuries ───────────── */
function voyage() {
  const sec = $('[data-voyage]');
  if (!sec) return;
  const tracks = $$('[data-voyage-track]', sec);
  const back = tracks[0];
  const stops = $$('.vstop', back);
  const marks = $$('[data-vmark]', sec);
  const ships = $$('[data-vship]', sec);
  const route = $('[data-route]', sec)!;
  const routeShip = $('[data-route-ship]', sec)!;
  const routeName = $('[data-route-name]', sec)!;
  const eraBtns = $$<HTMLButtonElement>('[data-era]', sec);
  const names: string[] = JSON.parse($('[data-era-names]', sec)?.innerHTML || '[]');
  const nav = $<SVGSVGElement>('[data-eraship]', routeShip)!;
  const part = (k: string) => $<SVGPathElement>(`[data-part="${k}"]`, nav)!;
  const parts = { hull: part('hull'), deck: part('deck'), masts: part('masts'), sails: part('sails') };
  const rower = rowerFor(nav, 0, ERAS[0].banks)!;

  gsap.set(ships, { xPercent: -50 });
  if (!reduce) {
    ships.forEach((s, i) =>
      gsap.to(s, { y: -5, rotation: i % 2 ? 0.5 : -0.5, duration: 2.6 + (i % 3) * 0.4, ease: 'sine.inOut', yoyo: true, repeat: -1 }),
    );
  }

  // geometry from the same ratios as the CSS (--lead / --slot), so the pin length,
  // the era stops and the track position can never disagree mid-refresh
  const geo = () => {
    const vw = window.innerWidth;
    const small = vw <= 900;
    return { vw, lead: vw * (small ? 1 : 0.46), slot: vw * (small ? 1 : 0.62) };
  };
  const dist = () => {
    const g = geo();
    return Math.max(0, g.lead + stops.length * g.slot - g.vw);
  };
  let stopP: number[] = [];
  let stopC: number[] = [];
  const markX = marks.map((m) => gsap.quickSetter(m, 'x', 'px') as (v: number) => void);
  const measure = () => {
    const d = dist() || 1;
    const g = geo();
    stopC = stops.map((_, i) => g.lead + (i + 0.5) * g.slot);
    stopP = stopC.map((c) => gsap.utils.clamp(0, 1, (c - g.vw / 2) / d));
    eraBtns.forEach((b, i) => b.parentElement!.style.setProperty('--p', String(stopP[i] ?? i / (eraBtns.length - 1))));
  };

  // one timeline: both tracks sail, the era marks drift slower, and a day passes
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: sec,
      pin: true,
      start: 'top top',
      end: () => `+=${dist() * 1.1}`,
      scrub: 0.7,
      invalidateOnRefresh: true,
      onRefresh: measure,
      onUpdate: (self) => onProgress(self.progress),
    },
  });
  tl.to(tracks, { x: () => -dist(), duration: 1 }, 0)
    // dawn → day → dusk → night, from the Minoans to 1821
    .to(sec, { '--sky-top': '#3a6590', '--sky-mid': '#8db0cc', '--sky-hor': '#e8dcc4', '--sea-top': '#2b4b6b', '--sea-deep': '#12233a', '--sun-x': '46%', '--sun-y': '14%', duration: 0.38 }, 0)
    .to(sec, { '--sky-top': '#2a2c52', '--sky-mid': '#a5566a', '--sky-hor': '#ee8a52', '--sea-top': '#2b2a46', '--sea-deep': '#131528', '--sun-x': '82%', '--sun-y': '50%', duration: 0.32 }, 0.38)
    // the sun sets below the horizon first…
    .to(sec, { '--sun-y': '118%', '--sky-hor': '#c4583a', duration: 0.1 }, 0.7)
    .set(sec, { '--sun-o': 0 }, 0.8)
    // …then night falls: moon and stars, never together with the sun
    .to(sec, { '--sky-top': '#060a12', '--sky-mid': '#101a2c', '--sky-hor': '#253350', '--sea-top': '#101a2a', '--sea-deep': '#060a11', '--ship-light': 0.86, duration: 0.2 }, 0.8)
    .fromTo(sec, { '--moon-o': 0, '--moon-y': '64%' }, { '--moon-o': 1, '--moon-y': '40%', duration: 0.2 }, 0.8)
    .fromTo(sec, { '--stars': 0 }, { '--stars': 1, duration: 0.16 }, 0.84);

  // the navigator
  let era = -1;
  let progress = 0;
  const setShipX = gsap.quickSetter(routeShip, 'x', 'px') as (v: number) => void;
  const morph = (i: number) => {
    const e = ERAS[i];
    const dur = reduce ? 0 : 0.9;
    (Object.keys(parts) as (keyof typeof parts)[]).forEach((k) =>
      gsap.to(parts[k], { morphSVG: { shape: e[k], type: 'rotational' }, duration: dur, ease: 'power3.inOut', overwrite: true }),
    );
    gsap.to(rower, {
      extend: 0,
      duration: dur * 0.35,
      overwrite: true,
      onComplete: () => {
        rower.banks = e.banks;
        gsap.to(rower, { extend: 1, duration: dur * 0.6, ease: 'power2.out', onUpdate: () => rower.render() });
      },
      onUpdate: () => rower.render(),
    });
    gsap.timeline({ overwrite: true })
      .to(routeName, { yPercent: -100, opacity: 0, duration: dur * 0.25 })
      .add(() => (routeName.textContent = names[i] || ''))
      .fromTo(routeName, { yPercent: 100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: dur * 0.4 });
  };
  function onProgress(p: number) {
    progress = p;
    setShipX(p * route.clientWidth);
    // each era numeral floats a little behind its own ship (depth), never behind the next one
    const view = p * dist() + window.innerWidth / 2;
    markX.forEach((set, i) => set(((stopC[i] ?? view) - view) * 0.22));
    if (!stopP.length) measure();
    let best = 0;
    stopP.forEach((sp, i) => {
      if (Math.abs(sp - p) < Math.abs(stopP[best] - p)) best = i;
    });
    if (best !== era) {
      era = best;
      morph(best);
      eraBtns.forEach((b, i) => b.classList.toggle('is-active', i === best));
      route.setAttribute('aria-valuenow', String(best + 1));
      route.setAttribute('aria-valuetext', names[best] || '');
    }
  }

  // drag the ship, click an era, or use the keyboard: the fleet sails there
  const st = () => tl.scrollTrigger!;
  const yFor = (p: number) => st().start + p * (st().end - st().start);
  const sail = (p: number, immediate = false) => {
    const y = yFor(gsap.utils.clamp(0, 1, p));
    if (lenis) lenis.scrollTo(y, immediate ? { immediate: true } : { duration: 1.6 });
    else window.scrollTo({ top: y, behavior: immediate || reduce ? 'auto' : 'smooth' });
  };
  const goEra = (i: number) => sail(stopP[gsap.utils.clamp(0, stopP.length - 1, i)] ?? 0);
  eraBtns.forEach((b, i) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      goEra(i);
    }),
  );
  let dragging = false;
  const pFromEvent = (e: PointerEvent) => {
    const r = route.getBoundingClientRect();
    return (e.clientX - r.left) / r.width;
  };
  route.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('[data-era]')) return;
    dragging = true;
    route.setPointerCapture(e.pointerId);
    route.classList.add('is-dragging');
    sail(pFromEvent(e), true);
  });
  route.addEventListener('pointermove', (e) => dragging && sail(pFromEvent(e), true));
  const end = () => {
    if (!dragging) return;
    dragging = false;
    route.classList.remove('is-dragging');
    goEra(era); // settle at the nearest ship
  };
  route.addEventListener('pointerup', end);
  route.addEventListener('pointercancel', end);
  route.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowDown') goEra(era + 1);
    else if (k === 'ArrowLeft' || k === 'ArrowUp') goEra(era - 1);
    else if (k === 'Home') goEra(0);
    else if (k === 'End') goEra(stopP.length - 1);
    else return;
    e.preventDefault();
  });

  // the procession heels with the speed of the voyage
  const lean = gsap.quickTo(ships, 'rotation', { duration: 0.8, ease: 'power3.out' });
  heel = (deg) => lean(deg * 0.8);
  onProgress(0);
}

/* ───────────── Γʹ Anatomy of a trireme ───────────── */
function anatomy() {
  const sec = $('[data-anatomy]');
  if (!sec) return;
  const stage = $('[data-anat-stage]', sec)!;
  const lines = $<HTMLImageElement>('[data-anat-lines]', sec)!;
  const photo = $<HTMLImageElement>('[data-anat-photo]', sec)!;
  const scan = $('[data-anat-scan]', sec)!;
  const steps = $$('[data-anat-step]', sec);
  const dots = $$('[data-anat-dot]', sec);
  const xsec = $('[data-anat-xsec]', sec)!;
  const big = window.matchMedia('(min-width: 900px)').matches;
  // where each part sits on the photograph (fractions), and how close to look
  const views = {
    whole: { s: big ? 0.86 : 1, fx: 0.5, fy: 0.5 },
    bow: { s: big ? 2.5 : 2.3, fx: 0.07, fy: 0.74 },
    oars: { s: big ? 2.1 : 2, fx: 0.52, fy: 0.76 },
    stern: { s: big ? 2.3 : 2.2, fx: 0.91, fy: 0.56 },
  };
  const gx = big ? 0.64 : 0.5; // where on screen the part is brought to
  const gy = big ? 0.46 : 0.34;
  const cam = (v: { s: number; fx: number; fy: number }) => ({
    scale: v.s,
    xPercent: ((gx - 0.5) - (v.fx - 0.5) * v.s) * 100,
    yPercent: ((gy - 0.5) - (v.fy - 0.5) * v.s) * 100,
  });

  let shown = -1;
  const holder = steps[0]?.parentElement;
  const fit = () => {
    if (holder && steps[shown]) holder.style.height = `${steps[shown].offsetHeight}px`;
  };
  window.addEventListener('resize', fit);
  document.fonts?.ready.then(fit);
  const show = (i: number) => {
    if (i === shown) return;
    const prev = steps[shown];
    shown = i;
    fit();
    if (prev) gsap.to(prev, { autoAlpha: 0, y: -24, duration: 0.45, ease: 'power2.in', overwrite: true });
    gsap.fromTo(steps[i], { autoAlpha: 0, y: 28 }, { autoAlpha: 1, y: 0, duration: 0.8, delay: prev ? 0.2 : 0, ease: 'power3.out', overwrite: true });
    dots.forEach((d, j) => d.classList.toggle('is-on', j <= i));
  };
  if (reduce) {
    gsap.set([photo], { opacity: 1 });
    gsap.set(lines, { clipPath: 'inset(0% 0% 0% 0%)', opacity: 0 });
  }

  // the tide that turns the engraving into the model
  tide = reduce ? null : Tide.create(stage, [lines.currentSrc || lines.src, photo.currentSrc || photo.src], { bg: '#e6dac2', inset: 1, feather: 0, clear: true });
  if (tide) tide.canvas.style.opacity = '0';
  const wash = { p: 0 };
  const applyWash = () => {
    if (!tide) {
      photo.style.opacity = String(wash.p);
      return;
    }
    tide.set(0, 1, wash.p);
    const mid = wash.p > 0.001 && wash.p < 0.999;
    tide.canvas.style.opacity = mid ? '1' : '0';
    photo.style.opacity = wash.p >= 0.999 ? '1' : '0';
    lines.style.opacity = wash.p >= 0.999 ? '0' : '1';
  };

  const marks = [0, 0.1, 0.26, 0.42, 0.58, 0.72, 0.86]; // when each step's text arrives
  const tl = gsap.timeline({
    defaults: { ease: 'power2.inOut' },
    scrollTrigger: {
      trigger: sec,
      pin: true,
      start: 'top top',
      end: '+=650%',
      scrub: 0.8,
      onUpdate: (self) => {
        let i = 0;
        marks.forEach((m, j) => self.progress >= m && (i = j));
        show(i);
      },
    },
  });
  tl.set(stage, cam(views.whole), 0)
    // 1 · a pen plotter engraves the profile, left to right
    .fromTo(scan, { left: '0%', opacity: 1 }, { left: '100%', duration: 0.09, ease: 'none' }, 0.01)
    .fromTo(lines, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.09, ease: 'none' }, 0.01)
    .to(scan, { opacity: 0, duration: 0.01 }, 0.1)
    // 2 · the tide rises and the drawing becomes the model
    .to(wash, { p: 1, duration: 0.12, ease: 'none', onUpdate: applyWash }, 0.12)
    // 3 · bow: ram and eye
    .to(stage, { ...cam(views.bow), duration: 0.1 }, 0.27)
    // 4 · the three tiers of oars, with a cross-section
    .to(stage, { ...cam(views.oars), duration: 0.1 }, 0.42)
    .fromTo(xsec, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.05 }, 0.47)
    .from($$('.xsec__tier', xsec), { opacity: 0, x: -10, stagger: 0.01, duration: 0.03 }, 0.49)
    .to(xsec, { autoAlpha: 0, y: -20, duration: 0.04 }, 0.56)
    // 5 · stern: aphlaston and steering oar
    .to(stage, { ...cam(views.stern), duration: 0.1 }, 0.58)
    // 6 · the whole ship again
    .to(stage, { ...cam(views.whole), duration: 0.1 }, 0.72)
    // 7 · Salamis: the ship withdraws as the numbers come forward
    .to(stage, { opacity: 0.35, scale: views.whole.s * 0.92, duration: 0.08 }, 0.88)
    .to({}, { duration: 0.04 }, 0.96);
  applyWash();
  show(0);
}

/* ───────────── Tides: dark sections rise into the page on a wave ───────────── */
function tides() {
  $$('[data-tide]').forEach((edge) => {
    const svg = $('svg', edge);
    if (!svg || reduce) return;
    const tween = gsap.fromTo(svg, { x: -1200 }, { x: 0, duration: 26, ease: 'none', repeat: -1 });
    loops.push({ tween, base: 1, gain: 4 });
    gsap.fromTo(
      edge,
      { scaleY: 0.08 },
      {
        scaleY: 1,
        ease: 'none',
        scrollTrigger: { trigger: edge.parentElement, start: 'top bottom', end: 'top 40%', scrub: true },
      },
    );
  });
}

/* ───────────── Headings: each line surfaces from below its own waterline ───────────── */
function splitHeadings() {
  if (reduce) return;
  $$('[data-split]').forEach((el) => {
    SplitText.create(el, {
      type: 'lines',
      mask: 'lines',
      linesClass: 'split-line',
      autoSplit: true,
      onSplit: (self) =>
        gsap.from(self.lines, {
          yPercent: 112,
          rotation: 1.5,
          transformOrigin: '0% 100%',
          duration: 1.35,
          stagger: 0.09,
          ease: 'expo.out',
          scrollTrigger: { trigger: el, start: 'top 88%', once: true },
        }),
    });
  });
}

/* ───────────── Βʹ ship files: a gallery and spec sheet per ship ───────────── */
function dossiers() {
  $$<HTMLButtonElement>('[data-open-dossier]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const dlg = document.getElementById(`dossier-${btn.dataset.openDossier}`) as HTMLDialogElement | null;
      if (!dlg) return;
      dlg.showModal();
      lenis?.stop();
      if (!reduce) {
        gsap.fromTo($('.dossier__media', dlg), { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, ease: 'expo.inOut' });
        gsap.fromTo($$('.dossier__text > *', dlg), { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, stagger: 0.06, delay: 0.25, ease: 'power3.out' });
      }
    }),
  );
  $$<HTMLDialogElement>('[data-dossier]').forEach((dlg) => {
    dlg.addEventListener('close', () => lenis?.start());
    dlg.addEventListener('click', (e) => e.target === dlg && dlg.close()); // click on the backdrop
    $('[data-dossier-close]', dlg)?.addEventListener('click', () => dlg.close());
    const imgs = $$('[data-dossier-img]', dlg);
    const thumbs = $$<HTMLButtonElement>('[data-dossier-thumb]', dlg);
    thumbs.forEach((tb, j) =>
      tb.addEventListener('click', () => {
        imgs.forEach((im, k) => im.classList.toggle('is-on', k === j));
        thumbs.forEach((x, k) => x.setAttribute('aria-pressed', String(k === j)));
      }),
    );
  });
}

/* ───────────── Εʹ the living ship's log ───────────── */
function logbook() {
  const sec = $('[data-logbook]');
  if (!sec) return;
  const yearEl = $('[data-logx-year]', sec);
  const kindEl = $('[data-logx-kind]', sec);
  const entries = $$('[data-logx]', sec);
  const track = $('.logx__track', sec);
  let curEl = entries[0];
  curEl?.classList.add('is-active', 'is-seen');
  const cells = yearEl ? $$('.yd', yearEl) : [];
  const faces = cells.map((c) => $('.yd__face', c)!);
  let shown = faces.map((f) => f.textContent || '').join('');
  let shownKind = kindEl?.textContent || '';

  /** Telex: only the digits that change rattle through the type wheel (counting with the scroll direction)
   *  and strike their new value; the kind is typed out letter by letter behind a block cursor. */
  let yearTimers: number[] = [];
  let kindTimers: number[] = [];
  const later = (list: number[], fn: () => void, ms: number) => list.push(window.setTimeout(fn, ms));
  const tickYear = (y: string, dir: number) => {
    yearTimers.forEach(clearTimeout);
    yearTimers = [];
    let n = 0;
    [...y].forEach((d, k) => {
      const from = faces[k].textContent || d;
      if (d === from) return cells[k].classList.remove('is-ticking');
      if (reduce) return void (faces[k].textContent = d);
      const a = Number(from);
      let steps = (dir > 0 ? Number(d) - a : a - Number(d)) + 10;
      steps %= 10;
      if (steps < 6) steps += 10; // always a short rattle, even for 6 → 7
      const start = n++ * 80;
      cells[k].classList.add('is-ticking');
      for (let st = 1; st <= steps; st++) {
        later(yearTimers, () => {
          faces[k].textContent = String((a + dir * st + 100) % 10);
          if (st === steps) {
            cells[k].classList.remove('is-ticking');
            gsap.fromTo(cells[k], { y: '-0.045em' }, { y: 0, duration: 0.28, ease: 'power3.out' }); // the strike
          }
        }, start + st * 32);
      }
    });
    shown = y;
  };
  const typeKind = (kind: string) => {
    if (!kindEl || kind === shownKind) return;
    shownKind = kind;
    kindTimers.forEach(clearTimeout);
    kindTimers = [];
    if (reduce) return void (kindEl.textContent = kind);
    kindEl.textContent = '';
    kindEl.classList.add('is-typing');
    [...kind].forEach((_, i) => later(kindTimers, () => (kindEl.textContent = kind.slice(0, i + 1)), 90 + i * 34));
    later(kindTimers, () => kindEl.classList.remove('is-typing'), 90 + kind.length * 34 + 700);
  };
  const setYear = (el: HTMLElement) => {
    if (el === curEl || !yearEl) return;
    const at = entries.indexOf(el);
    const dir = at > entries.indexOf(curEl) ? 1 : -1;
    curEl = el;
    entries.forEach((e, k) => {
      e.classList.toggle('is-active', e === el);
      if (k <= at) e.classList.add('is-seen'); // years skipped by a fast scroll still get their prints
    });
    const y = el.dataset.year || '';
    if (y !== shown) tickYear(y, dir);
    typeKind(el.dataset.kind || '');
  };
  entries.forEach((el) =>
    ScrollTrigger.create({ trigger: el, start: 'top 58%', end: 'bottom 58%', onToggle: (self) => self.isActive && setYear(el) }),
  );
  if (track && !reduce) {
    const range = { trigger: track, start: 'top 58%', end: 'bottom 58%', scrub: 0.4 };
    gsap.fromTo('[data-logx-fill]', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: range });
    gsap.fromTo('[data-logx-ship]', { top: '0%' }, { top: '100%', ease: 'none', scrollTrigger: range });
  }
}

/* ───────────── Εʹ photograph viewer for the log's prints ───────────── */
function lightbox() {
  const dlg = $<HTMLDialogElement>('[data-lightbox]');
  const img = dlg && $<HTMLImageElement>('[data-lightbox-img]', dlg);
  const cap = dlg && $('[data-lightbox-cap]', dlg);
  if (!dlg || !img || !cap) return;
  let group: HTMLElement[] = [];
  let at = 0;
  const show = (k: number) => {
    at = (k + group.length) % group.length;
    const b = group[at];
    const w = Number(b.dataset.w) || 600;
    const h = Number(b.dataset.h) || 400;
    img.src = b.dataset.print || '';
    img.width = w;
    img.height = h;
    img.style.setProperty('--lw', `${Math.round(w * 1.6)}px`); // the CV photographs are small: show them modestly enlarged
    img.style.setProperty('--ar', String(w / h));
    cap.textContent = b.dataset.cap || '';
    if (!reduce) gsap.fromTo(img, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.45, ease: 'power3.out' });
  };
  $$<HTMLButtonElement>('[data-print]').forEach((b) =>
    b.addEventListener('click', () => {
      group = $$('[data-print]', b.closest('.prints') ?? document);
      dlg.classList.toggle('is-multi', group.length > 1);
      dlg.showModal();
      lenis?.stop();
      show(group.indexOf(b));
    }),
  );
  dlg.addEventListener('close', () => lenis?.start());
  dlg.addEventListener('click', (e) => e.target === dlg && dlg.close()); // click outside the photograph
  $('[data-lightbox-close]', dlg)?.addEventListener('click', () => dlg.close());
  $('[data-lightbox-prev]', dlg)?.addEventListener('click', () => show(at - 1));
  $('[data-lightbox-next]', dlg)?.addEventListener('click', () => show(at + 1));
  dlg.addEventListener('keydown', (e) => {
    if (group.length < 2) return;
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
  });
}

/* ───────────── Navigation ───────────── */
function navigation() {
  const nav = $('[data-nav]');
  const menu = $('[data-menu]');
  const toggle = $<HTMLButtonElement>('[data-menu-toggle]');
  if (!nav) return;

  const progress = $('[data-progress]');
  if (progress) {
    gsap.to(progress, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
  }

  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => {
      const y = self.scroll();
      nav.classList.toggle('nav--solid', y > 40);
      if (!menu || menu.hidden) {
        const hidden = self.direction === 1 && y > window.innerHeight * 0.6;
        nav.classList.toggle('nav--hidden', hidden);
        // let pinned UI (the fleet route) rise into the space the bar leaves
        root.classList.toggle('nav-hidden', hidden);
      }
    },
  });

  // dark sections flip the bar; created last so pins are already measured
  $$('[data-theme="dark"]').forEach((sec) => {
    ScrollTrigger.create({
      trigger: sec,
      start: 'top 38px',
      end: 'bottom 38px',
      onToggle: (self) => nav.classList.toggle('nav--dark', self.isActive),
    });
  });

  // active link
  $$<HTMLAnchorElement>('[data-nav-link]').forEach((link) => {
    const sec = document.getElementById(link.dataset.navLink!);
    if (!sec) return;
    ScrollTrigger.create({
      trigger: sec,
      start: 'top 50%',
      end: 'bottom 50%',
      onToggle: (self) => link.classList.toggle('is-active', self.isActive),
    });
  });

  // mobile menu
  let wasDark = false;
  const setMenu = (open: boolean) => {
    if (!menu || !toggle) return;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      wasDark = nav.classList.contains('nav--dark');
      nav.classList.add('nav--dark');
      menu.hidden = false;
      lenis?.stop();
      if (!reduce) gsap.from($$('li', menu), { y: 30, opacity: 0, stagger: 0.05, duration: 0.7, ease: 'power3.out' });
    } else {
      nav.classList.toggle('nav--dark', wasDark);
      menu.hidden = true;
      lenis?.start();
    }
  };
  toggle?.addEventListener('click', () => setMenu(menu?.hidden ?? true));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu && !menu.hidden) setMenu(false);
  });

  // in-page anchors glide with Lenis
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href')!;
    const target = id === '#main' ? document.body : $(id);
    if (!target) return;
    e.preventDefault();
    if (menu && !menu.hidden) setMenu(false);
    if (lenis) lenis.scrollTo(id === '#main' ? 0 : (target as HTMLElement), { duration: 1.8 });
    else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    if (id !== '#main') history.replaceState(null, '', id);
  });
}

/* ───────────── Boot ───────────── */
async function boot() {
  initSea();
  initMarquees();
  rowerFor($<SVGSVGElement>('.contact__ship'), 1.1);
  heroScroll();
  splitHeadings();
  reveals();
  voyage();
  dossiers();
  anatomy();
  logbook();
  lightbox();
  tides();
  counters();
  navigation();

  await runLoader();
  heroIntro();

  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh());
}

boot();
