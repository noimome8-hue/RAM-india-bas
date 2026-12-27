"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import { KINDS } from "@/lib/files";
import { SITE } from "@/lib/site";
import type { Limits, MediaItem, MediaType } from "@/lib/types";
import AlienScene from "./AlienScene";
import Brand from "./Brand";
import Feed from "./Feed";
import { ApkIcon, LinkIcon, PhotoIcon, UpIcon, VideoIcon } from "./Icons";
import UploadSheet from "./UploadSheet";

export default function Home({ limits }: { limits: Limits }) {
  const [open, setOpen] = useState<MediaType | null>(null);
  const [posted, setPosted] = useState<MediaItem | null>(null);

  const cards = [
    { type: "photo" as const, title: "Photo", icon: PhotoIcon, text: `Pick from your gallery. ${KINDS.photo.label}, up to ${limits.photo} MB.` },
    { type: "video" as const, title: "Video", icon: VideoIcon, text: `Watch it right here. ${KINDS.video.label}, up to ${limits.video} MB.` },
    { type: "link" as const, title: "Website Link", icon: LinkIcon, text: "Paste any web address and share it with a preview." },
    { type: "apk" as const, title: "APK File", icon: ApkIcon, text: `Share an Android app with a download button. Up to ${limits.apk} MB.` },
  ];

  async function lock() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    location.reload();
  }

  return (
    <>
      <header className="absolute inset-x-0 top-0 z-20 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 p-4">
        <a href="#home"><Brand /></a>
        <nav className="order-3 flex w-full justify-center gap-1 rounded-full bg-ink p-1.5 text-sm font-semibold md:order-none md:w-auto">
          <a href="#home" className="rounded-full bg-lime px-5 py-2 text-ink">Home</a>
          <a href="#upload" className="rounded-full px-5 py-2 hover:text-lime">Upload</a>
          <a href="#feed" className="rounded-full px-5 py-2 hover:text-lime">Feed</a>
        </nav>
        <div className="flex items-center gap-2 rounded-full border border-ink/50 py-1.5 pl-3 pr-1.5 text-xs font-bold text-ink">
          <span className="size-2 rounded-full bg-ink" /> Access granted
          <button onClick={lock} className="rounded-full bg-ink px-3 py-1.5 text-lime">Lock</button>
        </div>
      </header>

      <section id="home" className="lime-stage relative overflow-hidden pb-16 pt-32 md:pt-24">
        <div className="mx-auto grid max-w-6xl items-center px-5 md:min-h-[600px] md:grid-cols-2">
          <motion.div initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7 }} className="relative z-10 text-ink">
            <h1 className="text-[clamp(3.6rem,17vw,7.5rem)] font-black leading-[.86] tracking-tighter md:text-[clamp(4rem,9.5vw,7.5rem)]">
              <span className="block">{SITE.words[0]}</span>
              <span className="block">{SITE.words[1]}</span>
              <span className="outline-text block">{SITE.words[2]}</span>
            </h1>
            <p className="mt-5 max-w-xs text-base font-bold uppercase leading-snug">{SITE.tagline}</p>
            <a href="#upload" className="mt-6 inline-flex items-center gap-3 rounded-full bg-ink px-7 py-4 font-bold text-lime">
              Share something <UpIcon className="size-5" />
            </a>
          </motion.div>
          <AlienScene className="h-[420px] w-full md:h-[600px]" />
        </div>
      </section>

      <main className="relative -mt-12 rounded-t-[2.5rem] bg-ink">
        <section id="upload" className="mx-auto max-w-6xl scroll-mt-6 px-4 pb-14 pt-12">
          <h2 className="text-center text-3xl font-black uppercase tracking-wide">⌜ Upload ⌟</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map(({ type, title, icon: Icon, text }, i) => (
              <motion.article key={type} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} whileHover={{ y: -6 }} className="card-glow flex flex-col rounded-3xl p-6">
                <span className="grid size-14 place-items-center rounded-2xl bg-lime text-ink"><Icon className="size-7" /></span>
                <h3 className="mt-5 text-xl font-extrabold uppercase text-lime">{title}</h3>
                <p className="mt-2 flex-1 text-sm text-white/65">{text}</p>
                <button onClick={() => setOpen(type)} className="mt-5 rounded-full bg-lime py-3 font-bold text-ink">
                  {type === "link" ? "Publish link" : `Upload ${type === "apk" ? "APK" : type}`}
                </button>
              </motion.article>
            ))}
          </div>
        </section>

        <div className="relative -rotate-2 overflow-hidden bg-lime py-3 text-ink" aria-hidden>
          <div className="tape flex w-max whitespace-nowrap text-lg font-black uppercase">
            {[0, 1].map((n) => <span key={n}>{`✦ ${SITE.name} ✦ Photos ◆ Videos ◆ Links ◆ APK `.repeat(4)}</span>)}
          </div>
        </div>

        <Feed posted={posted} />
        <footer className="border-t border-white/10 px-4 py-8 text-center text-sm text-white/45">
          {SITE.name} · <span lang="hi">{SITE.hindi}</span>
        </footer>
      </main>

      {open && <UploadSheet type={open} limits={limits} onClose={() => setOpen(null)} onPublished={setPosted} />}
    </>
  );
}
