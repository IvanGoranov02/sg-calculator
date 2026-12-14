"use client";

import { useState } from "react";

import { useI18n } from "@/lib/i18n/LocaleProvider";

/** Third-party players stay unloaded until the reader asks for them. */
export function DeferredVideo({ src, title }: { src: string; title: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex size-full flex-col items-center justify-center gap-2 bg-black px-6 text-center text-sm text-white"
      >
        <span className="font-medium">{t("legalUi.videoPlay")}</span>
        <span className="max-w-sm text-xs text-white/70">{t("legalUi.videoNote")}</span>
      </button>
    );
  }

  return (
    <iframe
      src={src}
      title={title}
      className="size-full"
      allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
    />
  );
}
