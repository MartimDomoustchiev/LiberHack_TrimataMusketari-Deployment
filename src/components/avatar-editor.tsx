"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type ChangeEvent, type KeyboardEvent, type PointerEvent, type WheelEvent } from "react";
import { Camera, ZoomIn, ZoomOut } from "lucide-react";
import { Avatar, btn, btnGhost } from "@/components/ui";
import { removeAvatar, uploadAvatar } from "@/app/actions/account";
import { openDialogFrom } from "@/components/dialog-origin";
import { MorphButton } from "@/components/morph-button";
import "@/styles/auth.css";

export type AvatarEditorLabels = {
  change: string;
  choose: string;
  adjust: string;
  zoom: string;
  none: string;
  done: string;
  saving: string;
  cancel: string;
  remove: string;
  errType: string;
  errSize: string;
};

const TYPES = ["image/jpeg", "image/png", "image/webp"];
/** The picture you start from may be big (a phone photo): it is cropped and shrunk here before it is sent. */
const MAX_ORIGINAL_BYTES = 20 * 1024 * 1024;
const PREVIEW = 224; // the circle on screen, in pixels
const OUTPUT = 512; // the cropped picture that is uploaded, in pixels
const MIN_ZOOM = 0.5; // below 1 the whole photo can be seen inside the circle, with white around it
const MAX_ZOOM = 4;

/**
 * The profile photo with a camera button at its bottom right. Pressing it opens a window to choose a
 * photo, move it inside the circle and zoom it (like Discord); "Done" crops exactly what is in the
 * circle to a small square and uploads that. Nothing is sent before "Done".
 */
export function AvatarEditor({ name, src, labels }: { name: string; src: string | null; labels: AvatarEditorLabels }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 }); // where the picture's centre is, from the circle's centre
  const [problem, setProblem] = useState("");
  const [saving, startSaving] = useTransition();

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // at zoom 1 the picture just covers the circle; zooming makes it larger than that
  const base = natural ? PREVIEW / Math.min(natural.w, natural.h) : 1;
  const scale = base * zoom;

  /** Keeps the circle covered: the picture can't be dragged away from it. */
  function clamp(o: { x: number; y: number }, z: number) {
    if (!natural) return { x: 0, y: 0 };
    const s = base * z;
    const maxX = Math.max(0, (natural.w * s - PREVIEW) / 2);
    const maxY = Math.max(0, (natural.h * s - PREVIEW) / 2);
    return { x: Math.min(maxX, Math.max(-maxX, o.x)), y: Math.min(maxY, Math.max(-maxY, o.y)) };
  }

  function changeZoom(z: number) {
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
    setZoom(next);
    setOffset((o) => clamp(o, next));
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    setProblem("");
    if (!next) return;
    if (!TYPES.includes(next.type)) {
      setProblem(labels.errType);
    } else if (next.size > MAX_ORIGINAL_BYTES) {
      setProblem(labels.errSize);
    } else {
      setFile(next);
      setNatural(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    }
    event.target.value = ""; // so the same file can be chosen again
  }

  function reset() {
    setFile(null);
    setNatural(null);
    setProblem("");
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }

  function close() {
    dialogRef.current?.close();
    reset();
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY };
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const from = dragRef.current;
    if (!from) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    dragRef.current = { x: event.clientX, y: event.clientY };
    setOffset((o) => clamp({ x: o.x + dx, y: o.y + dy }, zoom));
  }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = 12;
    const move: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (move[event.key]) {
      event.preventDefault();
      setOffset((o) => clamp({ x: o.x + move[event.key][0], y: o.y + move[event.key][1] }, zoom));
    } else if (event.key === "+" || event.key === "=") {
      changeZoom(zoom + 0.2);
    } else if (event.key === "-") {
      changeZoom(zoom - 0.2);
    }
  }
  function onWheel(event: WheelEvent<HTMLDivElement>) {
    changeZoom(zoom - event.deltaY * 0.002);
  }

  /** The part of the picture that is inside the circle, as a square JPEG. */
  function cropToBlob(): Promise<Blob | null> {
    const img = imgRef.current;
    if (!img || !natural) return Promise.resolve(null);
    const size = PREVIEW / scale; // how many pixels of the original the circle covers
    const centerX = natural.w / 2 - offset.x / scale;
    const centerY = natural.h / 2 - offset.y / scale;
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return Promise.resolve(null);
    ctx.fillStyle = "#ffffff"; // a PNG with see-through parts gets a white background
    ctx.fillRect(0, 0, OUTPUT, OUTPUT);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, centerX - size / 2, centerY - size / 2, size, size, 0, 0, OUTPUT, OUTPUT);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  }

  function save() {
    startSaving(async () => {
      const blob = await cropToBlob();
      if (!blob) {
        setProblem(labels.errType);
        return;
      }
      const data = new FormData();
      data.set("avatar", new File([blob], "avatar.jpg", { type: "image/jpeg" }));
      const result = await uploadAvatar(undefined, data);
      if (result?.error) setProblem(result.error);
      else close();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={(event) => openDialogFrom(dialogRef.current, event.currentTarget)}
        aria-label={labels.change}
        title={labels.change}
        className="av-trigger group relative inline-block rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
      >
        <Avatar name={name || "?"} size={96} src={src} />
        <span className="av-badge absolute bottom-0 right-0 flex size-9 items-center justify-center rounded-full border-2 border-surface bg-brand text-brand-fg shadow-card group-hover:brightness-110">
          <Camera size={17} aria-hidden="true" />
        </span>
      </button>

      <dialog
        ref={dialogRef}
        onClick={(event) => {
          if (event.target === dialogRef.current) close();
        }}
        onClose={reset}
        aria-label={labels.change}
        className="dlg-grow m-auto w-[min(92vw,26rem)] rounded-2xl border border-border bg-surface p-0 text-foreground shadow-lift backdrop:bg-black/50"
      >
        <div className="space-y-5 p-6">
          <h3 className="font-heading text-xl font-bold text-heading">{labels.change}</h3>

          <div className="flex flex-col items-center gap-3">
            {previewUrl ? (
              <>
                <div
                  role="group"
                  aria-label={labels.adjust}
                  tabIndex={0}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={() => (dragRef.current = null)}
                  onPointerCancel={() => (dragRef.current = null)}
                  onKeyDown={onKeyDown}
                  onWheel={onWheel}
                  className="av-crop scale-in relative cursor-grab touch-none select-none overflow-hidden rounded-full bg-white shadow-card outline-offset-4 active:cursor-grabbing"
                  style={{ width: PREVIEW, height: PREVIEW }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen file (a blob: address) */}
                  <img
                    ref={imgRef}
                    src={previewUrl}
                    alt=""
                    draggable={false}
                    onLoad={(event) => setNatural({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
                    onError={() => {
                      setProblem(labels.errType);
                      setFile(null);
                    }}
                    className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
                    style={
                      natural
                        ? { width: natural.w * scale, height: natural.h * scale, transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)` }
                        : { visibility: "hidden" }
                    }
                  />
                </div>
                <div className="flex w-full max-w-xs items-center gap-2 text-muted">
                  <ZoomOut size={16} aria-hidden="true" />
                  <input
                    type="range"
                    min={MIN_ZOOM}
                    max={MAX_ZOOM}
                    step={0.01}
                    value={zoom}
                    onChange={(event) => changeZoom(Number(event.target.value))}
                    aria-label={labels.zoom}
                    className="h-2 flex-1 cursor-pointer accent-[var(--brand)]"
                  />
                  <ZoomIn size={16} aria-hidden="true" />
                </div>
                <p className="text-xs text-muted">{labels.adjust}</p>
              </>
            ) : (
              <>
                <Avatar name={name || "?"} size={PREVIEW} src={src} />
                <p className="text-xs text-muted">{labels.none}</p>
              </>
            )}
          </div>

          {problem && (
            <p key={problem} role="alert" className="fm fm-error rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {problem}
            </p>
          )}

          <label className={`${btnGhost} w-full cursor-pointer`}>
            {labels.choose}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} className="sr-only" />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <MorphButton type="button" className={btn} state={saving ? "busy" : "idle"} pendingLabel={labels.saving} disabled={!file || !natural || saving} onClick={save}>
              {labels.done}
            </MorphButton>
            <button type="button" className={btnGhost} onClick={close}>
              {labels.cancel}
            </button>
          </div>

          {src && !file && (
            <form
              action={async () => {
                const result = await removeAvatar();
                if (result.error) setProblem(result.error);
                else close();
              }}
            >
              <button type="submit" className="text-sm font-bold text-danger hover:underline">
                {labels.remove}
              </button>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
