import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { getMessage } from "@/lib/i18n/messages";
import { privateRobots } from "@/lib/indexing";
import { aboutPageJsonLd, publicHomeJsonLd, publicHomeMetadata } from "@/lib/publicHome";
import { PUBLIC_HOME_COPY } from "@/lib/publicHomeCopy";
import { vrozexStudioUrl } from "@/lib/studio";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const NAME = new RegExp(["stel", "ian"].join("") + "|" + ["pet", "rov"].join(""), "i");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
    else if (/\.(tsx?|jsx?|json|md|css)$/.test(entry)) out.push(path);
  }
  return out;
}

test("public homepage metadata is the brand, not a person", () => {
  assert.equal(publicHomeMetadata.title && typeof publicHomeMetadata.title === "object" && "absolute" in publicHomeMetadata.title
    ? publicHomeMetadata.title.absolute
    : "", PUBLIC_HOME_COPY.en.title);
  assert.equal(publicHomeMetadata.description, PUBLIC_HOME_COPY.en.description);
  assert.equal(publicHomeMetadata.alternates && "canonical" in publicHomeMetadata.alternates
    ? publicHomeMetadata.alternates.canonical
    : "", "https://vrozex.com");
  assert.equal(publicHomeMetadata.openGraph?.siteName, "vrozex");
  assert.equal(publicHomeMetadata.openGraph?.title, PUBLIC_HOME_COPY.en.title);
  assert.equal(publicHomeMetadata.openGraph?.url, "https://vrozex.com");
  assert.equal(publicHomeMetadata.twitter?.card, "summary_large_image");
  assert.equal(PUBLIC_HOME_COPY.bg.title, "vrozex — портфолио, дивиденти и анализ на акции");
  assert.equal(NAME.test(JSON.stringify(PUBLIC_HOME_COPY)), false);
  assert.equal(NAME.test(PUBLIC_HOME_COPY.en.title + PUBLIC_HOME_COPY.en.description), false);
});

test("homepage JSON-LD names the product and the logo, not a person", () => {
  const graph = publicHomeJsonLd();
  const types = graph["@graph"].map((node) => node["@type"]);
  assert.deepEqual(types, ["WebSite", "SoftwareApplication", "Organization"]);
  const org = graph["@graph"].find((node) => node["@type"] === "Organization");
  assert.ok(org);
  assert.equal(org.name, "vrozex");
  assert.equal(org.logo["@type"], "ImageObject");
  assert.equal(org.logo.url, "https://vrozex.com/brand/icon-512.png");
  assert.deepEqual(org.sameAs, ["https://web.vrozex.com"]);
  assert.equal(org.subOrganization["@type"], "Organization");
  assert.equal(org.subOrganization.name, "vrozex studio");
  assert.equal(org.subOrganization.url, "https://web.vrozex.com");
  assert.equal(JSON.stringify(graph).includes("utm_"), false);
  assert.equal(NAME.test(JSON.stringify(graph)), false);
});

test("about page JSON-LD links the studio without tracking parameters", () => {
  const graph = aboutPageJsonLd();
  const types = graph["@graph"].map((node) => node["@type"]);
  assert.deepEqual(types, ["Organization", "AboutPage"]);
  const org = graph["@graph"].find((node) => node["@type"] === "Organization");
  assert.ok(org && org["@type"] === "Organization");
  assert.deepEqual(org.sameAs, ["https://web.vrozex.com"]);
  assert.equal(org.subOrganization.url, "https://web.vrozex.com");
  const about = graph["@graph"].find((node) => node["@type"] === "AboutPage");
  assert.ok(about && about["@type"] === "AboutPage");
  assert.equal(about.url, "https://vrozex.com/about");
  assert.equal(JSON.stringify(graph).includes("utm_"), false);
  assert.equal(NAME.test(JSON.stringify(graph)), false);
});

test("studio links use the investing-app referral campaigns", () => {
  assert.equal(
    vrozexStudioUrl("invest_footer"),
    "https://web.vrozex.com/?utm_source=vrozex.com&utm_medium=referral&utm_campaign=invest_footer",
  );
  assert.equal(
    vrozexStudioUrl("invest_about"),
    "https://web.vrozex.com/?utm_source=vrozex.com&utm_medium=referral&utm_campaign=invest_about",
  );
  assert.equal(
    vrozexStudioUrl("invest_settings"),
    "https://web.vrozex.com/?utm_source=vrozex.com&utm_medium=referral&utm_campaign=invest_settings",
  );
  assert.equal(getMessage("en", "nav.studioLink"), "Made by vrozex studio");
  assert.equal(getMessage("bg", "nav.studioLink"), "Направено от vrozex studio");
  assert.equal(getMessage("en", "nav.about"), "About");
  assert.equal(getMessage("bg", "about.title"), "За нас");
  assert.equal(getMessage("en", "settings.studioPrompt"), "Need a website for your business? vrozex studio");
  assert.equal(getMessage("bg", "settings.studioPrompt"), "Сайтове и софтуер за бизнеса — vrozex studio");

  const footer = readFileSync(join(root, "src/components/brand/SiteFooter.tsx"), "utf8");
  assert.match(footer, /vrozexStudioUrl\("invest_footer"\)/);
  assert.match(footer, /href="\/about"/);
  const settings = readFileSync(join(root, "src/components/layout/ProfileSettingsMenu.tsx"), "utf8");
  assert.match(settings, /vrozexStudioUrl\("invest_settings"\)/);
  const aboutView = readFileSync(join(root, "src/components/about/AboutPageView.tsx"), "utf8");
  assert.match(aboutView, /vrozexStudioUrl\("invest_about"\)/);
  const aboutPage = readFileSync(join(root, "src/app/(main)/about/page.tsx"), "utf8");
  assert.match(aboutPage, /aboutPageJsonLd/);
  assert.doesNotMatch(aboutPage, /privateRobots/);
});

test("private routes are noindex", () => {
  assert.equal(typeof privateRobots === "object" && privateRobots && "index" in privateRobots
    ? privateRobots.index
    : true, false);
  const files = [
    "src/app/(main)/dashboard/page.tsx",
    "src/app/(main)/watchlist/page.tsx",
    "src/app/(main)/portfolio/page.tsx",
    "src/app/login/page.tsx",
    "src/app/admin/layout.tsx",
    "src/app/(main)/reads/new/page.tsx",
    "src/app/(main)/reads/[slug]/edit/page.tsx",
  ];
  for (const file of files) {
    const source = readFileSync(join(root, file), "utf8");
    assert.match(source, /privateRobots/, file);
  }
});

test("source does not hard-code a personal name", () => {
  const hits: string[] = [];
  for (const file of sourceFiles(join(root, "src"))) {
    const text = readFileSync(file, "utf8");
    if (NAME.test(text)) hits.push(file.slice(root.length + 1));
  }
  assert.deepEqual(hits, []);
});
test("homepage studio strip uses its own referral campaign", () => {
  assert.equal(
    vrozexStudioUrl("invest_home_strip"),
    "https://web.vrozex.com/?utm_source=vrozex.com&utm_medium=referral&utm_campaign=invest_home_strip",
  );
  const strip = readFileSync(join(root, "src/components/home/StudioHomeStrip.tsx"), "utf8");
  assert.match(strip, /vrozexStudioUrl\("invest_home_strip"\)/);
  const publicHome = readFileSync(join(root, "src/components/home/PublicHome.tsx"), "utf8");
  assert.ok(publicHome.indexOf("<StudioHomeStrip />") > publicHome.indexOf("</section>"));
});
