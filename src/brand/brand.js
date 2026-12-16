// Brand identity. A clone edits this file, src/brand/tokens.css and the files in public/brand/ (BRANDING.md).
// Plain data without imports: vite.config.js reads it for index.html.
export const brand = {
  name: 'Mexi',
  legalOperator: '[Pengelola Mexi — belum ditetapkan]',
  legalOperatorNotice: 'Identitas pengelola Mexi masih berupa placeholder dan perlu dilengkapi. Maxloan adalah layanan terpisah dalam RE/MAX Indonesia yang dikelola PT Signature Properties.',
  logo: '/mexi-logo-horizontal-color.svg',
  logoWhite: '/mexi-logo-horizontal-white.svg',
  // Public site; the logo on the sign-in pages links back to it.
  site: 'https://mexi.id',
  favicon: '/brand/favicon.svg',
  // Illustrations and photos inside the app. The last two have no background of their own: put them on `bg-muted`.
  art: {
    house: '/brand/dashboard/rumah.webp',
    rate: '/brand/dashboard/bunga.webp',
    takeover: '/brand/dashboard/take-over.webp',
    move: '/brand/dashboard/bandingkan.webp',
    reading: '/brand/dashboard/foto-membaca.webp',
    family: '/brand/auth-ayah-anak.webp',
    newLoan: '/brand/dashboard/kpr-baru.webp',
    topup: '/brand/dashboard/dana-tambahan.webp',
  },
  // Left end of the desktop top bar; the admin shell shows the staff role under the logo.
  tagline: 'Ruang KPR',
  // <meta name="theme-color">. Same value as --primary in tokens.css.
  themeColor: '#003539',
  // Must load every family in tokens.css (--body-font, --heading-font) with weights 400–800, then those of auth.css.
  fontsUrl: 'https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400..800&family=Newsreader:opsz,wght@6..72,400&display=swap',
  // Existing support inbox kept after the rename: everything about email is on hold.
  supportEmail: 'cs@ruangkpr.id',
  // Consultation booking page until an admin sets one in Konfigurasi → Kontak CS.
  bookingUrl: 'https://cal.com/creative-karsindo-wr7vhx/konsultasi-kpr',
}

// Files every brand ships in public/brand/ (same names; sizes in BRANDING.md). brand.test.js checks they exist.
export const BRAND_FILES = [
  '../mexi-logo-horizontal-color.svg',
  '../mexi-logo-horizontal-white.svg',
  'logo.svg',
  'favicon.svg',
  'auth-pasangan.webp',
  'auth-ayah-anak.webp',
  'dashboard/rumah.webp',
  'dashboard/bunga.webp',
  'dashboard/take-over.webp',
  'dashboard/bandingkan.webp',
  'dashboard/foto-membaca.webp',
  'dashboard/kpr-baru.webp',
  'dashboard/dana-tambahan.webp',
]
