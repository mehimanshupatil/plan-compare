// PROTOTYPE: floating variant switcher. Dev-only.
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { useEffect } from "react";

export function PrototypeSwitcher({
  variants,
  current,
  onChange,
}: { variants: { key: string; name: string }[]; current: string; onChange: (k: string) => void }) {
  const i = Math.max(0, variants.findIndex((v) => v.key === current));
  const go = (d: number) => onChange(variants[(i + d + variants.length) % variants.length].key);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!import.meta.env.DEV) return null;
  const v = variants[i];
  return (
    <div className="fixed top-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-fuchsia-600 p-1 text-sm font-medium text-white shadow-lg ring-2 ring-white/60">
      <button type="button" onClick={() => go(-1)} className="grid size-8 place-items-center rounded-full hover:bg-white/20" aria-label="Previous variant">
        <CaretLeft weight="bold" />
      </button>
      <span className="px-2 whitespace-nowrap">
        {v.key} · {v.name}
      </span>
      <button type="button" onClick={() => go(1)} className="grid size-8 place-items-center rounded-full hover:bg-white/20" aria-label="Next variant">
        <CaretRight weight="bold" />
      </button>
    </div>
  );
}
