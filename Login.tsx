"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import { SITE } from "@/lib/site";
import AlienScene from "./AlienScene";
import Brand from "./Brand";

export default function Login({ missing }: { missing: string[] }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      if (res.ok) return location.reload();
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Could not sign in. Please try again.");
    } catch {
      setError("No internet connection. Please try again.");
    }
    setBusy(false);
  }

  return (
    <main className="lime-stage relative flex min-h-dvh flex-col overflow-hidden lg:flex-row lg:items-center">
      <div className="absolute left-5 top-5 z-10"><Brand /></div>
      <AlienScene className="h-[52dvh] min-h-72 w-full pt-14 lg:absolute lg:inset-y-0 lg:right-0 lg:h-full lg:w-3/5 lg:pt-0" />
      <motion.form
        onSubmit={submit}
        initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}
        className="relative z-10 mx-auto mt-auto w-full max-w-md rounded-t-[2.5rem] bg-ink/95 p-7 shadow-2xl lg:my-0 lg:ml-[7vw] lg:mr-0 lg:rounded-[2.5rem] lg:p-10"
      >
        <p lang="hi" className="font-semibold text-lime">{SITE.hindi}</p>
        <h1 className="mt-1 text-4xl font-black leading-[.95] tracking-tight text-white">Welcome to<br />{SITE.words[0]} {SITE.words[1]} <span className="text-lime">{SITE.words[2]}</span></h1>
        <label htmlFor="code" className="mt-6 block text-sm text-white/70">Enter the access code</label>
        <input
          id="code" type="password" inputMode="numeric" autoComplete="off" maxLength={64} required
          value={code} onChange={(e) => { setCode(e.target.value); setError(""); }}
          aria-invalid={!!error}
          className="mt-2 w-full rounded-full border border-white/20 bg-white/5 px-6 py-3.5 text-center text-2xl tracking-[.5em] text-white focus:border-lime"
        />
        <p role="alert" className="min-h-6 pt-2 text-sm text-red-400">{error}</p>
        <button disabled={busy || !code || missing.length > 0} className="w-full rounded-full bg-lime py-3.5 text-lg font-extrabold text-ink">
          {busy ? "Checking…" : "Enter →"}
        </button>
        {missing.length > 0 && (
          <p className="mt-4 rounded-2xl border border-amber-400/50 p-3 text-sm text-amber-200">
            Setup is not finished. Add these environment variables, then redeploy: {missing.join(", ")}. See DEPLOYMENT.md.
          </p>
        )}
      </motion.form>
    </main>
  );
}
