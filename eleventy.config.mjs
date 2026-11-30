// Eleventy build for apedassociation.org (v2, "Laying the Foundation").
//
// Every editable word and photo lives in content/*.json (one file per page) and
// content/news/*.md (articles). Pages CMS edits those files. Templates only arrange them.

import fs from "node:fs";
import path from "node:path";
import markdownIt from "markdown-it";

const CONTENT_FILES = [
  "site", "home", "project", "about", "impact", "involve",
  "donate", "contact", "thanks", "team", "news",
];

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Whole years since a YYYY-MM-DD date, as of the build. "{years}" in any text
// rolls over on the anniversary when the site rebuilds.
function yearsSince(isoDate) {
  const [y, m, d] = String(isoDate).split("-").map(Number);
  const now = new Date();
  let years = now.getUTCFullYear() - y;
  const before = now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d);
  if (before) years -= 1;
  return years;
}

const site = JSON.parse(fs.readFileSync(path.join("content", "site.json"), "utf8"));
function tokens(t) {
  return String(t == null ? "" : t)
    .replace(/\{years\}/g, String(yearsSince(site.founded)))
    .replace(/\{goal\}/g, site.campaign.milestone_amount)
    .replace(/\{total\}/g, site.campaign.total_amount);
}

// Inline Markdown: **bold**, *italic*, [label](url). Escapes first, then tokens.
function mdInline(t) {
  t = esc(tokens(t));
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (whole, label, url) => {
    const external = /^https?:/i.test(url);
    if (!external && /^[a-z][a-z0-9+.-]*:/i.test(url) && !/^mailto:/i.test(url)) return whole;
    return '<a href="' + url + '"' + (external ? ' target="_blank" rel="noopener"' : "") + ">" + label + "</a>";
  });
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return t;
}

const md = markdownIt({ html: true, linkify: true });

export default function (eleventyConfig) {
  eleventyConfig.setNunjucksEnvironmentOptions({ autoescape: true });

  for (const name of CONTENT_FILES) {
    eleventyConfig.addGlobalData(name, () =>
      JSON.parse(fs.readFileSync(path.join("content", name + ".json"), "utf8")),
    );
  }
  eleventyConfig.addGlobalData("imgs", () => {
    const f = path.join("assets", "img", "manifest.json");
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
  });
  const manifest = () => {
    const f = path.join("assets", "img", "manifest.json");
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
  };
  eleventyConfig.addFilter("meta", (base) => {
    const m = manifest()[base];
    if (!m) throw new Error("No image group in assets/img/manifest.json for " + base + " (run tools/prep_b.py and tools/manifest.py)");
    return m;
  });
  eleventyConfig.addGlobalData("year", () => new Date().getUTCFullYear());
  eleventyConfig.addGlobalData("years", () => yearsSince(site.founded));

  eleventyConfig.addCollection("articles", (api) =>
    api.getFilteredByGlob("content/news/*.md").sort((a, b) => b.date - a.date),
  );

  eleventyConfig.addFilter("inline", mdInline);
  eleventyConfig.addFilter("tokens", tokens);
  eleventyConfig.addFilter("markdown", (src) => md.render(tokens(src || "")));
  eleventyConfig.addFilter("lines", (t) => mdInline(t).replace(/\r?\n/g, "<br>"));
  eleventyConfig.addFilter("pad2", (n) => String(n).padStart(2, "0"));
  eleventyConfig.addFilter("isoDate", (d) => new Date(d).toISOString().slice(0, 10));
  eleventyConfig.addFilter("longDate", (d) =>
    new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }),
  );
  // Asset and page paths are stored without a leading slash in content; this adds the
  // site root (and any preview path prefix) in one place.
  eleventyConfig.addFilter("u", function (p) {
    p = String(p || "");
    if (/^(https?:|mailto:|#)/.test(p)) return p;
    return eleventyConfig.getFilter("url")("/" + p.replace(/^\/+/, ""));
  });
  eleventyConfig.addFilter("srcset", (base, widths) =>
    widths.map((w) => eleventyConfig.getFilter("url")("/" + String(base).replace(/^\/+/, "") + "-" + w + ".webp") + " " + w + "w").join(", "),
  );
  eleventyConfig.addFilter("byRateDesc", (list) => [...(list || [])].sort((a, b) => Number(b.rate) - Number(a.rate)));

  eleventyConfig.addPassthroughCopy("assets");
  eleventyConfig.addPassthroughCopy("admin");
  eleventyConfig.addPassthroughCopy("CNAME");
  eleventyConfig.addPassthroughCopy({ "static/robots.txt": "robots.txt", "static/llms.txt": "llms.txt" });
  eleventyConfig.addWatchTarget("content/");
  eleventyConfig.addWatchTarget("_includes/");

  return {
    dir: { input: ".", includes: "_includes", output: "_site" },
    pathPrefix: process.env.PATH_PREFIX || "/",
    templateFormats: ["njk", "md"],
    markdownTemplateEngine: false,
    htmlTemplateEngine: "njk",
  };
}
