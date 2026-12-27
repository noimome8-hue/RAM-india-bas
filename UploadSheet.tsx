"use client";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { formatSize, KINDS, validateFile } from "@/lib/files";
import type { Limits, MediaItem, MediaType } from "@/lib/types";
import { newId, post, uploadFile } from "./upload";

const TITLES: Record<MediaType, string> = { photo: "Upload photo", video: "Upload video", link: "Publish a link", apk: "Upload APK" };

export default function UploadSheet({ type, limits, onClose, onPublished }: {
  type: MediaType; limits: Limits; onClose: () => void; onPublished: (item: MediaItem) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [url, setUrl] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "error" | "done">("idle");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  const id = useRef(newId());
  const busy = useRef(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    // Warn before leaving in the middle of an upload
    if (state !== "busy") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [state]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  /** Remembering the id lets the same file resume after a page reload, without a duplicate post. */
  const key = (f: File) => `ram-up:${type}:${f.name}:${f.size}:${f.lastModified}`;

  function choose(f: File | undefined) {
    if (!f || type === "link") return;
    setProgress(0);
    const problem = validateFile(type, f.name, f.size, limits[type]);
    setFile(problem ? null : f);
    setPreview(!problem && type !== "apk" ? URL.createObjectURL(f) : "");
    setState(problem ? "error" : "idle");
    setMessage(problem ?? "");
    let saved: string | null = null;
    try { saved = localStorage.getItem(key(f)); } catch {}
    id.current = saved ?? newId();
    if (!problem) try { localStorage.setItem(key(f), id.current); } catch {}
  }

  async function submit() {
    if (busy.current) return;
    busy.current = true;
    abort.current = new AbortController();
    setState("busy"); setMessage(type === "link" ? "Publishing…" : "Preparing…");
    try {
      const item = type === "link"
        ? (await post<{ item: MediaItem }>("/api/links", { id: id.current, url }, abort.current.signal)).item
        : await uploadFile(type, file!, id.current, setProgress, setMessage, abort.current.signal);
      if (file) try { localStorage.removeItem(key(file)); } catch {}
      onPublished(item);
      setState("done"); setMessage("Published! Everyone with access can see it now.");
    } catch (e) {
      const cancelled = abort.current.signal.aborted;
      setState(cancelled ? "idle" : "error");
      setMessage(cancelled ? "Upload cancelled." : (e as Error).message);
    }
    busy.current = false;
  }

  const ready = type === "link" ? url.trim().length > 3 : !!file;
  const uploading = state === "busy";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4">
      <motion.div
        role="dialog" aria-modal="true" aria-label={TITLES[type]}
        initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-lime/40 bg-coal p-6 sm:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-black uppercase text-lime">{TITLES[type]}</h2>
          <button onClick={onClose} disabled={uploading} aria-label="Close" className="size-10 rounded-full bg-white/10 text-xl">×</button>
        </div>

        {type === "apk" && (
          <p className="mt-4 rounded-2xl border border-amber-400/50 p-3 text-sm text-amber-200">
            ⚠ APK files from unknown sources may be unsafe. Share only apps you trust and have the right to share.
          </p>
        )}

        {state !== "done" && (type === "link" ? (
          <form onSubmit={(e) => { e.preventDefault(); if (ready) submit(); }}>
            <input
              type="url" inputMode="url" placeholder="https://example.com" aria-label="Website address" value={url} disabled={uploading}
              onChange={(e) => { setUrl(e.target.value); setState("idle"); setMessage(""); id.current = newId(); }}
              className="mt-5 w-full rounded-full border border-white/20 bg-white/5 px-5 py-3.5"
            />
          </form>
        ) : (
          <label className="mt-5 block cursor-pointer rounded-2xl border-2 border-dashed border-lime/40 p-5 text-center focus-within:border-lime">
            <input type="file" accept={KINDS[type].accept} disabled={uploading} className="sr-only" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
            <span className="font-bold">{file ? "Choose a different file" : "Tap to choose a file"}</span>
            <span className="mt-1 block text-sm text-white/55">{KINDS[type].label} · max {limits[type]} MB</span>
          </label>
        ))}

        {file && state !== "done" && (
          <div className="mt-4">
            {type === "photo" && preview && <img src={preview} alt="Preview" className="max-h-64 w-full rounded-2xl object-contain" />}
            {type === "video" && preview && <video src={preview} controls playsInline muted className="max-h-64 w-full rounded-2xl" />}
            <p className="mt-2 break-all text-sm text-white/75">{file.name} · {formatSize(file.size)}</p>
          </div>
        )}

        {uploading && type !== "link" && (
          <div className="mt-4" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-3 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-lime transition-all" style={{ width: `${progress}%` }} /></div>
            <p className="mt-1 text-right text-sm text-lime">{progress}%</p>
          </div>
        )}

        <p role="status" className={`mt-3 text-sm ${state === "error" ? "text-red-400" : state === "done" ? "text-lime" : "text-white/70"}`}>{message}</p>

        {state === "done" ? (
          <button onClick={onClose} className="mt-4 w-full rounded-full bg-lime py-3.5 font-bold text-ink">Done</button>
        ) : (
          <div className="mt-4 flex gap-2">
            <button onClick={submit} disabled={!ready || uploading} className="flex-1 rounded-full bg-lime py-3.5 font-bold text-ink">
              {uploading ? "Please wait…" : state === "error" && ready ? "Retry" : "Publish"}
            </button>
            {uploading && <button onClick={() => abort.current?.abort()} className="rounded-full border border-white/30 px-6">Cancel</button>}
          </div>
        )}
      </motion.div>
    </div>
  );
}
