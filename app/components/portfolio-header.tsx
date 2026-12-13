"use client";

import { useEffect, useRef, useState } from "react";

const sections = [
  ["work", "Project vault"],
  ["about", "About"],
  ["experience", "Experience"],
  ["skills", "Technical stack"],
  ["sticker-sandbox", "Sticker sandbox"],
  ["education", "Education"],
  ["contact", "Contact"],
] as const;

function Arrow() {
  return <svg className="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M6 18 18 6M6 6h12v12" /></svg>;
}

export default function PortfolioHeader() {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dismissOutside = (event: MouseEvent) => {
      if (menu.current && !menu.current.contains(event.target as Node)) setOpen(false);
    };
    const dismissEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && toggle.current?.getAttribute("aria-expanded") === "true") {
        setOpen(false);
        toggle.current.focus();
      }
    };
    const breakpoint = window.matchMedia("(max-width: 850px)");
    const dismissResize = () => setOpen(false);
    document.addEventListener("click", dismissOutside);
    document.addEventListener("keydown", dismissEscape);
    if (breakpoint.addEventListener) breakpoint.addEventListener("change", dismissResize);
    else breakpoint.addListener(dismissResize);
    return () => {
      document.removeEventListener("click", dismissOutside);
      document.removeEventListener("keydown", dismissEscape);
      if (breakpoint.removeEventListener) breakpoint.removeEventListener("change", dismissResize);
      else breakpoint.removeListener(dismissResize);
    };
  }, []);

  return <>
    <a className="skip" href="#work">Skip to work</a>
    <header className="nav wrap">
      <a className="brand" href="#" aria-label="Anurag Paul home"><img src="/portfolio-assets/anurag-illustration.png" alt="Anurag Paul" width="48" height="48" /></a>
      <nav className="desktop-navigation" aria-label="Main navigation">
        {sections.slice(0, 5).map(([id, label]) => <a key={id} href={`#${id}`}>{label === "Technical stack" ? "Stack" : label === "Sticker sandbox" ? "Sandbox" : label}</a>)}
      </nav>
      <div className="nav-end">
        <a className="availability" href="#contact"><i aria-hidden="true" /> Open to work <span aria-hidden="true"><Arrow /></span></a>
        <a className="nav-contact" href="#contact">Let’s talk <span><Arrow /></span></a>
      </div>
      <div className="mobile-navigation" data-open={String(open)} ref={menu}>
        <button className="mobile-menu-toggle" type="button" aria-expanded={open} aria-controls="mobile-navigation-links" ref={toggle} onClick={() => setOpen(value => !value)}>
          <span>{open ? "Close" : "Menu"}</span>
          <svg className="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false"><path d={open ? "m6 6 12 12M18 6 6 18" : "M4 6h16M4 12h16M4 18h16"} /></svg>
        </button>
        <nav id="mobile-navigation-links" aria-label="Mobile navigation" hidden={!open}>
          {sections.map(([id, label]) => <a key={id} href={`#${id}`} onClick={() => setOpen(false)}>{label}<span aria-hidden="true"><Arrow /></span></a>)}
        </nav>
      </div>
    </header>
  </>;
}
