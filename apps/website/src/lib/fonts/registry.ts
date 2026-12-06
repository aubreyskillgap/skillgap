// Raw Google Fonts CDN links to avoid Turbopack font resolution issues
// See: https://github.com/vercel/next.js/issues/69263

// Google Fonts CDN URLs for the fonts we use
const GOOGLE_FONTS_CDN = {
  inter: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
  roboto: 'https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap',
  poppins: 'https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600&display=swap',
  geist: 'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap',
  geistMono: 'https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500;600;700&display=swap',
  jakarta: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap',
  nunito: 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700;800;900&display=swap',
  gabriela: 'https://fonts.googleapis.com/css2?family=Gabriela&display=swap',
  outfit: 'https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=swap',
  manrope: 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap',
  dmSans: 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&display=swap',
  greatVibes: 'https://fonts.googleapis.com/css2?family=Great+Vibes&display=swap',
};

// Import local fonts
import localFont from "next/font/local";

const generalSans = localFont({
  src: "../../assets/fonts/GeneralSans-Variable.ttf",
  variable: "--font-general-sans",
  display: "swap",
  weight: "200 800",
});

// Create font objects with CDN links
const createFontWithCdn = (fontFamily: string, variable: string, weight?: string) => {
  return {
    variable,
    subsets: [] as const,
    weight: weight as any,
    display: 'swap',
    preload: false,
    fallback: ['system-ui', 'sans-serif'],
    style: 'normal',
    adjustFontFallback: false,
    // @ts-ignore - We're adding custom property for our tracking
    __cdn: true,
    __fontFamily: fontFamily,
  };
};

const inter = createFontWithCdn("Inter, sans-serif", "--font-inter");
const jakarta = createFontWithCdn('"Plus Jakarta Sans", sans-serif', "--font-jakarta");
const roboto = createFontWithCdn('"Roboto", sans-serif', "--font-roboto");
const geist = createFontWithCdn('"Geist", sans-serif', "--font-geist");
const poppins = createFontWithCdn('"Poppins", sans-serif', "--font-poppins");
const outfit = createFontWithCdn('"Outfit", sans-serif', "--font-outfit");
const geistMono = createFontWithCdn('"Geist Mono", monospace', "--font-geist-mono");
const dmSans = createFontWithCdn('"DM Sans", sans-serif', "--font-dm-sans");
const nunito = createFontWithCdn('"Nunito", sans-serif', "--font-nunito");
const gabriela = createFontWithCdn('"Gabriela", serif', "--font-gabriela");
const manrope = createFontWithCdn('"Manrope", sans-serif', "--font-manrope");
const greatVibes = createFontWithCdn('"Great Vibes", cursive', "--font-great-vibes");

export const fontRegistry = {
  inter: {
    label: "Inter",
    font: inter,
  },
  roboto: {
    label: "Roboto",
    font: roboto,
  },
  poppins: {
    label: "Poppins",
    font: poppins,
  },
  geist: {
    label: "Geist",
    font: geist,
  },
  geistMono: {
    label: "Geist Mono",
    font: geistMono,
  },
  jakarta: {
    label: "Plus Jakarta Sans",
    font: jakarta,
  },
  nunito: {
    label: "Nunito",
    font: nunito,
  },
  gabriela: {
    label: "Gabriela",
    font: gabriela,
  },
  outfit: {
    label: "Outfit",
    font: outfit,
  },
  manrope: {
    label: "Manrope",
    font: manrope,
  },
  dmSans: {
    label: "DM Sans",
    font: dmSans,
  },
  greatVibes: {
    label: "Great Vibes",
    font: greatVibes,
  },
  generalSans: {
    label: "General Sans",
    font: generalSans,
  },
} as const;

export type FontKey = keyof typeof fontRegistry;

export const fontVars = (Object.values(fontRegistry) as Array<(typeof fontRegistry)[FontKey]>)
  .map((f) => f.font.variable)
  .join(" ");

export const fontOptions = (Object.entries(fontRegistry) as Array<[FontKey, (typeof fontRegistry)[FontKey]]>).map(
  ([key, f]) => ({
    key,
    label: f.label,
    variable: f.font.variable,
  }),
);
