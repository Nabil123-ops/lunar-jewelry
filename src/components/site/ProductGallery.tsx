import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Maximize2, Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { productPhotos } from "@/lib/gallery";
import type { Product } from "@/lib/catalog";
import { useI18n } from "@/lib/i18n";
import { PieceImage } from "./PieceImage";

type Point = { x: number; y: number };
const fit = { scale: 1, x: 0, y: 0 };
const clamp = (n: number, max: number) => Math.max(-max, Math.min(max, n));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function ProductGallery({ piece, quick = false }: { piece: Product; quick?: boolean }) {
  const { lang, t } = useI18n();
  const urls = productPhotos(piece);
  const list = urls.length ? urls : [""];
  const [selected, select] = useState(piece.image_url);
  const index = Math.max(0, list.indexOf(selected));
  const count = list.length;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(fit);
  const strip = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const start = useRef<Point | null>(null);
  const suppress = useRef(false);
  const points = useRef(new Map<number, Point>());
  const lastTap = useRef(0);
  const dir = lang === "ar" ? -1 : 1;
  const current = { ...piece, image_url: list[index] ?? "" };
  function show(n: number) {
    setView(fit);
    lastTap.current = 0;
    select(list[(n + count) % count] ?? "");
  }
  function step(delta: number) {
    show(index + delta);
  }
  function keydown(e: KeyboardEvent) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      step((e.key === "ArrowRight" ? 1 : -1) * dir);
    }
    if (open && (e.key === "+" || e.key === "=" || e.key === "-")) {
      e.preventDefault();
      zoom(e.key === "-" ? -0.5 : 0.5);
    }
  }
  useEffect(() => {
    const row = strip.current;
    const thumb = row?.children[index];
    if (!row || !thumb) return;
    const slot = thumb.getBoundingClientRect(),
      box = row.getBoundingClientRect();
    if (slot.left < box.left || slot.right > box.right)
      row.scrollBy({ left: slot.left - box.left - (box.width - slot.width) / 2 });
  }, [index, open]);
  function constrain(scale: number, x: number, y: number) {
    const box = stage.current;
    if (scale <= 1 || !box) return fit;
    const img = box.querySelector("img");
    const w = box.clientWidth,
      h = box.clientHeight;
    const aspect =
      img?.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : w / h;
    return {
      scale,
      x: clamp(x, Math.max(0, (Math.min(w, h * aspect) * scale - w) / 2)),
      y: clamp(y, Math.max(0, (Math.min(h, w / aspect) * scale - h) / 2)),
    };
  }
  function zoom(amount: number) {
    setView((v) => constrain(Math.min(4, v.scale + amount), v.x, v.y));
  }
  function swipe(e: PointerEvent) {
    if (!start.current) return;
    const x = e.clientX - start.current.x,
      y = e.clientY - start.current.y;
    start.current = null;
    if (Math.abs(x) > 38 && Math.abs(x) > Math.abs(y) * 1.3 && count > 1) {
      suppress.current = true;
      step((x < 0 ? 1 : -1) * dir);
    }
  }
  function press(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const point = { x: e.clientX, y: e.clientY };
    points.current.set(e.pointerId, point);
    start.current = points.current.size === 1 ? point : null;
    if (!start.current) lastTap.current = 0;
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    const previous = points.current.get(e.pointerId);
    if (!previous) return;
    const point = { x: e.clientX, y: e.clientY };
    points.current.set(e.pointerId, point);
    if (points.current.size === 2) {
      const other = Array.from(points.current.values()).find((p) => p !== point)!;
      const ratio = distance(point, other) / Math.max(1, distance(previous, other));
      const rect = e.currentTarget.getBoundingClientRect();
      const x = (other.x + previous.x - rect.width) / 2 - rect.left;
      const y = (other.y + previous.y - rect.height) / 2 - rect.top;
      setView((v) => {
        const scale = Math.min(4, v.scale * ratio);
        return constrain(
          scale,
          x + ((v.x - x) * scale) / v.scale,
          y + ((v.y - y) * scale) / v.scale,
        );
      });
    } else if (points.current.size === 1 && view.scale > 1) {
      setView((v) => constrain(v.scale, v.x + point.x - previous.x, v.y + point.y - previous.y));
    }
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    points.current.delete(e.pointerId);
    if (points.current.size || !start.current) return;
    if (distance(start.current, { x: e.clientX, y: e.clientY }) < 10) {
      if (Date.now() - lastTap.current < 330) {
        const bounds = e.currentTarget.getBoundingClientRect();
        setView(
          view.scale > 1
            ? fit
            : constrain(
                2.5,
                (bounds.width / 2 + bounds.left - e.clientX) * 1.5,
                (bounds.height / 2 + bounds.top - e.clientY) * 1.5,
              ),
        );
        lastTap.current = 0;
      } else lastTap.current = Date.now();
      start.current = null;
    } else if (view.scale === 1) swipe(e);
    else start.current = null;
  }
  const controls = count > 1 && (
    <>
      <button
        type="button"
        className="gallery-control gallery-prev"
        aria-label={t("previousPhoto")}
        onClick={() => step(-1)}
      >
        <ChevronLeft />
      </button>
      <button
        type="button"
        className="gallery-control gallery-next"
        aria-label={t("nextPhoto")}
        onClick={() => step(1)}
      >
        <ChevronRight />
      </button>
      <span className="gallery-counter" aria-live="polite" dir="ltr">
        {index + 1} / {count}
      </span>
    </>
  );
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setView(fit);
        points.current.clear();
        start.current = null;
        lastTap.current = 0;
      }}
    >
      <div className={"product-gallery" + (quick ? " compact-gallery" : "")} onKeyDown={keydown}>
        <div className="gallery-frame">
          <Dialog.Trigger
            className="gallery-open"
            aria-label={t("zoom")}
            onDragStart={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              suppress.current = false;
              start.current = { x: e.clientX, y: e.clientY };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerUp={swipe}
            onPointerCancel={() => {
              start.current = null;
            }}
            onClick={(e) => {
              if (suppress.current && e.detail !== 0) e.preventDefault();
              suppress.current = false;
            }}
          >
            <PieceImage key={current.image_url} piece={current} eager className="gallery-main" />
            <span className="gallery-control gallery-expand">
              <Maximize2 size={17} />
            </span>
          </Dialog.Trigger>
          {controls}
        </div>
        {count > 1 && !quick && (
          <div className="gallery-strip" ref={strip}>
            {list.map((url, i) => (
              <button
                type="button"
                key={url}
                aria-pressed={index === i}
                aria-label={t("photo") + " " + (i + 1)}
                onClick={() => show(i)}
              >
                <img src={url} alt="" loading="lazy" draggable={false} />
              </button>
            ))}
          </div>
        )}
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="gallery-shade" />
        <Dialog.Content aria-describedby={undefined} className="gallery-screen" onKeyDown={keydown}>
          <Dialog.Title className="sr-only">{piece.name}</Dialog.Title>
          <Dialog.Close aria-label={t("close")} className="gallery-control gallery-exit">
            <X size={20} />
          </Dialog.Close>
          <div
            className="gallery-stage"
            ref={stage}
            data-zoomed={view.scale > 1}
            onPointerDown={press}
            onPointerMove={drag}
            onPointerUp={release}
            onPointerCancel={(e) => {
              points.current.delete(e.pointerId);
              start.current = null;
            }}
            onDragStart={(e) => e.preventDefault()}
          >
            <div
              style={{
                width: "100%",
                height: "100%",
                transform: "translate(" + view.x + "px," + view.y + "px) scale(" + view.scale + ")",
              }}
            >
              <PieceImage
                key={current.image_url}
                piece={current}
                eager
                className="full-photo w-full h-full"
                thumbnail
              />
            </div>
          </div>
          {controls}
          <div className="gallery-zoom" dir="ltr">
            <button
              type="button"
              aria-label={t("zoomOut")}
              disabled={view.scale <= 1}
              onClick={() => zoom(-0.5)}
            >
              <Minus size={18} />
            </button>
            <button type="button" aria-label={t("resetZoom")} onClick={() => setView(fit)}>
              {Math.round(view.scale * 100)}%
            </button>
            <button
              type="button"
              aria-label={t("zoomIn")}
              disabled={view.scale >= 4}
              onClick={() => zoom(0.5)}
            >
              <Plus size={18} />
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
