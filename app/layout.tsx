import type { Metadata, Viewport } from "next";
import "./globals.css";
import { profile } from "@/lib/data";

const siteUrl = "https://anuragpaul.is-a.dev";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  alternates: { canonical: siteUrl },
  verification: { google: "1QXJVPPqwW9jMj_nQ8mSESLN5CLRmIbunZB6QrEt_XQ" },
  title: {
    default: `${profile.name} — AI/ML Developer & Full Stack Engineer`,
    template: `%s — ${profile.name}`,
  },
  description: profile.tagline,
  keywords: [
    "Anurag Paul",
    "AI/ML Developer",
    "Full Stack Developer",
    "Machine Learning Engineer",
    "IEEE Information Theory Society",
    "Google Student Ambassador",
    "Next.js Developer",
    "Portfolio",
  ],
  authors: [{ name: profile.name, url: siteUrl }],
  creator: profile.name,
  openGraph: {
    type: "website",
    url: siteUrl,
    title: `${profile.name} — AI/ML Developer & Full Stack Engineer`,
    description: profile.tagline,
    siteName: profile.name,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: profile.name }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${profile.name} — AI/ML Developer & Full Stack Engineer`,
    description: profile.tagline,
    images: ["/og-image.png"],
  },
  robots: { index: true, follow: true },
  icons: {
    icon: { url: "/portfolio-assets/portrait-circle.svg", type: "image/svg+xml" },
    apple: { url: "/portfolio-assets/anurag-illustration.png", type: "image/png" },
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: profile.name,
    email: profile.email,
    url: siteUrl,
    jobTitle: "AI/ML Developer & Full Stack Engineer",
    sameAs: [profile.github, profile.linkedin],
    alumniOf: {
      "@type": "CollegeOrUniversity",
      name: "Sai Vidya Institute of Technology",
    },
  };

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `(function(){var mode;try{mode=localStorage.getItem('portfolio-color-mode')}catch(e){}if(mode!=='light'&&mode!=='dark')mode=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.colorMode=mode;})();` }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body data-theme="brutalist">
        {children}
      </body>
    </html>
  );
}
