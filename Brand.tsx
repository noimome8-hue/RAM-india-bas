import { SITE } from "@/lib/site";
import { Logo } from "./Icons";

export default function Brand({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <Logo />
      <span className={`leading-none ${light ? "text-white" : "text-ink"}`}>
        <span className="block text-[13px] font-black tracking-wide">{SITE.words[0]} {SITE.words[1]}</span>
        <span className="block text-lg font-black tracking-[.35em]">{SITE.words[2]}</span>
      </span>
    </span>
  );
}
