type P = { className?: string };
const S = ({ className = "size-6", children }: P & { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
);
export const PhotoIcon = (p: P) => <S {...p}><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="m4 18 5-5 4 4 3-3 4 4" /></S>;
export const VideoIcon = (p: P) => <S {...p}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10 9 5 3-5 3z" /></S>;
export const LinkIcon = (p: P) => <S {...p}><path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.600 1.600" /><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.600-1.600" /></S>;
export const ApkIcon = (p: P) => <S {...p}><path d="M5 17v-4a7 7 0 0 1 14 0v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z" /><path d="m8 7-1.500-3M16 7l1.500-3M9 12h.01M15 12h.01M8 18v2M16 18v2" /></S>;
export const UpIcon = (p: P) => <S {...p}><path d="M12 16V4m-5 5 5-5 5 5M4 20h16" /></S>;

/** Original mark: a horned hexagon holding an R. */
export const Logo = ({ className = "size-10" }: P) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden>
    <path d="M24 5l5 6 11-5-2 11 4 3v13L24 44 6 33V20l4-3L8 6l11 5z" fill="#050604" />
    <path d="M18 33V17h8.500a5.400 5.400 0 0 1 2 10.400L33 33h-5l-4-5h-1.500v5zm4.500-9H26a1.700 1.700 0 0 0 0-3.400h-3.500z" fill="#b6f22a" />
  </svg>
);
