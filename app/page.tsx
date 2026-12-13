import Script from "next/script";
import { portfolioMarkup } from "./portfolio-markup";

export default function Home() {
  return <>
    <div id="portfolio-root" dangerouslySetInnerHTML={{ __html: portfolioMarkup }} />
    <Script src="/portfolio-assets/mobile-navigation.js" strategy="afterInteractive" />
    <Script src="/portfolio-assets/color-mode.js" strategy="afterInteractive" />
    <Script src="/portfolio-assets/portfolio.js" strategy="afterInteractive" />
  </>;
}
