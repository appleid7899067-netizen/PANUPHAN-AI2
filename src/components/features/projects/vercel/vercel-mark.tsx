import { SiVercel } from "react-icons/si";

/** The Vercel triangle, sized like the project page's other section marks. */
export function VercelMark({ size = 14 }: { size?: number }) {
  return <SiVercel size={size} aria-hidden className="shrink-0" />;
}
