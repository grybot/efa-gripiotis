/**
 * All site copy, in Greek (default) and English.
 *
 * The words live in src/content/ and are edited in Keystatic (/keystatic — see keystatic.config.ts).
 * This module reads those JSON files and shapes them for the page sections; structure that is bound
 * to drawings and animations (section numbering, the procession's order, the kinds of milestone)
 * stays here in code.
 */
import siteFile from '../content/site.json';
import homeFile from '../content/home.json';
import craftFile from '../content/craft.json';
import fleetFile from '../content/fleet.json';
import anatomyFile from '../content/anatomy.json';
import makerFile from '../content/maker.json';
import logbookFile from '../content/logbook.json';
import contactFile from '../content/contact.json';
import interfaceFile from '../content/interface.json';
import { ERAS } from './eras';

export type Lang = 'el' | 'en';
type T = { el: string; en: string };

/** Greek-correct uppercase: drops the tonos, keeps the dialytika (Ϊ, Ϋ). */
export function caps(s: string) {
  return s.normalize('NFD').replace(/́/g, '').normalize('NFC').toLocaleUpperCase('el');
}

const filled = (v?: T) => (v && (v.el || v.en) ? v : undefined);
const slugOf = (path: string) => path.split('/').pop()!.replace(/\.json$/, '');
const greekNum = ['Αʹ', 'Βʹ', 'Γʹ', 'Δʹ', 'Εʹ', 'ΣΤʹ', 'Ζʹ', 'Ηʹ', 'Θʹ', 'Ιʹ'];
const I = interfaceFile;

/* ── collections ───────────────────────────────────────────────────────────── */

type ShipFile = {
  name: string;
  nameEn: string;
  short: T;
  era: T;
  text: T;
  spec: T;
  facts: { k: T; v: T }[];
  more: T;
  gallery: string[];
};
type MilestoneFile = {
  title: string;
  titleEn: string;
  year: string | number;
  order: number | null;
  kind: string;
  text: T;
  stele: boolean;
  prints: { image: string; caption: T }[];
};

/** the procession follows the order of the era silhouettes; a ship without one cannot be shown */
const eraOrder = ERAS.map((e) => e.key);
const shipEntries = Object.entries(
  import.meta.glob<ShipFile>('../content/ships/*.json', { eager: true, import: 'default' }),
)
  .map(([path, s]) => ({ id: slugOf(path), ...s }))
  .filter((s) => {
    const known = eraOrder.includes(s.id);
    if (!known) console.warn(`[content] ship "${s.id}" has no silhouette in src/data/eras.ts — not shown`);
    return known;
  })
  .sort((a, b) => eraOrder.indexOf(a.id) - eraOrder.indexOf(b.id));

const milestones = Object.entries(
  import.meta.glob<MilestoneFile>('../content/milestones/*.json', { eager: true, import: 'default' }),
)
  .map(([path, m]) => ({ ...m, slug: slugOf(path), year: Number(m.year) }))
  .sort((a, b) => a.year - b.year || (a.order ?? 1) - (b.order ?? 1) || a.slug.localeCompare(b.slug));

/* ── site & chrome ─────────────────────────────────────────────────────────── */

export const site = {
  name: siteFile.name,
  sub: siteFile.sub,
  title: siteFile.title,
  description: siteFile.description,
  email: siteFile.email,
  facebook: siteFile.facebook,
  youtube: siteFile.youtube,
  bioPdf: siteFile.bioPdf,
  cvPdf: siteFile.cvPdf,
};

export const nav: { id: string; label: T }[] = (['craft', 'fleet', 'trireme', 'maker', 'log', 'contact'] as const).map(
  (id) => ({ id, label: I.nav[id] }),
);

export const ui = {
  menu: I.menu,
  close: I.close,
  skip: I.skip,
  langSwitch: I.langSwitch,
  langShort: I.langShort,
  loading: I.loading,
};

export const footer = { rights: siteFile.footerRights, top: siteFile.footerTop };

/* ── home ──────────────────────────────────────────────────────────────────── */

export const hero = {
  kicker: homeFile.kicker,
  title: { el: homeFile.titleLines.map((l) => l.el), en: homeFile.titleLines.map((l) => l.en) },
  lede: homeFile.lede,
  cta: homeFile.cta,
  cue: homeFile.cue,
  coords: homeFile.coords,
  plate: homeFile.plate,
  /** x / y in % of the hero photograph; lx / ly = label anchor */
  notes: homeFile.notes,
};

export const marquee: T[] = homeFile.marquee;

export const chapters = {
  eyebrow: homeFile.chaptersEyebrow,
  items: {
    craft: { num: 'Αʹ', ...homeFile.chapters.craft },
    fleet: { num: 'Βʹ', ...homeFile.chapters.fleet },
    trireme: { num: 'Γʹ', ...homeFile.chapters.trireme },
    maker: { num: 'Δʹ', ...homeFile.chapters.maker },
    contact: { num: 'Εʹ', ...homeFile.chapters.contact },
  },
  next: I.nextChapter,
  open: I.openChapter,
};

/* ── Αʹ the craft ──────────────────────────────────────────────────────────── */

export const craft = {
  num: 'Αʹ',
  eyebrow: craftFile.eyebrow,
  title: craftFile.title,
  intro: craftFile.intro,
  statement: craftFile.statement,
  principles: craftFile.principles.map((p, i) => ({ num: greekNum[i], ...p })),
  /** img: a path in src/assets (see src/lib/media.ts) */
  figures: craftFile.figures.map((f) => ({ img: f.image, cap: f.caption })),
  quote: craftFile.quote,
};

/* ── Βʹ the fleet ──────────────────────────────────────────────────────────── */

export interface Ship {
  id: string;
  img?: string;
  era: T;
  name: T;
  text: T;
  spec?: T;
}

export const fleet = {
  num: 'Βʹ',
  eyebrow: fleetFile.eyebrow,
  title: fleetFile.title,
  intro: fleetFile.intro,
  ships: shipEntries.map(
    (s): Ship => ({ id: s.id, era: s.era, name: { el: s.name, en: s.nameEn }, text: s.text, spec: filled(s.spec) }),
  ),
  next: { era: fleetFile.next.era, label: fleetFile.next.label, name: fleetFile.next.name, text: fleetFile.next.text },
};

export const voyage = {
  hint: I.voyageHint,
  route: I.voyageRoute,
  /** short names for the navigator, one per era incl. the ship in the yard */
  names: {
    el: [...shipEntries.map((s) => s.short.el), fleetFile.next.short.el],
    en: [...shipEntries.map((s) => s.short.en), fleetFile.next.short.en],
  },
};

type F = { k: T; v: T };
/** the ship's file: facts, longer history, gallery (paths in src/assets) */
export const dossier: Record<string, { facts: F[]; more?: T; gallery: string[] }> = Object.fromEntries(
  shipEntries.map((s) => [s.id, { facts: s.facts, more: filled(s.more), gallery: s.gallery }]),
);

export const dossierUi = { open: I.dossierOpen, close: I.close, photos: I.dossierPhotos };

/* ── Γʹ the trireme ────────────────────────────────────────────────────────── */

export const anatomy = {
  num: 'Γʹ',
  eyebrow: anatomyFile.eyebrow,
  steps: anatomyFile.steps,
  xsec: { caption: anatomyFile.xsecCaption, tiers: anatomyFile.tiers },
  facts: anatomyFile.facts,
};

/* ── Δʹ the maker ──────────────────────────────────────────────────────────── */

export const maker = {
  num: 'Δʹ',
  eyebrow: makerFile.eyebrow,
  name: makerFile.name,
  role: makerFile.role,
  portraitAlt: makerFile.portraitAlt,
  bio: makerFile.bio,
  stats: makerFile.stats,
};

/* ── Εʹ the ship's log ─────────────────────────────────────────────────────── */

export const log = {
  num: 'Εʹ',
  eyebrow: logbookFile.eyebrow,
  title: logbookFile.title,
  entries: milestones.map((m) => ({
    y: String(m.year),
    id: m.slug,
    h: { el: m.title, en: m.titleEn },
    el: m.text.el,
    en: m.text.en,
  })),
  inscription: logbookFile.inscription,
  inscriptionCap: logbookFile.inscriptionCap,
  portsTitle: logbookFile.portsTitle,
  ports: { el: logbookFile.ports.map((p) => p.el), en: logbookFile.ports.map((p) => p.en) },
};

export const logKinds: Record<string, T> = {
  exhibition: { el: 'Έκθεση', en: 'Exhibition' },
  honour: { el: 'Τιμή', en: 'Honour' },
  stamps: { el: 'Γραμματόσημα', en: 'Stamps' },
  prize: { el: 'Βραβείο', en: 'Prize' },
  mission: { el: 'Αποστολή', en: 'Mission' },
  museum: { el: 'Μουσείο', en: 'Museum' },
  film: { el: 'Ντοκιμαντέρ', en: 'Documentary' },
  research: { el: 'Έρευνα', en: 'Research' },
  visit: { el: 'Επίσκεψη', en: 'Visit' },
  lecture: { el: 'Διάλεξη', en: 'Lecture' },
};

/** per milestone (by its id): kind, the Academy stele, photographs (src = path in src/assets) */
export const logMeta: Record<string, { kind: string; stele?: boolean; prints?: { src: string; cap: T }[] }> =
  Object.fromEntries(
    milestones.map((m) => [
      m.slug,
      { kind: m.kind, stele: m.stele, prints: m.prints.map((p) => ({ src: p.image, cap: p.caption })) },
    ]),
  );

export const logUi = { view: I.photoView, viewer: I.photoViewer, prev: I.photoPrev, next: I.photoNext };

/* ── ΣΤʹ contact ───────────────────────────────────────────────────────────── */

export const contact = {
  num: 'ΣΤʹ',
  eyebrow: contactFile.eyebrow,
  title: contactFile.title,
  text: contactFile.text,
  write: contactFile.write,
  follow: contactFile.follow,
  docs: contactFile.docs,
  bio: contactFile.bio,
  cv: contactFile.cv,
};
