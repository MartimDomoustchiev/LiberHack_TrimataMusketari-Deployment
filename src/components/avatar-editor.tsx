"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Camera } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Avatar, btnGhost } from "@/components/ui";
import { removeAvatar, uploadAvatar } from "@/app/actions/account";

export type AvatarEditorLabels = {
  change: string;
  choose: string;
  preview: string;
  none: string;
  done: string;
  saving: string;
  cancel: string;
  remove: string;
  errType: string;
  errSize: string;
};

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;

/**
 * The profile photo with a camera button at its bottom right. Pressing it opens a window to choose a new
 * photo; it is shown as a preview first, and nothing is uploaded until "Done".
 */
export function AvatarEditor({ name, src, labels }: { name: string; src: string | null; labels: AvatarEditorLabels }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState("");

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    setProblem("");
    if (next && !TYPES.includes(next.type)) {
      setProblem(labels.errType);
      setFile(null);
      event.target.value = "";
    } else if (next && next.size > MAX_BYTES) {
      setProblem(labels.errSize);
      setFile(null);
      event.target.value = "";
    } else {
      setFile(next);
    }
  }

  function close() {
    dialogRef.current?.close();
    setFile(null);
    setProblem("");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        aria-label={labels.change}
        title={labels.change}
        className="group relative inline-block rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
      >
        <Avatar name={name || "?"} size={96} src={src} />
        <span className="absolute bottom-0 right-0 flex size-9 items-center justify-center rounded-full border-2 border-surface bg-brand text-brand-fg shadow-card transition group-hover:brightness-110 group-active:scale-95">
          <Camera size={17} aria-hidden="true" />
        </span>
      </button>

      <dialog
        ref={dialogRef}
        onClick={(event) => {
          if (event.target === dialogRef.current) close();
        }}
        onClose={() => {
          setFile(null);
          setProblem("");
        }}
        aria-label={labels.change}
        className="m-auto w-[min(92vw,26rem)] rounded-2xl border border-border bg-surface p-0 text-foreground shadow-lift backdrop:bg-black/50"
      >
        <div className="space-y-5 p-6">
          <h3 className="font-heading text-xl font-bold text-heading">{labels.change}</h3>

          <div className="flex flex-col items-center gap-2">
            <p className="text-xs font-semibold text-muted">{labels.preview}</p>
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen file (a blob: address), not a hosted image
              <img src={previewUrl} alt="" width={144} height={144} className="size-36 rounded-full object-cover shadow-card" />
            ) : (
              <Avatar name={name || "?"} size={144} src={src} />
            )}
            {!file && <p className="text-xs text-muted">{labels.none}</p>}
          </div>

          <ActionForm
            action={uploadAvatar}
            submitLabel={labels.done}
            pendingLabel={labels.saving}
            resetOnSuccess
            disabled={!file}
            onSuccess={close}
            secondary={
              <button type="button" className={btnGhost} onClick={close}>
                {labels.cancel}
              </button>
            }
          >
            <div>
              <label className={`${btnGhost} w-full cursor-pointer`}>
                {labels.choose}
                <input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} className="sr-only" />
              </label>
              {problem && (
                <p role="alert" className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                  {problem}
                </p>
              )}
            </div>
          </ActionForm>

          {src && (
            <form
              action={async () => {
                await removeAvatar();
                close();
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
