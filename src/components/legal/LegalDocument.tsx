"use client";

import Link from "next/link";

import {
  formatLegalDate,
  LEGAL_OPERATOR,
  operatorContactLines,
  PROCESSORS,
  PROCESSING_PURPOSES,
  storageByCategory,
  type StorageCategory,
  type StorageItem,
} from "@/config/legal";
import { legalChrome, legalPage, type LegalPageId } from "@/content/legal/copy";
import { useI18n } from "@/lib/i18n/LocaleProvider";

const categoryOrder: StorageCategory[] = ["necessary", "statistics", "cookieless"];

export function LegalDocument({ page }: { page: LegalPageId }) {
  const { locale } = useI18n();
  const lang = locale === "bg" ? "bg" : "en";
  const doc = legalPage(lang, page);
  const ui = legalChrome(lang);
  const lines = operatorContactLines(lang);

  return (
    <article className="mx-auto w-full max-w-3xl pb-8">
      <header className="mb-8 space-y-3">
        <h1 className="text-balance text-3xl font-semibold tracking-tight">{doc.title}</h1>
        <p className="text-sm text-muted-foreground">
          {ui.updated}: {formatLegalDate(lang)}
        </p>
      </header>

      <section className="mb-8 rounded-xl border border-border bg-card px-4 py-4 text-sm" aria-label={ui.controller}>
        <h2 className="text-base font-semibold">{ui.controller}</h2>
        <dl className="mt-3 space-y-2">
          {lines.map((line) => (
            <div key={line.label} className="grid gap-1 sm:grid-cols-[9rem_1fr]">
              <dt className="text-muted-foreground">{line.label}</dt>
              <dd>
                {line.value.includes("@") ? (
                  <a className="underline underline-offset-2 hover:text-foreground" href={`mailto:${line.value}`}>
                    {line.value}
                  </a>
                ) : line.value.startsWith("http") ? (
                  <a className="underline underline-offset-2 hover:text-foreground" href={line.value}>
                    {line.value}
                  </a>
                ) : (
                  line.value
                )}
              </dd>
            </div>
          ))}
        </dl>
        {!LEGAL_OPERATOR.bulstat.trim() || !LEGAL_OPERATOR.address.trim() || !LEGAL_OPERATOR.phone.trim() ? (
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{ui.contactGap}</p>
        ) : null}
      </section>

      <div className="space-y-4 text-[15px] leading-7 text-foreground/90">
        {doc.blocks.map((block, index) => {
          if (block.type === "h2") {
            return (
              <h2 key={index} className="pt-4 text-xl font-semibold tracking-tight text-foreground">
                {block.text}
              </h2>
            );
          }
          if (block.type === "ul") {
            return (
              <ul key={index} className="list-disc space-y-2 pl-5">
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            );
          }
          return <p key={index}>{block.text}</p>;
        })}
      </div>

      {page === "privacy" ? (
        <div className="mt-8 space-y-8">
          <DataTable
            caption={ui.purposeCol}
            columns={[ui.purposeCol, ui.dataCol, ui.basisCol, ui.retentionCol]}
            rows={PROCESSING_PURPOSES.map((row) =>
              lang === "bg"
                ? [row.purposeBg, row.dataBg, row.basisBg, row.retentionBg]
                : [row.purposeEn, row.dataEn, row.basisEn, row.retentionEn],
            )}
          />
          <DataTable
            caption={ui.processor}
            columns={[ui.processor, ui.role, ui.dataCol, ui.place]}
            rows={PROCESSORS.map((row) =>
              lang === "bg"
                ? [row.name, row.roleBg, row.dataBg, row.placeBg]
                : [row.name, row.roleEn, row.dataEn, row.placeEn],
            )}
          />
        </div>
      ) : null}

      {page === "cookies" ? (
        <div className="mt-8 space-y-8">
          {categoryOrder.map((category) => (
            <DataTable
              key={category}
              caption={ui[category === "necessary" ? "necessary" : category === "statistics" ? "statistics" : "cookieless"]}
              columns={[ui.name, ui.type, ui.who, ui.purpose, ui.duration, ui.consent]}
              rows={storageByCategory(category).map((item) => storageRow(item, lang, ui))}
            />
          ))}
          <p className="text-sm text-muted-foreground">
            <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
              {lang === "bg" ? "Политика за поверителност" : "Privacy policy"}
            </Link>
          </p>
        </div>
      ) : null}

      {page !== "privacy" ? (
        <p className="mt-8 text-sm">
          <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
            {lang === "bg" ? "Политика за поверителност" : "Privacy policy"}
          </Link>
        </p>
      ) : null}
    </article>
  );
}

function storageRow(
  item: StorageItem,
  lang: "en" | "bg",
  ui: ReturnType<typeof legalChrome>,
): string[] {
  const kind = item.kind === "cookie" ? ui.cookie : item.kind === "localStorage" ? ui.local : ui.none;
  const consent =
    item.id === "vercel-web"
      ? lang === "bg"
        ? "Скриптът чака съгласие за статистика"
        : "Script waits for statistics consent"
      : item.requiresConsent
        ? ui.consentYes
        : ui.consentNo;
  return [
    item.name,
    kind,
    item.provider,
    lang === "bg" ? item.purposeBg : item.purposeEn,
    lang === "bg" ? item.durationBg : item.durationEn,
    consent,
  ];
}

function DataTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[40rem] border-collapse text-left text-xs leading-relaxed">
        <caption className="border-b border-border bg-muted/40 px-3 py-2 text-left text-sm font-semibold text-foreground">
          {caption}
        </caption>
        <thead className="text-muted-foreground">
          <tr>
            {columns.map((column) => (
              <th key={column} className="px-3 py-2 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-border align-top">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2 text-foreground/90">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
