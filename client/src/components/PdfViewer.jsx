// client/src/components/PdfViewer.jsx
// Shows a PDF inside DocChat (pop-up window), so it never depends on the browser's own PDF setting.
// Later (stage 8) a citation like "Employee Handbook, page 14" will open this with initialPage={14}.

import { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { CloseIcon, DownloadIcon, PlusIcon, MinusIcon } from "./Icons";

// pdf.js does the heavy reading in a background "worker" so the page never freezes
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

// One page. It only paints its canvas when it is close to the screen, so a 300-page PDF stays fast.
function PdfPage({ pdf, pageNumber, scale, fallbackSize }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [size, setSize] = useState(null);

  useEffect(() => {
    const el = wrapRef.current;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: "700px 0px",
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let task = null;

    (async () => {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale });
      if (cancelled) return;
      setSize({ width: viewport.width, height: viewport.height });
      if (!visible) return;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ratio = window.devicePixelRatio || 1;          // sharper text on high-resolution screens
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);

      task = page.render({
        canvas,
        canvasContext: canvas.getContext("2d"),
        viewport,
        transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
      });
      await task.promise;
    })().catch((err) => {
      if (err?.name !== "RenderingCancelledException") console.error("PDF page failed:", err);
    });

    return () => {
      cancelled = true;
      if (task) task.cancel();
    };
  }, [pdf, pageNumber, scale, visible]);

  const box = size || fallbackSize;
  return (
    <div ref={wrapRef} className="pdf-page" data-page={pageNumber} style={{ width: box.width, height: box.height }}>
      <canvas ref={canvasRef} style={{ width: box.width, height: box.height }} />
    </div>
  );
}

export default function PdfViewer({ title, data, initialPage = 1, onClose, onDownload }) {
  const scrollRef = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [error, setError] = useState("");
  const [baseScale, setBaseScale] = useState(1);        // makes page 1 exactly fit the window width
  const [zoom, setZoom] = useState(1);                  // the user's +/- on top of that
  const [current, setCurrent] = useState(initialPage);
  const [fallback, setFallback] = useState({ width: 600, height: 780 });

  // Load the PDF
  useEffect(() => {
    // pdf.js takes ownership of the bytes it is given, so give it its own copy
    const task = pdfjsLib.getDocument({
      data: new Uint8Array(data.slice(0)),
      // Fonts and character maps pdf.js needs for PDFs that don't embed their own (copied into /public/pdfjs)
      standardFontDataUrl: "/pdfjs/standard_fonts/",
      cMapUrl: "/pdfjs/cmaps/",
      cMapPacked: true,
    });
    task.promise
      .then(async (doc) => {
        const first = await doc.getPage(1);
        const natural = first.getViewport({ scale: 1 });
        const available = (scrollRef.current?.clientWidth || 800) - 48;
        const fit = Math.min(Math.max(available / natural.width, 0.4), 2);
        setBaseScale(fit);
        setFallback({ width: natural.width * fit, height: natural.height * fit });
        setPdf(doc);
      })
      .catch((err) => setError(err?.message || "Could not read this PDF"));
    return () => {
      task.destroy();
    };
  }, [data]);

  // Scroll the window so page n is at the top
  function goTo(n) {
    const el = scrollRef.current?.querySelector(`[data-page="${n}"]`);
    if (el) el.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  // Jump to the requested page once the pages exist
  useEffect(() => {
    if (!pdf || initialPage <= 1) return;
    const id = window.setTimeout(() => {
      const el = scrollRef.current?.querySelector(`[data-page="${initialPage}"]`);
      if (el) el.scrollIntoView({ block: "start" });
    }, 80);
    return () => window.clearTimeout(id);
  }, [pdf, initialPage]);

  // Escape closes the window; the page behind it stops scrolling while it is open
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  // Work out which page is at the top of the window, for the "3 / 12" counter
  function handleScroll() {
    const box = scrollRef.current;
    if (!box) return;
    const top = box.getBoundingClientRect().top;
    let best = 1;
    let bestDistance = Infinity;
    box.querySelectorAll("[data-page]").forEach((el) => {
      const distance = Math.abs(el.getBoundingClientRect().top - top - 12);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = Number(el.dataset.page);
      }
    });
    setCurrent(best);
  }

  const total = pdf ? pdf.numPages : 0;
  const scale = baseScale * zoom;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal pdf-modal" role="dialog" aria-label={title}>
        <div className="pdf-bar">
          <strong className="pdf-title">{title}</strong>

          {total > 0 && (
            <form
              className="pdf-pager"
              onSubmit={(e) => {
                e.preventDefault();
                const n = Math.min(Math.max(parseInt(new FormData(e.currentTarget).get("page"), 10) || 1, 1), total);
                goTo(n);
              }}
            >
              <input key={current} name="page" defaultValue={current} inputMode="numeric" aria-label="Page number" />
              <span className="muted">/ {total}</span>
            </form>
          )}

          <div className="pdf-tools">
            <button className="icon-btn" onClick={() => setZoom((z) => Math.max(MIN_ZOOM, +(z - 0.25).toFixed(2)))} aria-label="Zoom out">
              <MinusIcon size={18} />
            </button>
            <span className="muted pdf-zoom">{Math.round(zoom * 100)}%</span>
            <button className="icon-btn" onClick={() => setZoom((z) => Math.min(MAX_ZOOM, +(z + 0.25).toFixed(2)))} aria-label="Zoom in">
              <PlusIcon size={18} />
            </button>
            <button className="icon-btn" onClick={onDownload} aria-label="Download" title="Download">
              <DownloadIcon size={18} />
            </button>
            <button className="icon-btn" onClick={onClose} aria-label="Close" title="Close (Esc)">
              <CloseIcon size={18} />
            </button>
          </div>
        </div>

        <div className="pdf-scroll" ref={scrollRef} onScroll={handleScroll}>
          {error && <div className="banner error-banner">{error}</div>}
          {!pdf && !error && (
            <div className="pdf-loading">
              <span className="spinner" />
            </div>
          )}
          {pdf &&
            Array.from({ length: total }, (_, i) => (
              <PdfPage key={i + 1} pdf={pdf} pageNumber={i + 1} scale={scale} fallbackSize={fallback} />
            ))}
        </div>
      </div>
    </div>
  );
}
