"use client";

import { KeyRound, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n/LocaleProvider";

type KeyState = { source: "env" | "saved" | null; hint: string | null };

const TEXT = {
  en: {
    title: "Alpha Vantage key (older quarters)",
    intro:
      "Fills in older quarters for companies whose free sources stop short (TSM, ASML, BABA). Free key, 25 requests a day: about 8 companies a day are filled in.",
    get: "Get a free key",
    none: "No key: older quarters are not filled in.",
    saved: (hint: string) => `Key saved (${hint}). Older quarters are filled in with the next runs.`,
    env: (hint: string) => `Key set on the server (${hint}); it takes precedence over a key saved here.`,
    placeholder: "Paste the key",
    save: "Check and save",
    remove: "Remove",
    loadError: "Could not read the setting.",
  },
  bg: {
    title: "Ключ за Alpha Vantage (по-стари тримесечия)",
    intro:
      "Допълва по-стари тримесечия за компании, при които безплатните източници свършват рано (TSM, ASML, BABA). Безплатен ключ, 25 заявки на ден: допълват се около 8 компании на ден.",
    get: "Вземи безплатен ключ",
    none: "Няма ключ: по-старите тримесечия не се допълват.",
    saved: (hint: string) => `Ключът е записан (${hint}). По-старите тримесечия се допълват при следващите обновявания.`,
    env: (hint: string) => `Ключът е зададен на сървъра (${hint}) и е с предимство пред записан тук.`,
    placeholder: "Постави ключа",
    save: "Провери и запиши",
    remove: "Премахни",
    loadError: "Настройката не можа да се прочете.",
  },
};

/** Lets an admin set the Alpha Vantage key from the site; the key is never sent back in full. */
export function AlphaVantageKeyCard() {
  const { locale } = useI18n();
  const c = TEXT[locale === "bg" ? "bg" : "en"];
  const [state, setState] = useState<KeyState | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { alphaVantage: KeyState }) => alive && setState(j.alphaVantage))
      .catch(() => alive && setError(c.loadError));
    return () => {
      alive = false;
    };
  }, [c.loadError]);

  async function save(key: string | null) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alphaVantageKey: key }),
      });
      const j = (await res.json().catch(() => ({}))) as { alphaVantage?: KeyState; error?: string };
      if (!res.ok || !j.alphaVantage) throw new Error(j.error ?? String(res.status));
      setState(j.alphaVantage);
      setValue("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const status =
    state == null ? null : state.source === "env" ? c.env(state.hint ?? "") : state.source === "saved" ? c.saved(state.hint ?? "") : c.none;

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <KeyRound className="size-4" aria-hidden />
        {c.title}
      </h2>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
        {c.intro}{" "}
        <a href="https://www.alphavantage.co/support/#api-key" target="_blank" rel="noreferrer" className="text-primary hover:underline">
          {c.get}
        </a>
      </p>
      {status ? <p className="mt-2 text-sm font-medium">{status}</p> : null}
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) void save(value.trim());
        }}
      >
        <Input
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={c.placeholder}
          className="h-9 w-full max-w-xs"
          aria-label={c.placeholder}
        />
        <Button type="submit" disabled={busy || !value.trim()}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {c.save}
        </Button>
        {state?.source === "saved" ? (
          <Button type="button" variant="outline" disabled={busy} onClick={() => void save(null)}>
            {c.remove}
          </Button>
        ) : null}
      </form>
      {error ? (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
