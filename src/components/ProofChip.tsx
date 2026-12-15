import { useState } from "react";
import { Lightbox } from "./kit";
import { useT } from "../lib/i18n";
import { haptic } from "../lib/ui/perf";

export function ProofChip({ url, compact = false }: { url: string | null | undefined; compact?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!url) return null;
  return (
    <>
      <button
        type="button"
        className={`proof-chip${compact ? " icon-only" : ""}`}
        aria-label={t("View payment screenshot")}
        onClick={(e) => {
          e.stopPropagation();
          haptic("tap");
          setOpen(true);
        }}
      >
        <img src={url} alt="" loading="lazy" decoding="async" />
        {!compact && t("Proof")}
      </button>
      <Lightbox src={open ? url : null} onClose={() => setOpen(false)} />
    </>
  );
}
