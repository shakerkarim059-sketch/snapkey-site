"use client";

import Link from "next/link";
import {siteImage} from "../lib/site-images.mjs";
import { EVENT_FEE_CENTS, SNAPKEY_TYPES, euro } from "../lib/snapkey-pricing.mjs";
import { useState, useEffect, useRef } from "react";

const snapkeyTypes = [
  {
    title: SNAPKEY_TYPES.basic.name,
    label: "Für viele Gäste",
    price: euro(SNAPKEY_TYPES.basic.price)+" / Stück",
    description:
      "Der leichte Einstieg für große Feiern. Klein, praktisch und perfekt, damit jeder Gast eure Erinnerungen teilen kann.",
    image: "/nfc-chip.jpg",
    points: ["Ideal für viele Gäste", "Tap + QR-Code", "Günstigste Variante"],
  },
  {
    title: SNAPKEY_TYPES.standard.name,
    label: "Am beliebtesten",
    price: euro(SNAPKEY_TYPES.standard.price)+" / Stück",
    description:
      "Eine elegante Karte im Hochzeitslook. Schlicht, hochwertig und perfekt für den Tisch, die Einladung oder als Gastgeschenk.",
    image: "/pvc-cards.jpg",
    points: ["Premium Kartenlook", "Ideal für Hochzeiten", "Persönliches Design"],
    featured: true,
  },
  {
    title: SNAPKEY_TYPES.premium.name,
    label: "Als Erinnerung",
    price: euro(SNAPKEY_TYPES.premium.price)+" / Stück",
    description:
      "Ein natürlicher Holzanhänger, der nach der Feier bleibt. Für Gäste, Familie oder besondere Momente.",
    image: "/wood-keychain.jpg",
    points: ["Natürliches Holz", "Sehr emotional", "Zum Mitnehmen"],
  },
];

const steps = [
  {
    title: "Event erstellen",
    text: "In wenigen Minuten legt ihr euer persönliches Eventalbum an — mit Namen, Datum und einem Look, der zu euch passt.",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 3v3M17 3v3M4.5 9.2h15M6.5 5h11A2.5 2.5 0 0 1 20 7.5v10A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-10A2.5 2.5 0 0 1 6.5 5Z" />
        <path d="m9.2 14 1.8 1.8 4-4" />
      </svg>
    ),
  },
  {
    title: "Snapkeys verteilen",
    text: "Legt die Snapkeys auf Tische, in Einladungen oder als Gastgeschenk aus. Gäste öffnen alles direkt per Tap oder QR-Code.",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8.5 8.5h7A3.5 3.5 0 0 1 19 12v0a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 5 12v0a3.5 3.5 0 0 1 3.5-3.5Z" />
        <path d="M9.5 12h5M12 9.5v5" />
        <path d="M3.5 6.5c1-1.4 2.4-2.4 4-3M20.5 17.5c-1 1.4-2.4 2.4-4 3" />
      </svg>
    ),
  },
  {
    title: "Gemeinsam sammeln",
    text: "Fotos und Videos von allen Gästen landen automatisch an einem Ort — übersichtlich, emotional und jederzeit abrufbar.",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4.5 7.5A2.5 2.5 0 0 1 7 5h10a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 17 19H7a2.5 2.5 0 0 1-2.5-2.5v-9Z" />
        <path d="m7 15 3.2-3.2a1.2 1.2 0 0 1 1.7 0L14 14l1-1a1.2 1.2 0 0 1 1.7 0L19.5 16" />
        <path d="M15.5 9.2h.01" />
      </svg>
    ),
  },
];

const features = [
  { icon: "📸", text: "Fotos & Videos" },
  { icon: "📱", text: "Ohne App" },
  { icon: "🔗", text: "Einfach teilen" },
  { icon: "👨‍👩‍👧‍👦", text: "Für jede Gruppe" },
  ...(process.env.NEXT_PUBLIC_SNAPKEY_VIDEO_GUESTBOOK_ENABLED==="true"?[{icon:"🎥",text:"Privates Video-Gästebuch"}]:[]),
];

const useCases = [
  { name: "Hochzeit", detail: process.env.NEXT_PUBLIC_SNAPKEY_VIDEO_GUESTBOOK_ENABLED==="true"?"Legt Snapkeys auf die Tische: Gäste sammeln Fotos und können euch private Wünsche und Ehe-Ratschläge per Video hinterlassen.":"Legt Snapkeys auf die Tische: Gäste können ihre eigenen Aufnahmen gemeinsam sammeln." },
  { name: "Geburtstag", detail: "Ein gemeinsames Album für spontane Erinnerungen von Familie und Freunden." },
  { name: "Urlaub", detail: "Teilt eure Urlaubsaufnahmen an einem Ort statt in mehreren Chats." },
  { name: "Taufe", detail: "Sammelt die Fotos der Familie in einem zugangsgeschützten Album." },
  { name: "Firmenfeier", detail: "Ermöglicht berechtigten Teilnehmenden, ihre Bilder zu einem Event beizutragen." },
  { name: "Familientreffen", detail: "Sammelt die Perspektiven eurer Familie und sichert die Originalbilder als ZIP." },
];

const faqs = [
  {
    question: "Brauchen unsere Gäste eine App?",
    answer:
      "Nein. Snapkey funktioniert komplett im Browser — egal ob iPhone oder Android. Einfach tippen oder QR-Code scannen und los geht's.",
  },
  {
    question: "Funktioniert das auch mit älteren Handys?",
    answer:
      "Ja. Bei älteren Geräten funktioniert der QR-Code als Alternative genauso einfach.",
  },
  {
    question: "Können wir Snapkey auch für andere Events nutzen?",
    answer:
      "Absolut. Neben Hochzeiten eignet sich Snapkey perfekt für Geburtstage, Jubiläen, Firmenevents oder Familientreffen.",
  },
  {
    question: "Wie lange bleiben die Fotos gespeichert?",
    answer:
      "30 Tage sind inklusive. Die Frist startet am Eventdatum (bei mehrtägigen Events am letzten Tag) oder mit der bezahlten Freischaltung, falls diese später erfolgt.",
  },
  {
    question: "Kann ich mein Album verlängern?",
    answer:
      "Ja. Als Gastgeber kannst du jeweils weitere 30 Tage für 4,99 € buchen. Es ist eine einmalige Zahlung, kein Abo und keine automatische Abbuchung. Sieben Tage vor Ablauf erhältst du eine Erinnerung per E-Mail.",
  },
  {
    question: "Kann ich alle Fotos und Videos herunterladen?",
    answer:
      "Ja. Als Album-Admin kannst du die Originaldateien als ZIP herunterladen. Große Alben werden in mehrere handliche ZIP-Teile aufgeteilt, damit auch der Download am Handy möglich ist.",
  },
  ...(process.env.NEXT_PUBLIC_SNAPKEY_VIDEO_GUESTBOOK_ENABLED==="true"?[{question:"Können unsere Gäste private Videobotschaften hinterlassen?",answer:"Ja. Ein privates Video-Gästebuch ist im Album enthalten. Die Fragen passen sich dem Anlass an, beispielsweise Hochzeit, Taufe, Geburtstag oder Familienfeier. Gäste können eine Frage beantworten oder eine eigene Botschaft hinterlassen. Nur die Gastgeber können die gesendeten Videos ansehen und separat als ZIP sichern. Pro Video sind bis zu 60 Sekunden und 25 MB möglich; bis zu 100 Botschaften mit insgesamt rund 1 GB Videospeicher pro Album sind enthalten."}]:[]),
  {
    question: "Was passiert, wenn das Album abläuft?",
    answer:
      "Der Zugang für Gäste endet nach der gebuchten Speicherzeit. Als Gastgeber hast du noch sieben Tage, um alle Originale herunterzuladen oder das Album erneut um 30 Tage zu verlängern. Nach Ende der Kulanzfrist werden die Albumdateien gelöscht, sofern keine laufende Verlängerung oder offene Bestellung entgegensteht.",
  },
];

function useInView(options = {}) {
  const ref = useRef(null);
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, ...options }
    );

    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return [ref, isInView];
}

export default function HomePage() {
  const [lightboxImage, setLightboxImage] = useState(null);
  const [lightboxAlt, setLightboxAlt] = useState("");
  const [scrolled, setScrolled] = useState(false);

  const [heroRef, heroInView] = useInView();
  const [stepsRef, stepsInView] = useInView();
  const [showcaseRef, showcaseInView] = useInView();
  const [productsRef, productsInView] = useInView();
  const [reviewsRef, reviewsInView] = useInView();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  function openImage(src, alt = "Bildvorschau") {
    setLightboxImage(src);
    setLightboxAlt(alt);
    document.body.style.overflow = "hidden";
  }

  function closeImage() {
    setLightboxImage(null);
    setLightboxAlt("");
    document.body.style.overflow = "";
  }

  useEffect(() => {
    const handleKey = (e) => e.key === "Escape" && closeImage();
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  return (
    <main className="snap-page">
      <style jsx global>{`


        :root {
          --bg: #faf8f5;
          --surface: #ffffff;
          --surface-elevated: #fffefe;
          --accent: #1a1612;
          --accent-soft: #2d251f;
          --text: #1a1612;
          --text-secondary: #6b5f54;
          --text-muted: #9a8d82;
          --border: #ebe5dd;
          --border-hover: #d4cbc0;
          --warm: #f5efe7;
          --warm-deep: #ebe2d5;
          --gold: #c9a76c;
          --gold-soft: #e8d9bb;
        }

        * {
          box-sizing: border-box;
        }

        html {
          scroll-behavior: smooth;
          -webkit-font-smoothing: antialiased;
          text-rendering: optimizeLegibility;
        }

        body {
          margin: 0;
          background: var(--bg);
          color: var(--text);
          font-family: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          line-height: 1.6;
        }

        button,
        input,
        textarea,
        select {
          font: inherit;
        }

        .snap-page {
          min-height: 100vh;
          overflow-x: hidden;
        }

        .container {
          width: min(1200px, calc(100% - 40px));
          margin: 0 auto;
        }

        .nav {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          z-index: 100;
          transition: all 0.3s ease;
        }

        .nav.scrolled {
          background: rgba(250, 248, 245, 0.92);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border-bottom: 1px solid var(--border);
        }

        .nav-inner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          height: 72px;
          padding: 0 20px;
          max-width: 1200px;
          margin: 0 auto;
        }

        .logo {
          font-size: 25px;
          font-weight: 800;
          color: var(--accent);
          text-decoration: none;
          letter-spacing: -0.04em;
        }

        .nav-links {
          display: none;
          gap: 32px;
        }

        .nav-link {
          color: var(--text-secondary);
          text-decoration: none;
          font-size: 14px;
          font-weight: 600;
          transition: color 0.2s;
        }

        .nav-link:hover {
          color: var(--text);
        }

        .nav-cta {
          display: flex;
          align-items: center;
          height: 44px;
          padding: 0 20px;
          background: var(--accent);
          color: #fff;
          text-decoration: none;
          font-size: 14px;
          font-weight: 700;
          border-radius: 100px;
          transition: all 0.2s;
        }

        .nav-cta:hover {
          background: var(--accent-soft);
          transform: translateY(-1px);
        }

        .hero {
          min-height: 100svh;
          display: flex;
          align-items: center;
          padding: 100px 0 60px;
          position: relative;
          overflow: hidden;
        }

        .hero::before {
          content: "";
          position: absolute;
          top: -50%;
          right: -20%;
          width: 80%;
          height: 120%;
          background: radial-gradient(ellipse, rgba(201, 167, 108, 0.08) 0%, transparent 70%);
          pointer-events: none;
        }

        .hero-grid {
          display: grid;
          gap: 48px;
          align-items: center;
        }

        .hero-content {
          opacity: 0;
          transform: translateY(30px);
          transition: all 0.8s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .hero-content.visible {
          opacity: 1;
          transform: translateY(0);
        }

        .hero-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 8px 16px;
          background: var(--warm);
          border: 1px solid var(--border);
          border-radius: 100px;
          font-size: 13px;
          font-weight: 700;
          color: var(--text-secondary);
          margin-bottom: 24px;
        }

        .hero-badge-dot {
          width: 6px;
          height: 6px;
          background: var(--gold);
          border-radius: 50%;
        }

        .hero-title {
          margin: 0;
          font-size: clamp(42px, 8vw, 72px);
          font-weight: 800;
          line-height: 1.02;
          letter-spacing: -0.06em;
          color: var(--accent);
        }

        .hero-title span {
          display: block;
          background: linear-gradient(135deg, var(--gold) 0%, #a88a4a 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }

        .hero-description {
          margin: 24px 0 0;
          font-size: 18px;
          line-height: 1.75;
          color: var(--text-secondary);
          max-width: 500px;
        }

        .hero-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
          margin-top: 32px;
        }

        .btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 56px;
          padding: 0 28px;
          font-size: 15px;
          font-weight: 700;
          border-radius: 100px;
          text-decoration: none;
          transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          cursor: pointer;
          border: none;
        }

        .btn-primary {
          background: var(--accent);
          color: #fff;
          box-shadow: 0 4px 24px rgba(26, 22, 18, 0.15);
        }

        .btn-primary:hover {
          background: var(--accent-soft);
          transform: translateY(-2px);
          box-shadow: 0 8px 32px rgba(26, 22, 18, 0.2);
        }

        .btn-secondary {
          background: var(--surface);
          color: var(--text);
          border: 1px solid var(--border);
        }

        .btn-secondary:hover {
          background: var(--warm);
          border-color: var(--border-hover);
        }

        .hero-features {
          display: flex;
          flex-wrap: wrap;
          gap: 16px;
          margin-top: 48px;
          padding-top: 32px;
          border-top: 1px solid var(--border);
        }

        .hero-feature {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 14px;
          font-weight: 600;
          color: var(--text-secondary);
        }

        .hero-feature-icon {
          width: 22px;
          height: 22px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: var(--warm);
          border: 1px solid var(--border);
          border-radius: 999px;
          color: var(--gold);
          font-size: 13px;
          font-weight: 800;
        }

        .hero-visual {
          position: relative;
          opacity: 0;
          transform: translateY(40px) scale(0.98);
          transition: all 1s cubic-bezier(0.16, 1, 0.3, 1) 0.2s;
        }

        .hero-visual.visible {
          opacity: 1;
          transform: translateY(0) scale(1);
        }

        .hero-image-wrapper {
          position: relative;
          border-radius: 24px;
          overflow: hidden;
          aspect-ratio: 4 / 3;
          box-shadow: 0 24px 80px rgba(26, 22, 18, 0.12), 0 0 0 1px rgba(26, 22, 18, 0.04);
          background: var(--warm);
        }

        .hero-image-wrapper::after,
        .product-image::after,
        .showcase-image::after {
          content: "Bild vergrößern";
          position: absolute;
          right: 14px;
          bottom: 14px;
          padding: 8px 12px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.9);
          color: var(--accent);
          font-size: 12px;
          font-weight: 800;
          opacity: 0;
          transform: translateY(6px);
          transition: all 0.25s ease;
          pointer-events: none;
          box-shadow: 0 8px 24px rgba(26, 22, 18, 0.12);
        }

        .hero-image-wrapper:hover::after,
        .product-image:hover::after,
        .showcase-image:hover::after {
          opacity: 1;
          transform: translateY(0);
        }

        .hero-image-wrapper img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          object-position: center;
          cursor: zoom-in;
          background: var(--warm);
          transition: transform 0.5s ease;
        }

        .hero-image-wrapper img:hover {
          transform: scale(1.02);
        }

        .hero-float {
          position: absolute;
          background: var(--surface);
          border-radius: 16px;
          padding: 16px 20px;
          box-shadow: 0 12px 40px rgba(26, 22, 18, 0.1), 0 0 0 1px rgba(26, 22, 18, 0.04);
          animation: float 4s ease-in-out infinite;
        }

        .hero-float-1 {
          top: 12%;
          right: -16px;
          animation-delay: 0s;
        }

        .hero-float-2 {
          bottom: 16%;
          left: -16px;
          animation-delay: 2s;
        }

        .hero-float-icon {
          font-size: 24px;
          margin-bottom: 4px;
        }

        .hero-float-text {
          font-size: 13px;
          font-weight: 800;
          color: var(--text);
        }

        .hero-float-sub {
          font-size: 11px;
          color: var(--text-muted);
        }

        @keyframes float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }

        .section {
          padding: 80px 0;
        }

        .section-header {
          text-align: center;
          max-width: 680px;
          margin: 0 auto 56px;
        }

        .section-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.1em;
          color: var(--gold);
          margin-bottom: 16px;
        }

        .section-title {
          margin: 0;
          font-size: clamp(32px, 5vw, 48px);
          font-weight: 800;
          line-height: 1.12;
          letter-spacing: -0.045em;
          color: var(--accent);
        }

        .section-description {
          margin: 16px 0 0;
          font-size: 17px;
          line-height: 1.75;
          color: var(--text-secondary);
        }

        .steps-wrapper,
        .showcase-wrapper,
        .products-wrapper,
        .reviews-wrapper {
          opacity: 0;
          transform: translateY(40px);
          transition: all 0.8s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .steps-wrapper.visible,
        .showcase-wrapper.visible,
        .products-wrapper.visible,
        .reviews-wrapper.visible {
          opacity: 1;
          transform: translateY(0);
        }

        .steps-grid {
          display: grid;
          gap: 20px;
        }

        .step-card {
          position: relative;
          padding: 32px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 20px;
          transition: all 0.3s ease;
        }

        .step-card:hover {
          border-color: var(--border-hover);
          transform: translateY(-4px);
          box-shadow: 0 16px 48px rgba(26, 22, 18, 0.08);
        }

        .step-icon {
          width: 54px;
          height: 54px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, var(--warm), #fff);
          border: 1px solid var(--border);
          border-radius: 16px;
          margin-bottom: 20px;
          color: var(--accent);
          box-shadow: inset 0 0 0 1px rgba(255,255,255,0.7);
        }

        .step-icon svg {
          width: 27px;
          height: 27px;
          fill: none;
          stroke: currentColor;
          stroke-width: 1.8;
          stroke-linecap: round;
          stroke-linejoin: round;
        }

        .step-number {
          position: absolute;
          top: 24px;
          right: 24px;
          font-size: 42px;
          font-weight: 800;
          color: var(--warm-deep);
          line-height: 1;
          letter-spacing: -0.04em;
        }

        .step-title {
          margin: 0 0 8px;
          font-size: 20px;
          font-weight: 800;
          color: var(--accent);
          letter-spacing: -0.02em;
        }

        .step-text {
          margin: 0;
          font-size: 15px;
          line-height: 1.7;
          color: var(--text-secondary);
        }

        .showcase {
          display: grid;
          gap: 0;
          background: var(--accent);
          border-radius: 28px;
          overflow: hidden;
        }

.showcase-image {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #241f1a;
}
        .showcase-image img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          object-position: center;
          cursor: zoom-in;
          transition: transform 0.5s ease;
        }

        .showcase-image img:hover {
          transform: scale(1.03);
        }

        .showcase-content {
          padding: 32px;
          color: #fff;
        }

        .showcase-eyebrow {
          font-size: 12px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.1em;
          color: var(--gold-soft);
          margin-bottom: 12px;
        }

        .showcase-title {
          margin: 0;
          font-size: clamp(28px, 5vw, 40px);
          font-weight: 800;
          line-height: 1.12;
          letter-spacing: -0.045em;
        }

        .showcase-text {
          margin: 16px 0 0;
          font-size: 16px;
          line-height: 1.75;
          color: rgba(255, 255, 255, 0.8);
        }

        .showcase-list {
          display: grid;
          gap: 12px;
          margin-top: 28px;
        }

        .showcase-list-item {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 15px;
          font-weight: 600;
        }

        .showcase-list-icon {
          width: 24px;
          height: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(255, 255, 255, 0.1);
          border-radius: 8px;
          font-size: 12px;
        }


        .guestbook-promo-panel {
          display:grid; grid-template-columns: minmax(0,1.05fr) minmax(0,0.95fr);
          gap: clamp(24px, 5vw, 64px); align-items:center;
          padding: clamp(24px,5vw,56px); border:1px solid var(--border);
          border-radius:28px; background:linear-gradient(135deg,var(--warm),var(--surface));
        }
        .guestbook-promo-copy { min-width:0; }
        .guestbook-promo-copy .section-title, .guestbook-promo-copy .section-description { text-align:left; margin-left:0; margin-right:0; }
        .guestbook-promo-benefits { padding:0; margin:24px 0; list-style:none; display:grid; gap:12px; }
        .guestbook-promo-benefits li { display:flex; gap:10px; align-items:flex-start; font-size:15px; font-weight:600; color:var(--text); }
        .guestbook-promo-benefits li::before { content:"✓"; color:var(--gold); font-weight:800; }
        .guestbook-promo-included { margin:0; font-size:13px; font-weight:600; color:var(--text-secondary); }
        .guestbook-promo-examples { display:grid; gap:12px; min-width:0; }
        .guestbook-example { display:flex; gap:14px; align-items:center; background:var(--surface); padding:16px; border:1px solid var(--border); border-radius:18px; }
        .guestbook-example > span { width:42px; height:42px; display:grid; place-items:center; flex:0 0 42px; background:var(--warm); border-radius:14px; font-size:20px; }
        .guestbook-example div { min-width:0; display:grid; gap:4px; }
        .guestbook-example small { color:var(--text-secondary); font-size:12px; font-weight:700; letter-spacing:.03em; }
        .guestbook-example strong { color:var(--text); font-size:15px; line-height:1.45; overflow-wrap:anywhere; }
        @media(max-width:760px){.guestbook-promo-panel{grid-template-columns:minmax(0,1fr);}.guestbook-example{padding:14px;}}

        .products-grid {
          display: grid;
          gap: 20px;
        }

        .product-card {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 24px;
          overflow: hidden;
          transition: all 0.3s ease;
        }

        .product-card:hover {
          border-color: var(--border-hover);
          box-shadow: 0 20px 60px rgba(26, 22, 18, 0.1);
        }

        .product-card.featured {
          border-color: var(--gold-soft);
          box-shadow: 0 0 0 1px var(--gold-soft);
        }

        .product-image {
          position: relative;
          aspect-ratio: 4 / 3;
          overflow: hidden;
          background: var(--warm);
        }

        .product-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center;
          cursor: zoom-in;
          transition: transform 0.5s ease;
        }

        .product-card:hover .product-image img {
          transform: scale(1.05);
        }

        .product-label {
          position: absolute;
          top: 16px;
          left: 16px;
          padding: 8px 14px;
          background: var(--surface);
          border-radius: 100px;
          font-size: 12px;
          font-weight: 800;
          color: var(--text);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
        }

        .product-card.featured .product-label {
          background: var(--gold);
          color: #fff;
        }

        .product-body {
          padding: 24px;
        }

        .product-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 12px;
        }

        .product-title {
          margin: 0;
          font-size: 22px;
          font-weight: 800;
          color: var(--accent);
          letter-spacing: -0.03em;
        }

        .product-price {
          flex-shrink: 0;
          padding: 6px 12px;
          background: var(--warm);
          border-radius: 8px;
          font-size: 13px;
          font-weight: 800;
          color: var(--text-secondary);
        }

        .product-description {
          margin: 0 0 16px;
          font-size: 14px;
          line-height: 1.7;
          color: var(--text-secondary);
        }

        .product-features {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .product-feature {
          padding: 6px 12px;
          background: var(--warm);
          border-radius: 8px;
          font-size: 12px;
          font-weight: 700;
          color: var(--text-secondary);
        }

        .pricing-info {
          margin-top: 32px;
          padding: 24px;
          background: var(--warm);
          border-radius: 16px;
          text-align: center;
        }

        .pricing-info p {
          margin: 0;
          font-size: 15px;
          color: var(--text-secondary);
        }

        .pricing-info strong {
          color: var(--text);
        }

        .reviews-grid {
          display: grid;
          gap: 18px;
        }

        .review-card {
          display: flex;
          flex-direction: column;
          min-height: 100%;
          padding: 26px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 22px;
          transition: all 0.25s ease;
        }

        .review-card:hover {
          border-color: var(--border-hover);
          transform: translateY(-3px);
          box-shadow: 0 16px 44px rgba(26, 22, 18, 0.07);
        }

        .review-stars {
          color: var(--gold);
          font-size: 18px;
          letter-spacing: 0.08em;
          margin-bottom: 16px;
        }

        .review-quote {
          margin: 0;
          color: var(--text);
          font-size: 15px;
          line-height: 1.75;
          font-weight: 500;
        }

        .review-author {
          margin-top: auto;
          padding-top: 20px;
          font-size: 14px;
          color: var(--text-muted);
        }

        .review-author strong {
          display: block;
          color: var(--accent);
          font-weight: 800;
          margin-bottom: 2px;
        }

        .faq-grid {
          display: grid;
          gap: 16px;
        }

        .faq-item {
          padding: 24px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 16px;
          transition: all 0.2s;
        }

        .faq-item:hover {
          border-color: var(--border-hover);
        }

        .faq-question {
          margin: 0 0 8px;
          font-size: 17px;
          font-weight: 800;
          color: var(--accent);
          letter-spacing: -0.02em;
        }

        .faq-answer {
          margin: 0;
          font-size: 15px;
          line-height: 1.7;
          color: var(--text-secondary);
        }

        .cta-section {
          padding: 80px 0;
        }

        .cta-card {
          position: relative;
          padding: 64px 32px;
          background: linear-gradient(135deg, var(--accent) 0%, var(--accent-soft) 100%);
          border-radius: 32px;
          text-align: center;
          overflow: hidden;
        }

        .cta-card::before {
          content: "";
          position: absolute;
          top: -50%;
          right: -30%;
          width: 80%;
          height: 150%;
          background: radial-gradient(ellipse, rgba(201, 167, 108, 0.15) 0%, transparent 60%);
          pointer-events: none;
        }

        .cta-title {
          position: relative;
          margin: 0;
          font-size: clamp(32px, 6vw, 52px);
          font-weight: 800;
          line-height: 1.08;
          letter-spacing: -0.05em;
          color: #fff;
        }

        .cta-text {
          position: relative;
          margin: 20px auto 0;
          max-width: 540px;
          font-size: 17px;
          line-height: 1.75;
          color: rgba(255, 255, 255, 0.8);
        }

        .cta-actions {
          position: relative;
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 12px;
          margin-top: 32px;
        }

        .btn-cta {
          background: #fff;
          color: var(--accent);
        }

        .btn-cta:hover {
          background: var(--warm);
          transform: translateY(-2px);
        }

        .btn-cta-secondary {
          background: rgba(255, 255, 255, 0.1);
          color: #fff;
          border: 1px solid rgba(255, 255, 255, 0.2);
        }

        .btn-cta-secondary:hover {
          background: rgba(255, 255, 255, 0.15);
        }

        .footer {
          padding: 32px 0 48px;
          border-top: 1px solid var(--border);
        }

        .footer-inner {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
          text-align: center;
        }

        .footer-links {
          display: flex;
          gap: 24px;
        }

        .footer-link {
          color: var(--text-secondary);
          text-decoration: none;
          font-size: 14px;
          font-weight: 600;
          transition: color 0.2s;
        }

        .footer-link:hover {
          color: var(--text);
        }

        .footer-copy {
          font-size: 13px;
          color: var(--text-muted);
        }

        .lightbox {
          position: fixed;
          inset: 0;
          z-index: 1000;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          background: rgba(26, 22, 18, 0.9);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          animation: fadeIn 0.2s ease;
        }

        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        .lightbox-content {
          position: relative;
          max-width: 94vw;
          max-height: 92vh;
          animation: scaleIn 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        }

        @keyframes scaleIn {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }

        .lightbox-image {
          display: block;
          max-width: 94vw;
          max-height: 88vh;
          width: auto;
          height: auto;
          object-fit: contain;
          border-radius: 16px;
          box-shadow: 0 32px 80px rgba(0, 0, 0, 0.4);
          background: var(--warm);
        }

        .lightbox-close {
          position: absolute;
          top: -12px;
          right: -12px;
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #fff;
          border: none;
          border-radius: 50%;
          font-size: 20px;
          cursor: pointer;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
          transition: transform 0.2s;
        }

        .lightbox-close:hover {
          transform: scale(1.1);
        }
.occasion-grid,
.occasion-card {
  all: unset;
}

.occasion-strip {
  display: flex;
  gap: 14px;
  overflow-x: auto;
  padding: 4px 4px 14px;
  scroll-snap-type: x mandatory;
  -webkit-overflow-scrolling: touch;
}

.occasion-strip::-webkit-scrollbar {
  display: none;
}

.occasion-pill-card {
  flex: 0 0 260px;
  scroll-snap-align: start;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 22px;
  box-shadow: 0 10px 30px rgba(26, 22, 18, 0.05);
}

.occasion-icon {
  width: 46px;
  height: 46px;
  flex: 0 0 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--warm);
  border-radius: 16px;
  font-size: 22px;
}

.occasion-pill-card strong {
  display: block;
  font-size: 16px;
  line-height: 1.2;
}

.occasion-pill-card small {
  display: block;
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.35;
}

@media (min-width: 768px) {
  .occasion-strip {
    justify-content: center;
    flex-wrap: wrap;
    overflow: visible;
  }

  .occasion-pill-card {
    flex: 0 1 300px;
  }
}
        @media (min-width: 768px) {
          .container {
            width: min(1200px, calc(100% - 80px));
          }

          .nav-links {
            display: flex;
          }

          .hero-grid {
            grid-template-columns: minmax(0, 1fr) minmax(360px, 1fr);
            gap: 64px;
          }

          .hero-visual {
            order: 2;
          }

          .section {
            padding: 120px 0;
          }

          .steps-grid {
            grid-template-columns: repeat(3, 1fr);
          }

          .showcase {
            grid-template-columns: minmax(0, 1.05fr) minmax(360px, 0.95fr);
            align-items: stretch;
          }

.showcase-image {
  min-height: auto;
  aspect-ratio: 16 / 9;
}

          .showcase-content {
            padding: 56px;
            display: flex;
            flex-direction: column;
            justify-content: center;
          }

          .products-grid {
            grid-template-columns: repeat(3, 1fr);
          }

          .reviews-grid {
            grid-template-columns: repeat(3, 1fr);
          }

          .faq-grid {
            grid-template-columns: repeat(2, 1fr);
          }

          .cta-card {
            padding: 80px 48px;
          }

          .footer-inner {
            flex-direction: row;
            justify-content: space-between;
          }
        }

@media (max-width: 767px) {
  .showcase-image img {
    object-fit: contain;
  }
}

        @media (max-width: 480px) {
          .container {
            width: calc(100% - 32px);
          }

          .nav-inner {
            height: 64px;
            padding: 0 16px;
          }

          .logo {
            font-size: 23px;
          }

          .nav-cta {
            height: 40px;
            padding: 0 14px;
            font-size: 13px;
          }

          .hero {
            padding-top: 84px;
          }

          .hero-float {
            display: none;
          }

          .btn {
            width: 100%;
          }

          .hero-image-wrapper::after,
          .product-image::after,
          .showcase-image::after {
            opacity: 1;
            transform: none;
          }
        }
      `}</style>

      <nav className={`nav ${scrolled ? "scrolled" : ""}`}>
        <div className="nav-inner">
          <Link href="/" className="logo">getsnapkey</Link>

<div className="nav-links">
  <a href="#occasions" className="nav-link">
    Anlässe
  </a>

  <a href="#how-it-works" className="nav-link">
    So funktioniert's
  </a>

  <a href="#products" className="nav-link">
    Varianten
  </a>

  <a href="#reviews" className="nav-link">
    Ideen für Events
  </a>

  <a href="#faq" className="nav-link">
    FAQ
  </a>
</div>

          <Link href="/event" className="nav-cta">Event erstellen</Link>
        </div>
      </nav>

      <section className="hero" ref={heroRef}>
        <div className="container">
          <div className="hero-grid">
            <div className={`hero-content ${heroInView ? "visible" : ""}`}>
              <div className="hero-badge">
                <span className="hero-badge-dot" />
                Für Hochzeiten & besondere Events
              </div>

              <h1 className="hero-title">
                Alle Erinnerungen.<br />
                <span>Ein gemeinsamer Ort.</span>
              </h1>

              <p className="hero-description">
              Fotos und Videos von Familie, Freunden und Gästen automatisch sammeln – für Hochzeiten, Geburtstage, Urlaube, Taufen, Jubiläen und besondere Momente.
              </p>

              <div className="hero-actions">
                <Link href="/event" className="btn btn-primary">
                  Event erstellen →
                </Link>
                <a href="#how-it-works" className="btn btn-secondary">
                  So funktioniert's
                </a>
              </div>

              <div className="hero-features">
                {features.map((f) => (
                  <div className="hero-feature" key={f.text}>
                    <span className="hero-feature-icon">{f.icon}</span>
                    {f.text}
                  </div>
                ))}
              </div>
            </div>

            <div className={`hero-visual ${heroInView ? "visible" : ""}`}>
              <div className="hero-image-wrapper">
                <img
                  {...siteImage("/hero-snapkey.jpg")}
                  sizes="(max-width: 700px) 94vw, 55vw"
                  fetchPriority="high" loading="eager" decoding="async"
                  alt="Snapkey bei einer Hochzeit"
                  onClick={() => openImage("/hero-snapkey.jpg", "Snapkey bei einer Hochzeit")}
                />
              </div>

              <div className="hero-float hero-float-1">
                <div className="hero-float-icon">📸</div>
                <div className="hero-float-text">Alle Fotos</div>
                <div className="hero-float-sub">in einem Album</div>
              </div>

              <div className="hero-float hero-float-2">
                <div className="hero-float-icon">✓</div>
                <div className="hero-float-text">Keine App nötig</div>
                <div className="hero-float-sub">Direkt im Browser</div>
              </div>
            </div>
          </div>
        </div>
      </section>
<section className="section" id="occasions">
  <div className="container">
    <div className="section-header">
      <div className="section-eyebrow">Für jeden Anlass</div>

      <h2 className="section-title">
        Ein Album für jede Art von Erinnerung
      </h2>

      <p className="section-description">
        Ob Hochzeit, Geburtstag oder Urlaub –
        alle Fotos und Videos landen an einem gemeinsamen Ort.
      </p>
    </div>

<div className="occasion-strip">
  {[
    ["💍", "Hochzeit", "Gäste sammeln Fotos & Videos"],
    ["🎂", "Geburtstag", "Alle Momente an einem Ort"],
    ["🕊️", "Taufe", "Familie einfach einbinden"],
    ["🎉", "Jubiläum", "Erinnerungen gemeinsam sichern"],
    ["✈️", "Urlaub", "Bilder statt Chat-Chaos"],
    ["👨‍👩‍👧‍👦", "Familienfeier", "Für alle Generationen"],
    ["🏢", "Firmenevent", "Team-Momente sammeln"],
  ].map(([icon, title, text]) => (
    <div className="occasion-pill-card" key={title}>
      <span className="occasion-icon">{icon}</span>
      <div>
        <strong>{title}</strong>
        <small>{text}</small>
      </div>
    </div>
  ))}
</div>
  </div>
</section>
      <section className="section" id="how-it-works" ref={stepsRef}>
        <div className="container">
          <div className="section-header">
            <div className="section-eyebrow">So funktioniert's</div>
            <h2 className="section-title">Drei Schritte zu eurem gemeinsamen Album</h2>
            <p className="section-description">
              Snapkey verbindet euer digitales Album mit einem physischen Zugang für alle Gäste.
            </p>
          </div>

          <div className={`steps-wrapper ${stepsInView ? "visible" : ""}`}>
            <div className="steps-grid">
              {steps.map((step, i) => (
                <article className="step-card" key={step.title}>
                  <div className="step-icon">{step.icon}</div>
                  <span className="step-number">0{i + 1}</span>
                  <h3 className="step-title">{step.title}</h3>
                  <p className="step-text">{step.text}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section" ref={showcaseRef}>
        <div className="container">
          <div className={`showcase-wrapper ${showcaseInView ? "visible" : ""}`}>
            <div className="showcase">
              <div className="showcase-image">
                <img
                  {...siteImage("/snapkey-products.jpg")}
                  sizes="(max-width: 700px) 94vw, 50vw"
                  loading="lazy" decoding="async"
                  alt="Snapkey Produkte"
                  onClick={() => openImage("/snapkey-products.jpg", "Snapkey Produkte")}
                />
              </div>

              <div className="showcase-content">
                <div className="showcase-eyebrow">Mehr als ein Fotoalbum</div>
                <h2 className="showcase-title">
                  Aus spontanen Momenten wird eine gemeinsame Geschichte.
                </h2>
                <p className="showcase-text">
                  Die besten Erinnerungen entstehen oft dann, wenn niemand darauf achtet.

Snapkey sammelt die Fotos und Videos aller Beteiligten automatisch in einem gemeinsamen Album – egal ob Hochzeit, Geburtstag, Urlaub, Taufe oder Firmenevent.

                </p>

                <div className="showcase-list">
                  <div className="showcase-list-item">
                    <span className="showcase-list-icon">✓</span>
                    Gäste brauchen keine App
                  </div>
                  <div className="showcase-list-item">
                    <span className="showcase-list-icon">✓</span>
                    Zugang per Tap oder QR-Code
                  </div>
                  <div className="showcase-list-item">
                    <span className="showcase-list-icon">✓</span>
                    Perfekt als Tischdetail oder Gastgeschenk
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>


      {process.env.NEXT_PUBLIC_SNAPKEY_VIDEO_GUESTBOOK_ENABLED==="true"&&(
        <section className="section video-guestbook-promo" id="video-gaestebuch" aria-labelledby="guestbook-promo-title">
          <div className="container">
            <div className="guestbook-promo-panel">
              <div className="guestbook-promo-copy">
                <div className="section-eyebrow">Neu · Privates Video-Gästebuch</div>
                <h2 className="section-title" id="guestbook-promo-title">Eure Gäste. Ihre Wünsche. Eure Erinnerungen.</h2>
                <p className="section-description">Fotos zeigen, wie es war. Stimmen erzählen, was es bedeutet hat. Eure Gäste nehmen persönliche Videobotschaften auf oder wählen ein Video aus. Ganz ohne zusätzliche App.</p>
                <ul className="guestbook-promo-benefits">
                  <li>Passende Fragen zu eurem Anlass</li>
                  <li>Nur für die Gastgeber sichtbar</li>
                  <li>Originalvideos separat herunterladen und behalten</li>
                </ul>
                <p className="guestbook-promo-included">Im digitalen Album enthalten · bis zu 100 Botschaften, insgesamt rund 1 GB</p>
              </div>
              <div className="guestbook-promo-examples" aria-label="Beispielfragen für eure Gäste">
                <div className="guestbook-example"><span aria-hidden="true">💍</span><div><small>Hochzeit</small><strong>„Welchen Rat gebt ihr uns für unsere Ehe?“</strong></div></div>
                <div className="guestbook-example"><span aria-hidden="true">🕊️</span><div><small>Taufe</small><strong>„Was wünschst du dem Kind für sein Leben?“</strong></div></div>
                <div className="guestbook-example"><span aria-hidden="true">👨‍👩‍👧‍👦</span><div><small>Familie</small><strong>„Welche gemeinsame Familienerinnerung bedeutet dir besonders viel?“</strong></div></div>
                <div className="guestbook-example"><span aria-hidden="true">🎂</span><div><small>Geburtstag</small><strong>„Was wünschst du dem Geburtstagskind für das neue Lebensjahr?“</strong></div></div>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="section" id="products" ref={productsRef}>
        <div className="container">
          <div className="section-header">
            <div className="section-eyebrow">Snapkey Varianten</div>
            <h2 className="section-title">Wählt den Zugang, der zu euch passt</h2>
            <p className="section-description">
              Vom günstigen Mini für viele Gäste bis zum Erinnerungsstück aus Holz.
            </p>
          </div>

          <div className={`products-wrapper ${productsInView ? "visible" : ""}`}>
            <div className="products-grid">
              {snapkeyTypes.map((product) => (
                <article
                  className={`product-card ${product.featured ? "featured" : ""}`}
                  key={product.title}
                >
                  <div className="product-image">
                    <img
                      {...siteImage(product.image)}
                      sizes="(max-width: 700px) 90vw, 32vw" loading="lazy" decoding="async"
                      alt={product.title}
                      onClick={() => openImage(product.image, product.title)}
                    />
                    <div className="product-label">{product.label}</div>
                  </div>

                  <div className="product-body">
                    <div className="product-header">
                      <h3 className="product-title">{product.title}</h3>
                      <div className="product-price">{product.price}</div>
                    </div>

                    <p className="product-description">{product.description}</p>

                    <div className="product-features">
                      {product.points.map((point) => (
                        <span className="product-feature" key={point}>{point}</span>
                      ))}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="pricing-info">
              <p>
                <strong>Eventseite für {euro(EVENT_FEE_CENTS)}</strong> + Snapkeys je nach Auswahl.
                Design und Farben lassen sich später anpassen.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="reviews" ref={reviewsRef}>
        <div className="container">
          <div className="section-header">
            <div className="section-eyebrow">Anwendungsbeispiele</div>
          <h2 className="section-title">
  So könnt ihr Snapkey nutzen
</h2>

          </div>

          <div className={`reviews-wrapper ${reviewsInView ? "visible" : ""}`}>
            <div className="reviews-grid">
              {useCases.map((review) => (
                <article className="review-card" key={review.name}>
                  <p className="review-quote">{review.detail}</p>
                  <div className="review-author">
                    <strong>{review.name}</strong>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="faq">
        <div className="container">
          <div className="section-header">
            <div className="section-eyebrow">Häufige Fragen</div>
            <h2 className="section-title">Einfach für euch. Einfach für eure Gäste.</h2>
          </div>

          <div className="faq-grid">
            {faqs.map((faq) => (
              <article className="faq-item" key={faq.question}>
                <h3 className="faq-question">{faq.question}</h3>
                <p className="faq-answer">{faq.answer}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cta-section">
        <div className="container">
          <div className="cta-card">
            <h2 className="cta-title">Bereit für Erinnerungen, die bleiben?</h2>
            <p className="cta-text">
              Erstellt euer Eventalbum, wählt eure Snapkeys und gebt euren Gästen
              einen einfachen Weg, Momente zu teilen.
            </p>

            <div className="cta-actions">
              <Link href="/event" className="btn btn-cta">
                Event erstellen →
              </Link>
              <a href="#products" className="btn btn-cta-secondary">
                Varianten ansehen
              </a>
            </div>
          </div>
        </div>
      </section>

      <footer className="footer">
        <div className="container">
          <div className="footer-inner">
            <div className="footer-links">
              <Link href="/impressum" className="footer-link">Impressum</Link>
              <Link href="/datenschutz" className="footer-link">Datenschutz</Link>
              <Link href="/widerruf" className="footer-link">Vertrag widerrufen</Link>
            </div>
            <div className="footer-copy">© 2026 snapkey</div>
          </div>
        </div>
      </footer>

      {lightboxImage && (
        <div className="lightbox" onClick={closeImage} role="dialog" aria-modal="true">
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <button
              className="lightbox-close"
              onClick={closeImage}
              aria-label="Schließen"
            >
              ×
            </button>
            <img
              src={lightboxImage}
              alt={lightboxAlt}
              className="lightbox-image"
            />
          </div>
        </div>
      )}
    </main>
  );
}
