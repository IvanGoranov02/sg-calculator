"use client";

import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { AppearanceSection } from "@/components/settings/AppearanceSection";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { usePreferences } from "@/lib/preferences/PreferencesProvider";
import type { DateFormat, DisplayCurrency } from "@/lib/preferences/preferences";
import { cn } from "@/lib/utils";

function ChoiceRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-lg border border-border bg-muted/40 p-0.5">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "h-9 flex-1 rounded-md px-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SettingsScreen() {
  const { t } = useI18n();
  const { displayCurrency, setDisplayCurrency, dateFormat, setDateFormat } = usePreferences();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-8">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">{t("settings.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("settings.appearanceHint")}</p>
      </header>
      <AppearanceSection />
      <section className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
        <h2 className="text-sm font-medium">{t("settings.preferences")}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <ChoiceRow<DisplayCurrency>
            label={t("settings.currency")}
            value={displayCurrency}
            options={[
              { value: "usd", label: "USD" },
              { value: "eur", label: "EUR" },
            ]}
            onChange={setDisplayCurrency}
          />
          <ChoiceRow<DateFormat>
            label={t("settings.dateFormat")}
            value={dateFormat}
            options={[
              { value: "dmy", label: t("settings.dateFormatDmy") },
              { value: "mdy", label: t("settings.dateFormatMdy") },
            ]}
            onChange={setDateFormat}
          />
          <div className="space-y-2 sm:col-span-2">
            <Label className="text-xs text-muted-foreground">{t("header.language")}</Label>
            <LanguageSwitcher />
          </div>
        </div>
      </section>
    </div>
  );
}
