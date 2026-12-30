import { useRef, useState, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight, GripVertical, ImagePlus, Star, X, Plus } from "lucide-react";
import { compressPhoto } from "@/lib/compress-photo";
import { maxPhotos, movePhoto, productPhotos, type Gallery } from "@/lib/gallery";
import { uploadImage } from "@/lib/store.functions";

type Props = {
  value: Gallery;
  onChange: (g: Gallery) => void;
  busy: boolean;
  onBusy: (busy: boolean) => void;
};

export function GalleryEditor({ value, onChange, busy, onBusy }: Props) {
  const photos = productPhotos(value);
  const remaining = maxPhotos - photos.length;
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  const [hover, setHover] = useState(false);
  const [target, setTarget] = useState(-1);
  const drag = useRef(-1);
  const panel = useRef<HTMLFieldSetElement>(null);
  const lock = useRef(false);
  function update(list: string[], cover = value.image_url) {
    onChange({ photos: list, image_url: list.includes(cover) ? cover : (list[0] ?? "") });
  }
  function move(from: number, to: number) {
    if (!busy) update(movePhoto(photos, from, to));
    drag.current = -1;
    setTarget(-1);
  }
  function touchTarget(e: PointerEvent) {
    const tile = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-photo-index]");
    return tile && panel.current?.contains(tile) ? Number(tile.dataset["photoIndex"]) : -1;
  }
  function addLink() {
    const url = link.trim();
    if (!remaining || busy) return;
    if (!/^\/(?![/\\])/.test(url) && !/^https:\/\/[^\s/]+/i.test(url))
      return setMessage("Enter an HTTPS image address or a site path.");
    if (photos.includes(url)) return setMessage("This photo is already in the gallery.");
    update([...photos, url]);
    setLink("");
    setMessage("");
  }
  async function add(files: File[]) {
    if (!files.length || busy || lock.current) return;
    if (files.length > remaining) {
      setMessage(
        remaining ? "Choose up to " + remaining + " more photos." : "Remove a photo to make space.",
      );
      return;
    }
    lock.current = true;
    onBusy(true);
    const errors: string[] = [];
    let next = photos;
    let bytes = 0,
      original = 0;
    try {
      for (const [index, file] of files.entries()) {
        try {
          setMessage("Optimizing and uploading " + (index + 1) + " of " + files.length + "…");
          const optimized = await compressPhoto(file);
          const form = new FormData();
          form.set("image", optimized);
          const url = await uploadImage({ data: form });
          if (next.includes(url)) {
            errors.push(file.name + " is already included.");
            continue;
          }
          next = [...next, url];
          update(next);
          bytes += optimized.size;
          original += file.size;
        } catch (error) {
          errors.push(
            file.name +
              " — " +
              (error instanceof Error &&
              error.message.match(/^(Use |Choose |The compressed|This browser)/)
                ? error.message
                : "Unable to upload. Check the file and retry."),
          );
        }
      }
      const count = next.length - photos.length;
      const savings =
        original > bytes ? " · " + Math.round((1 - bytes / original) * 100) + "% smaller" : "";
      setMessage(
        [
          count ? count + " photo" + (count === 1 ? "" : "s") + " added" + savings + "." : "",
          ...errors,
        ].join(" "),
      );
    } finally {
      lock.current = false;
      onBusy(false);
    }
  }
  return (
    <fieldset ref={panel} className="gallery-editor" disabled={busy} dir="ltr">
      <div className="gallery-heading">
        <h3>Product photos</h3>
        <span>
          {photos.length} / {maxPhotos}
        </span>
      </div>
      {photos.length > 0 && (
        <>
          <p>Drag to reorder or use the arrows. Choose a star to set the shop cover.</p>
          <ol className="photo-tiles">
            {photos.map((url, i) => {
              const cover = value.image_url === url;
              return (
                <li
                  key={url}
                  data-photo-index={i}
                  className={target === i ? "drop-here" : ""}
                  onDragOver={(e) => {
                    if (drag.current >= 0) {
                      e.preventDefault();
                      setTarget(i);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    move(drag.current, i);
                  }}
                >
                  <div
                    className="tile-photo"
                    draggable={!busy}
                    onDragStart={(e) => {
                      drag.current = i;
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", String(i));
                    }}
                    onDragEnd={() => {
                      drag.current = -1;
                      setTarget(-1);
                    }}
                  >
                    <img src={url} alt={"Product photo " + (i + 1)} draggable={false} />
                    <button
                      type="button"
                      className="tile-cover"
                      aria-pressed={cover}
                      aria-label={"Set photo " + (i + 1) + " as cover"}
                      title="Set cover"
                      onClick={() => update(photos, url)}
                    >
                      <Star size={15} fill={cover ? "currentColor" : "none"} />
                      {cover && <span>Cover</span>}
                    </button>
                    <button
                      type="button"
                      className="tile-remove"
                      aria-label={"Remove photo " + (i + 1)}
                      onClick={() => {
                        update(photos.filter((x) => x !== url));
                        setMessage("");
                      }}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="tile-move">
                    <button
                      type="button"
                      aria-label={"Move photo " + (i + 1) + " earlier"}
                      disabled={i === 0}
                      onClick={() => move(i, i - 1)}
                    >
                      <ArrowLeft size={15} />
                    </button>
                    <span
                      title="Drag to reorder"
                      className="tile-grip"
                      onPointerDown={(e) => {
                        if (!busy) {
                          drag.current = i;
                          e.currentTarget.setPointerCapture(e.pointerId);
                        }
                      }}
                      onPointerMove={(e) => {
                        if (e.currentTarget.hasPointerCapture(e.pointerId))
                          setTarget(touchTarget(e));
                      }}
                      onPointerUp={(e) => {
                        if (drag.current >= 0) move(drag.current, touchTarget(e));
                      }}
                      onPointerCancel={() => {
                        drag.current = -1;
                        setTarget(-1);
                      }}
                    >
                      <GripVertical size={16} />
                      {i + 1}
                    </span>
                    <button
                      type="button"
                      aria-label={"Move photo " + (i + 1) + " later"}
                      disabled={i === photos.length - 1}
                      onClick={() => move(i, i + 1)}
                    >
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
      {remaining > 0 && (
        <>
          <label
            className={"gallery-upload" + (hover ? " is-hover" : "")}
            onDragOver={(e) => {
              e.preventDefault();
              setHover(true);
            }}
            onDragLeave={() => setHover(false)}
            onDrop={(e) => {
              e.preventDefault();
              setHover(false);
              void add(Array.from(e.dataTransfer.files));
            }}
          >
            <ImagePlus size={24} strokeWidth={1.4} />
            <strong>Choose photos or drop them here</strong>
            <span>JPEG, PNG or WebP · Automatically compressed</span>
            <input
              type="file"
              aria-label="Upload product photos"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const files = Array.from(e.currentTarget.files ?? []);
                e.currentTarget.value = "";
                void add(files);
              }}
            />
          </label>
          <div className="gallery-link">
            <input
              aria-label="Image link"
              placeholder="Image link"
              maxLength={2048}
              value={link}
              onChange={(e) => setLink(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addLink();
                }
              }}
            />
            <button type="button" onClick={addLink} disabled={!link.trim()}>
              <Plus size={15} /> Add link
            </button>
          </div>
        </>
      )}
      <div role="status" aria-live="polite">
        {message}
        {!remaining && " Gallery full. Remove a photo to add another."}
      </div>
    </fieldset>
  );
}
