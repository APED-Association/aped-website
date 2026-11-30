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

// Pixel size of a JPEG, PNG, WebP or GIF, read from the file header. Returns null when
// the file is missing or unreadable, and the <img> then goes out without width/height.
function imageSize(file) {
  let b;
  try { b = fs.readFileSync(file); } catch { return null; }
  if (b.length < 30) return null;
  if (b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG") return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.toString("ascii", 0, 3) === "GIF") return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const kind = b.toString("ascii", 12, 16);
    if (kind === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    if (kind === "VP8L") { const v = b.readUInt32LE(21); return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff) }; }
    if (kind === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    return null;
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { i += m === 0xff ? 1 : 2; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        let w = b.readUInt16BE(i + 7), h = b.readUInt16BE(i + 5);
        if (exifRotated(b)) [w, h] = [h, w];
        return { w, h };
      }
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

// True when a JPEG's EXIF orientation turns it on its side (phone photos), so the
// displayed width and height are swapped.
function exifRotated(b) {
  const at = b.indexOf("Exif\0\0", 0, "binary");
  if (at < 0 || at > 65536) return false;
  const t = at + 6;
  const le = b.toString("ascii", t, t + 2) === "II";
  const u16 = (o) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o));
  const u32 = (o) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
  try {
    const ifd = t + u32(t + 4);
    for (let n = u16(ifd), e = ifd + 2; n > 0; n--, e += 12) {
      if (u16(e) === 0x0112) return u16(e + 8) >= 5;
    }
  } catch { return false; }
  return false;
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
  // Photos an editor uploads through Pages CMS are plain files (photo.jpg) instead of
  // the prepared size sets (base-480.webp ...). "isfile" tells the two apart; "dims"
  // reads a plain file's pixel size from its header so the <img> keeps width/height.
  eleventyConfig.addFilter("isfile", (p) => /\.(jpe?g|png|webp|gif)$/i.test(String(p || "")));
  eleventyConfig.addFilter("dims", (p) => imageSize(String(p || "").replace(/^\/+/, "")));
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
