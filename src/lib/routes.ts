/** One URL per chapter and language; the language switch keeps you on the same chapter. */
export type PageKey = 'home' | 'craft' | 'fleet' | 'trireme' | 'maker' | 'contact';

export const routes: Record<PageKey, { el: string; en: string }> = {
  home: { el: '/', en: '/en/' },
  craft: { el: '/techni/', en: '/en/craft/' },
  fleet: { el: '/stolos/', en: '/en/fleet/' },
  trireme: { el: '/trieris/', en: '/en/trireme/' },
  maker: { el: '/dimiourgos/', en: '/en/maker/' },
  contact: { el: '/epikoinonia/', en: '/en/contact/' },
};

/** reading order of the chapters (nav, menu, "next chapter") */
export const order: Exclude<PageKey, 'home'>[] = ['craft', 'fleet', 'trireme', 'maker', 'contact'];
