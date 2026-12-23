import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import { LanguageProvider } from "@/context/LanguageContext";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { Analytics } from "@/components/Analytics";
import { getSiteUrl } from "@/lib/site-url";
import pkg from "../../package.json";
import "./globals.css";

// ── SEO + Social sharing metadata ────────────────────────────────────────────
// metadataBase is REQUIRED for relative OG image paths to resolve. Without it,
// link previews on X / Discord / WhatsApp show nothing — killing the
// "share → visit → vote" marketing funnel at the click-through step.
//
// DYNAMIC URL: the site URL is resolved via @/lib/site-url, which checks
// NEXT_PUBLIC_APP_URL → NEXT_PUBLIC_SITE_URL → fallback. This ensures all
// og:url / og:image / JSON-LD URLs resolve to the ACTUAL deployment domain,
// not a hardcoded fan-pulse.fly.dev string. Set NEXT_PUBLIC_APP_URL in .env
// to the real deployment URL.
const siteUrl = getSiteUrl();
const description = "Follow Premier League fixtures and results, vote on your club’s mood and compare Fantasy Premier League players.";
const appCommit =
  process.env.RENDER_GIT_COMMIT?.slice(0, 7) ||
  process.env.NEXT_PUBLIC_APP_COMMIT?.slice(0, 7) ||
  "";
const appVersion = appCommit ? `${pkg.version}+${appCommit}` : pkg.version;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Fan Pulse — Premier League fixtures and fan votes",
    template: "%s · Fan Pulse",
  },
  description,
  other: {
    "app-version": appVersion,
  },
  keywords: [
    "Fan Pulse",
    "Premier League",
    "Fantasy Premier League",
    "fan sentiment",
    "football",
    "soccer",
    "player ratings",
    "fan mood",
    "match results",
  ],
  authors: [{ name: "Fan Pulse" }],
  icons: {
    // Fan Pulse bolt logo — locally hosted (no external CDN dependency).
    // icon.svg = purple #6C2BD9 rounded square + white lightning bolt.
    // apple-touch-icon.png = 180×180 PNG version for iOS home screen.
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    title: "Fan Pulse — Premier League fixtures and fan votes",
    description,
    siteName: "Fan Pulse",
    // OG image is generated dynamically by src/app/opengraph-image.tsx
    // (Next.js file convention — automatically injected as og:image).
    // The dynamic version bakes the site URL into the image for SEO/brand recall.
  },
  twitter: {
    card: "summary_large_image",
    title: "Fan Pulse — Premier League fixtures and fan votes",
    description,
    // Twitter image is generated dynamically by src/app/twitter-image.tsx
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1A1A1A" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // JSON-LD structured data — helps Google/Bing understand this is a web app,
  // improves rich-result eligibility, and bakes the URL into the page's
  // semantic markup (separate from <meta> tags). This is the #1 on-page SEO
  // signal after <title>.
  //
  // Both WebApplication.url and publisher.url use the DYNAMIC siteUrl (resolved
  // from NEXT_PUBLIC_APP_URL → NEXT_PUBLIC_SITE_URL → fallback) so structured
  // data always points at the real deployment domain.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Fan Pulse",
    url: siteUrl,
    description,
    applicationCategory: "SportsApplication",
    operatingSystem: "Web",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    publisher: {
      "@type": "Organization",
      name: "Fan Pulse",
      url: siteUrl,
    },
    about: {
      "@type": "Thing",
      name: "Premier League",
    },
    keywords: [
      "Fan Pulse",
      "Premier League",
      "Fantasy Premier League",
      "fan sentiment",
      "football",
      "soccer",
      "player ratings",
      "fan mood",
    ].join(", "),
  };

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* JSON-LD structured data — dynamic siteUrl for WebApplication.url + publisher.url */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {/* Fan Pulse bolt icon — locally hosted SVG (purple #6C2BD9 + white lightning bolt). */}
        <link rel="icon" type="image/svg+xml" href="/icon.svg" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </head>
      <body
        className="antialiased bg-background text-foreground"
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          <LanguageProvider>
            {children}
            <SonnerToaster position="bottom-center" richColors />
            <Analytics />
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
