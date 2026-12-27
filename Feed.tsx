"use client";
import { motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatSize } from "@/lib/files";
import type { MediaItem } from "@/lib/types";
import { ApkIcon, LinkIcon, PhotoIcon, VideoIcon } from "./Icons";

type Item = MediaItem & { loadedAt: number };
type Page = { items: MediaItem[]; nextCursor: string | null };

const BADGE = {
  photo: { label: "Photo", icon: PhotoIcon, color: "bg-lime text-ink", border: "border-lime/30" },
  video: { label: "Video", icon: VideoIcon, color: "bg-white text-ink", border: "border-white/30" },
  link: { label: "Link", icon: LinkIcon, color: "bg-cyan-300 text-ink", border: "border-cyan-300/40" },
  apk: { label: "APK", icon: ApkIcon, color: "bg-amber-300 text-ink", border: "border-amber-300/40" },
};

const newestFirst = (a: Item, b: Item) => b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id);

async function getPage(cursor: string | null): Promise<Page> {
  const res = await fetch(`/api/media${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, { cache: "no-store" });
  if (res.status === 401) { location.reload(); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Could not load the feed.");
  return data;
}

export default function Feed({ posted }: { posted: MediaItem | null }) {
  const [items, setItems] = useState<Item[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const started = useRef(false);
  const list = useRef<Item[]>([]);
  list.current = items;

  /** Keeps a playing video's URL stable; renews it only when it is old. */
  const keep = (old: Item | undefined, next: MediaItem): Item =>
    old && Date.now() - old.loadedAt < 5 * 3600_000 ? old : { ...next, loadedAt: Date.now() };

  /** Picks up posts from other phones. */
  const refresh = useCallback(async () => {
    try {
      const page = await getPage(null);
      const current = list.current;
      const known = new Map(current.map((i) => [i.id, i]));
      const top = page.items.map((i) => keep(known.get(i.id), i));
      const last = top.at(-1);
      // More than a page of new posts: start again so nothing is skipped.
      const overlap = page.items.some((i) => known.has(i.id));
      const older = page.nextCursor && last && overlap ? current.filter((i) => newestFirst(i, last) > 0) : [];
      setItems([...top, ...older]);
      if (!older.length) setCursor(page.nextCursor);
      started.current = true;
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
    const tick = () => { if (document.visibilityState === "visible") refresh(); };
    const timer = setInterval(tick, 20_000);
    document.addEventListener("visibilitychange", tick);
    addEventListener("online", tick);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", tick); removeEventListener("online", tick); };
  }, [refresh]);

  useEffect(() => {
    if (posted) setItems((c) => [{ ...posted, loadedAt: Date.now() }, ...c.filter((i) => i.id !== posted.id)].sort(newestFirst));
  }, [posted]);

  const more = useCallback(async () => {
    if (!cursor || busy.current) return;
    busy.current = true; setLoading(true);
    try {
      const page = await getPage(cursor);
      setItems((c) => [...c, ...page.items.filter((i) => !c.some((o) => o.id === i.id)).map((i) => ({ ...i, loadedAt: Date.now() }))]);
      setCursor(page.nextCursor);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
    busy.current = false; setLoading(false);
  }, [cursor]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !cursor || error) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) more(); }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [cursor, more, error]);

  return (
    <section id="feed" className="mx-auto max-w-6xl scroll-mt-4 px-4 py-14">
      <h2 className="text-center text-3xl font-black uppercase tracking-wide">⌜ Shared Feed ⌟</h2>
      <p className="mt-2 text-center text-sm text-white/55">Newest first · everyone with access sees the same posts</p>
      {!loading && !error && !items.length && <p className="mt-12 text-center text-white/60">Nothing here yet. Be the first to share.</p>}
      <div className="mt-8 grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => <Card key={item.id} item={item} onExpired={() => { if (Date.now() - item.loadedAt > 3600_000) setItems((c) => c.map((i) => i.id === item.id ? { ...i, loadedAt: 0 } : i)); refresh(); }} />)}
      </div>
      <div ref={sentinel} />
      {loading && <p className="mt-6 animate-pulse text-center text-lime">Loading…</p>}
      {error && (
        <div className="mt-6 text-center" role="alert">
          <p className="text-red-400">{error}</p>
          <button onClick={() => (cursor && items.length ? more() : refresh())} className="mt-3 rounded-full bg-lime px-6 py-2 font-bold text-ink">Retry</button>
        </div>
      )}
      {cursor && !loading && !error && <button onClick={more} className="mx-auto mt-8 block rounded-full border border-lime px-8 py-3 font-bold text-lime">Load more</button>}
    </section>
  );
}

function Card({ item, onExpired }: { item: Item; onExpired: () => void }) {
  const b = BADGE[item.type];
  const Icon = b.icon;
  const title = item.type === "link" ? item.linkTitle || item.fileName : item.fileName;
  return (
    <motion.article layout="position" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} data-type={item.type} className={`overflow-hidden rounded-3xl border bg-coal ${b.border}`}>
      <div className="relative">
        <span className={`pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold uppercase ${b.color}`}>
          <Icon className="size-3.5" /> {b.label}
        </span>
        {item.type === "photo" && item.url && (
          <a href={item.url} target="_blank" rel="noopener noreferrer">
            <img src={item.url} alt={item.fileName} loading="lazy" onError={onExpired} className="aspect-[4/3] w-full bg-black object-contain" />
          </a>
        )}
        {item.type === "video" && item.url && (
          <video src={`${item.url}#t=0.1`} controls playsInline preload="metadata" onError={onExpired} className="aspect-video w-full bg-black" />
        )}
        {item.type === "link" && (
          <a href={item.linkUrl!} target="_blank" rel="noopener noreferrer nofollow" className="grid aspect-video place-items-center bg-gradient-to-br from-cyan-950 to-black">
            <LinkIcon className="size-14 text-cyan-300" />
            {item.linkImage && <img src={item.linkImage} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => e.currentTarget.remove()} className="absolute inset-0 h-full w-full object-cover" />}
          </a>
        )}
        {item.type === "apk" && (
          <div className="grid aspect-video place-items-center bg-gradient-to-br from-amber-950 to-black"><ApkIcon className="size-20 text-amber-300" /></div>
        )}
      </div>
      <div className="p-4">
        <h3 className="break-words font-bold">{title}</h3>
        <p className="mt-1 text-xs text-white/50">
          <time dateTime={item.publishedAt} suppressHydrationWarning>{new Date(item.publishedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</time>
          {item.fileSize != null && ` · ${formatSize(item.fileSize)}`}
        </p>
        {item.type === "link" && (
          <>
            {item.linkDescription && <p className="mt-2 line-clamp-3 text-sm text-white/65">{item.linkDescription}</p>}
            <a href={item.linkUrl!} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 block break-all text-sm text-cyan-300 underline">{item.linkUrl}</a>
          </>
        )}
        {item.type === "apk" && (
          <>
            <p className="mt-3 text-xs text-amber-200">⚠ APK files from unknown sources may be unsafe. Install only if you trust the sender.</p>
            <a href={`/api/media/${item.id}/download`} className="mt-3 block rounded-full bg-amber-300 py-3 text-center font-bold text-ink">Download APK</a>
          </>
        )}
      </div>
    </motion.article>
  );
}
