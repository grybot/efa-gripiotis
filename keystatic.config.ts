/**
 * Keystatic — the content editor for the Grypiotis Collection site (admin at /keystatic).
 *
 * Content is saved as JSON in src/content/ and read by src/data/content.ts; photos the editor
 * uploads are saved in src/assets/ and optimised by Astro at build time.
 *
 * Storage: "local" in development (edits write straight to the files on disk); on the live site
 * (Railway) "github": every save is a commit to grybot/efa-gripiotis, and Railway redeploys.
 * GitHub mode needs the Keystatic GitHub App — run `PUBLIC_KEYSTATIC_STORAGE=github npm run dev`,
 * open /keystatic and follow "Create GitHub App"; it writes KEYSTATIC_GITHUB_CLIENT_ID,
 * KEYSTATIC_GITHUB_CLIENT_SECRET, KEYSTATIC_SECRET and PUBLIC_KEYSTATIC_GITHUB_APP_SLUG to .env —
 * the same four variables then go into the Railway service.
 *
 * What is deliberately NOT editable here: the order and number of ships in the procession, the
 * seven anatomy steps and the hero annotations' count — they are bound to drawings and animations.
 */
import { config, collection, fields, singleton } from '@keystatic/core';

const REPO = 'grybot/efa-gripiotis';
/** import.meta.env, not process.env: this file is also bundled for the browser */
const github = import.meta.env.PROD || import.meta.env.PUBLIC_KEYSTATIC_STORAGE === 'github';

/* ── field helpers ─────────────────────────────────────────────────────────── */

/** a text in both languages, side by side */
const t = (label: string, opts: { multiline?: boolean; description?: string } = {}) =>
  fields.object(
    {
      el: fields.text({ label: 'Ελληνικά', multiline: opts.multiline }),
      en: fields.text({ label: 'English', multiline: opts.multiline }),
    },
    { label, description: opts.description, layout: [6, 6] },
  );

/** a photo kept in src/assets/<dir>/ — the saved value is the path Astro imports it by */
const photo = (label: string, dir: string, description?: string) =>
  fields.image({
    label,
    description,
    directory: `src/assets/${dir}`,
    publicPath: `/src/assets/${dir}/`,
    validation: { isRequired: true },
  });

const json = { format: 'json' as const };

const kinds = [
  { label: 'Έκθεση', value: 'exhibition' },
  { label: 'Τιμή', value: 'honour' },
  { label: 'Βραβείο', value: 'prize' },
  { label: 'Γραμματόσημα', value: 'stamps' },
  { label: 'Αποστολή', value: 'mission' },
  { label: 'Μουσείο', value: 'museum' },
  { label: 'Ντοκιμαντέρ', value: 'film' },
  { label: 'Έρευνα', value: 'research' },
  { label: 'Επίσκεψη', value: 'visit' },
  { label: 'Διάλεξη', value: 'lecture' },
] as const;

/* ── config ────────────────────────────────────────────────────────────────── */

export default config({
  storage: github ? { kind: 'github', repo: REPO } : { kind: 'local' },
  locale: 'el-GR',
  ui: {
    brand: { name: 'Συλλογή Γρυπιώτη' },
    navigation: {
      'Σελίδες': ['home', 'craft', 'fleet', 'ships', 'anatomy', 'maker'],
      'Ημερολόγιο': ['logbook', 'milestones'],
      'Γενικά': ['site', 'contact', 'interface'],
    },
  },

  singletons: {
    site: singleton({
      label: 'Στοιχεία ιστότοπου',
      path: 'src/content/site',
      ...json,
      schema: {
        name: t('Όνομα'),
        sub: t('Υπότιτλος'),
        title: t('Τίτλος σελίδας (καρτέλα & αναζήτηση)'),
        description: t('Περιγραφή (αναζήτηση & κοινοποιήσεις)', { multiline: true }),
        email: fields.text({ label: 'Email επικοινωνίας' }),
        facebook: fields.url({ label: 'Facebook' }),
        youtube: fields.url({ label: 'YouTube' }),
        bioPdf: fields.url({ label: 'Βιογραφικό (PDF, ελληνικά)' }),
        cvPdf: fields.url({ label: 'CV (PDF, αγγλικά)' }),
        footerRights: t('Υποσέλιδο — κείμενο', { multiline: true }),
        footerTop: t('Υποσέλιδο — «πίσω στην αρχή»'),
      },
    }),

    home: singleton({
      label: 'Αρχική',
      path: 'src/content/home',
      ...json,
      schema: {
        kicker: t('Επάνω γραμμή'),
        titleLines: fields.array(t('Γραμμή'), {
          label: 'Τίτλος (τρεις γραμμές)',
          itemLabel: (p) => p.fields.el.value || 'Γραμμή',
          validation: { length: { min: 3, max: 3 } },
        }),
        lede: t('Εισαγωγή', { multiline: true }),
        cta: t('Κουμπί'),
        cue: t('Υπόδειξη κύλισης'),
        coords: t('Συντεταγμένες'),
        plate: t('Λεζάντα φωτογραφίας'),
        notes: fields.array(
          fields.object({
            term: fields.text({ label: 'Όρος (αρχαία)' }),
            note: t('Σημείωση'),
            x: fields.number({ label: 'Σημείο — x %', step: 0.1 }),
            y: fields.number({ label: 'Σημείο — y %', step: 0.1 }),
            lx: fields.number({ label: 'Ετικέτα — x %', step: 0.1 }),
            ly: fields.number({ label: 'Ετικέτα — y %', step: 0.1 }),
          }),
          {
            label: 'Σημειώσεις πάνω στην τριήρη',
            description: 'Οι θέσεις είναι ποσοστά πάνω στη φωτογραφία.',
            itemLabel: (p) => p.fields.term.value || 'Σημείωση',
            validation: { length: { min: 5, max: 5 } },
          },
        ),
        marquee: fields.array(t('Πλοίο'), {
          label: 'Ταινία με ονόματα πλοίων',
          itemLabel: (p) => p.fields.el.value || 'Πλοίο',
        }),
        chaptersEyebrow: t('Κεφάλαια — επικεφαλίδα'),
        chapters: fields.object(
          {
            craft: fields.object({ title: t('Τίτλος'), text: t('Κείμενο', { multiline: true }) }, { label: 'Αʹ Η Τέχνη' }),
            fleet: fields.object({ title: t('Τίτλος'), text: t('Κείμενο', { multiline: true }) }, { label: 'Βʹ Ο Στόλος' }),
            trireme: fields.object({ title: t('Τίτλος'), text: t('Κείμενο', { multiline: true }) }, { label: 'Γʹ Η Τριήρης' }),
            maker: fields.object({ title: t('Τίτλος'), text: t('Κείμενο', { multiline: true }) }, { label: 'Δʹ Ο Δημιουργός' }),
            contact: fields.object({ title: t('Τίτλος'), text: t('Κείμενο', { multiline: true }) }, { label: 'Επικοινωνία' }),
          },
          { label: 'Κάρτες κεφαλαίων' },
        ),
      },
    }),

    craft: singleton({
      label: 'Αʹ Η Τέχνη',
      path: 'src/content/craft',
      ...json,
      schema: {
        eyebrow: t('Επικεφαλίδα'),
        title: t('Τίτλος'),
        intro: t('Εισαγωγή', { multiline: true }),
        statement: t('Δήλωση (μεγάλα γράμματα)', { multiline: true }),
        principles: fields.array(
          fields.object({ title: t('Τίτλος'), text: t('Κείμενο', { multiline: true }) }),
          { label: 'Αρχές', itemLabel: (p) => p.fields.title.fields.el.value || 'Αρχή' },
        ),
        figures: fields.array(
          fields.object({ image: photo('Φωτογραφία', 'craft'), caption: t('Λεζάντα') }),
          {
            label: 'Φωτογραφίες (κολάζ)',
            itemLabel: (p) => p.fields.caption.fields.el.value || 'Φωτογραφία',
            validation: { length: { min: 4, max: 4 } },
          },
        ),
        quote: t('Απόφθεγμα', { multiline: true }),
      },
    }),

    fleet: singleton({
      label: 'Βʹ Ο Στόλος',
      path: 'src/content/fleet',
      ...json,
      schema: {
        eyebrow: t('Επικεφαλίδα'),
        title: t('Τίτλος'),
        intro: t('Εισαγωγή', { multiline: true }),
        next: fields.object(
          {
            label: t('Ετικέτα'),
            name: t('Όνομα'),
            short: t('Σύντομο όνομα (στη ρότα)'),
            era: t('Εποχή'),
            text: t('Κείμενο', { multiline: true }),
          },
          { label: 'Το πλοίο στο ναυπηγείο (τελευταίος σταθμός)' },
        ),
      },
    }),

    anatomy: singleton({
      label: 'Γʹ Η Τριήρης',
      path: 'src/content/anatomy',
      ...json,
      schema: {
        eyebrow: t('Επικεφαλίδα'),
        steps: fields.array(
          fields.object({ title: t('Τίτλος'), text: t('Κείμενο', { multiline: true }) }),
          {
            label: 'Τα επτά βήματα',
            description: 'Κάθε βήμα συνδέεται με μια κίνηση της κάμερας — ο αριθμός τους μένει σταθερός.',
            itemLabel: (p) => p.fields.title.fields.el.value || 'Βήμα',
            validation: { length: { min: 7, max: 7 } },
          },
        ),
        xsecCaption: t('Εγκάρσια τομή — λεζάντα'),
        tiers: fields.array(
          fields.object({
            n: fields.integer({ label: 'Κωπηλάτες' }),
            el: fields.text({ label: 'Ελληνικά' }),
            en: fields.text({ label: 'English' }),
          }),
          { label: 'Σειρές κωπηλατών', itemLabel: (p) => p.fields.el.value || 'Σειρά', validation: { length: { min: 3, max: 3 } } },
        ),
        facts: fields.array(
          fields.object({ v: fields.text({ label: 'Αριθμός' }), u: t('Μονάδα') }),
          { label: 'Αριθμοί', itemLabel: (p) => p.fields.v.value || 'Αριθμός', validation: { length: { min: 2, max: 2 } } },
        ),
      },
    }),

    maker: singleton({
      label: 'Δʹ Ο Δημιουργός',
      path: 'src/content/maker',
      ...json,
      schema: {
        eyebrow: t('Επικεφαλίδα'),
        name: t('Όνομα'),
        role: t('Ιδιότητα'),
        portraitAlt: t('Περιγραφή πορτρέτου (για τυφλούς αναγνώστες)', { multiline: true }),
        bio: fields.array(t('Παράγραφος', { multiline: true }), {
          label: 'Βιογραφία',
          itemLabel: (p) => (p.fields.el.value || 'Παράγραφος').slice(0, 60),
        }),
        stats: fields.array(
          fields.object({
            v: fields.integer({ label: 'Αριθμός' }),
            pre: fields.text({ label: 'Πρόθεμα (π.χ. ~)' }),
            label: t('Περιγραφή'),
          }),
          { label: 'Αριθμοί', itemLabel: (p) => `${p.fields.pre.value}${p.fields.v.value ?? ''} ${p.fields.label.fields.el.value}` },
        ),
      },
    }),

    logbook: singleton({
      label: 'Ημερολόγιο — γενικά',
      path: 'src/content/logbook',
      ...json,
      schema: {
        eyebrow: t('Επικεφαλίδα'),
        title: t('Τίτλος'),
        inscription: fields.array(fields.text({ label: 'Γραμμή' }), {
          label: 'Επιγραφή της Ακαδημίας (στήλη)',
          itemLabel: (p) => p.value || 'Γραμμή',
        }),
        inscriptionCap: t('Λεζάντα επιγραφής'),
        portsTitle: t('Λιμάνια — τίτλος'),
        ports: fields.array(t('Λιμάνι'), { label: 'Λιμάνια της συλλογής', itemLabel: (p) => p.fields.el.value || 'Λιμάνι' }),
      },
    }),

    contact: singleton({
      label: 'Επικοινωνία',
      path: 'src/content/contact',
      ...json,
      schema: {
        eyebrow: t('Επικεφαλίδα'),
        title: t('Τίτλος'),
        text: t('Κείμενο', { multiline: true }),
        write: t('«Γράψτε μας»'),
        follow: t('«Ακολουθήστε»'),
        docs: t('«Έγγραφα»'),
        bio: t('Σύνδεσμος βιογραφικού'),
        cv: t('Σύνδεσμος CV'),
      },
    }),

    interface: singleton({
      label: 'Μενού & μικρά κείμενα',
      path: 'src/content/interface',
      ...json,
      schema: {
        nav: fields.object(
          {
            craft: t('Η Τέχνη'),
            fleet: t('Ο Στόλος'),
            trireme: t('Τριήρης'),
            maker: t('Ο Δημιουργός'),
            log: t('Ημερολόγιο'),
            contact: t('Επικοινωνία'),
          },
          { label: 'Μενού' },
        ),
        menu: t('«Μενού»'),
        close: t('«Κλείσιμο»'),
        skip: t('«Μετάβαση στο περιεχόμενο»'),
        langSwitch: t('Αλλαγή γλώσσας — πλήρες'),
        langShort: t('Αλλαγή γλώσσας — σύντομο'),
        loading: t('Οθόνη φόρτωσης'),
        nextChapter: t('«Επόμενο κεφάλαιο»'),
        openChapter: t('«Άνοιγμα κεφαλαίου»'),
        voyageHint: t('Στόλος — υπόδειξη'),
        voyageRoute: t('Στόλος — ετικέτα ρότας'),
        dossierOpen: t('«Ο φάκελος του πλοίου»'),
        dossierPhotos: t('Φάκελος — «Φωτογραφίες»'),
        photoView: t('Ημερολόγιο — «Προβολή φωτογραφίας»'),
        photoViewer: t('Ημερολόγιο — τίτλος προβολής'),
        photoPrev: t('«Προηγούμενη»'),
        photoNext: t('«Επόμενη»'),
      },
    }),
  },

  collections: {
    ships: collection({
      label: 'Πλοία της πομπής',
      path: 'src/content/ships/*',
      slugField: 'name',
      ...json,
      schema: {
        name: fields.slug({
          name: { label: 'Όνομα — Ελληνικά' },
          slug: {
            label: 'Αναγνωριστικό',
            description: 'Μην το αλλάζετε: συνδέει το πλοίο με τη σιλουέτα και την αποκομμένη φωτογραφία της πομπής.',
          },
        }),
        nameEn: fields.text({ label: 'Όνομα — English' }),
        short: t('Σύντομο όνομα (στη ρότα)'),
        era: t('Εποχή'),
        text: t('Κείμενο στην πινακίδα', { multiline: true }),
        spec: t('Διαστάσεις (προαιρετικό)'),
        facts: fields.array(fields.object({ k: t('Τίτλος'), v: t('Τιμή') }, { layout: [12, 12] }), {
          label: 'Στοιχεία (το πρώτο είναι η εποχή)',
          itemLabel: (p) => `${p.fields.k.fields.el.value}: ${p.fields.v.fields.el.value}`,
        }),
        more: t('Ιστορικό (φάκελος του πλοίου)', { multiline: true }),
        gallery: fields.array(photo('Φωτογραφία', 'ships'), {
          label: 'Φωτογραφίες του ομοιώματος',
          itemLabel: (p) => p.value?.filename ?? 'Φωτογραφία',
          validation: { length: { min: 1 } },
        }),
      },
    }),

    milestones: collection({
      label: 'Σταθμοί',
      path: 'src/content/milestones/*',
      slugField: 'title',
      ...json,
      columns: ['year', 'order', 'kind'],
      schema: {
        title: fields.slug({
          name: { label: 'Τίτλος — Ελληνικά' },
          slug: { label: 'Αναγνωριστικό', description: 'Ξεκινήστε με τη χρονιά, π.χ. 2019-iaponia' },
        }),
        titleEn: fields.text({ label: 'Τίτλος — English' }),
        year: fields.text({
          label: 'Χρονιά',
          validation: { isRequired: true, pattern: { regex: /^\d{4}$/, message: 'Τέσσερα ψηφία, π.χ. 2019' } },
        }),
        order: fields.integer({
          label: 'Σειρά μέσα στη χρονιά',
          description: '1 για τον πρώτο σταθμό της χρονιάς, 2 για τον επόμενο…',
          defaultValue: 1,
        }),
        kind: fields.select({ label: 'Είδος', options: kinds, defaultValue: 'honour' }),
        text: t('Κείμενο', { multiline: true }),
        stele: fields.checkbox({
          label: 'Με την επιγραφή της Ακαδημίας',
          description: 'Δείχνει δίπλα στη φωτογραφία τη στήλη με την επιγραφή (Ημερολόγιο — γενικά).',
        }),
        prints: fields.array(
          fields.object({ image: photo('Φωτογραφία', 'log'), caption: t('Λεζάντα') }),
          { label: 'Φωτογραφίες', itemLabel: (p) => p.fields.caption.fields.el.value || 'Φωτογραφία' },
        ),
      },
    }),
  },
});
