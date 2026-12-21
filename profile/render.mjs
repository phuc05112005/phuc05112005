import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import sharp from "sharp";
import subsetFont from "subset-font";
import * as simpleIcons from "simple-icons";

const root = new URL("../", import.meta.url);
const read = (p) => readFile(new URL(p, root));
const config = JSON.parse(await read("profile/config.json"));

// ---------- data ----------
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleData() {
  const rnd = random(42);
  const start = Date.UTC(2025, 0, 5);
  const days = Array.from({ length: 53 * 7 }, (_, i) => ({
    date: new Date(start + i * 864e5).toISOString().slice(0, 10),
    weekday: i % 7,
    contributionCount: rnd() < 0.55 ? 0 : Math.ceil(rnd() * 8),
  }));
  return {
    sample: true,
    commits: 240, pullRequests: 12, issues: 5, stars: 3, repos: 8, followers: 4,
    languages: { Java: 52000, Python: 31000, HTML: 9000, CSS: 5000, JavaScript: 3000 },
    total: days.reduce((a, d) => a + d.contributionCount, 0),
    days,
    pushedAt: {},
  };
}

let data;
try {
  data = JSON.parse(await read("profile/data/github.json"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  data = sampleData();
}

// ---------- fonts and drawing helpers ----------
const fontFile = (w) => read(`node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`);
const fonts = { 400: await fontFile(400), 700: await fontFile(700) };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v) => Math.round(v * 100) / 100;
const delay = (s) => `style="animation-delay:${n(s)}s"`;

function card({ w, h, theme, period = 12, label, sample = false }) {
  const c = config.colors[theme];
  const used = { 400: new Set(), 700: new Set() };
  const body = [];
  let extraCss = "";
  const api = {
    c,
    theme,
    add: (s) => body.push(s),
    css: (s) => (extraCss += s),
    text(x, y, str, { size = 20, fill = c.text, weight = 400, anchor = "start", cls = "", at } = {}) {
      for (const ch of String(str)) used[weight].add(ch);
      body.push(
        `<text x="${n(x)}" y="${n(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"` +
          `${cls ? ` class="${cls}"` : ""}${at === undefined ? "" : ` ${delay(at)}`}>${esc(str)}</text>`
      );
    },
    square(x, y, size, fill, at, cls = "pop") {
      body.push(
        `<rect x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}" rx="${n(size * 0.2)}" fill="${fill}"` +
          `${at === undefined ? "" : ` class="${cls}" ${delay(at)}`}/>`
      );
    },
    async done() {
      if (sample) api.text(w - 20, h - 12, "Sample data", { size: 14, fill: c.muted, anchor: "end" });
      let faces = "";
      for (const weight of [400, 700]) {
        if (!used[weight].size) continue;
        const sub = await subsetFont(fonts[weight], [...used[weight]].join(""), { targetFormat: "woff2" });
        faces += `@font-face{font-family:JBM;font-weight:${weight};src:url(data:font/woff2;base64,${sub.toString("base64")}) format("woff2")}`;
      }
      const loop = (name) => `animation:${name} ${period}s ease-out infinite both`;
      const css =
        faces +
        `text{font-family:JBM,monospace;white-space:pre}` +
        `.pop,.flip,.drop{transform-box:fill-box;transform-origin:center}` +
        `.pop{${loop("pop")}}.flip{${loop("flip")}}.drop{${loop("drop")}}.fade{${loop("fade")}}` +
        `@keyframes pop{0%{opacity:0;transform:scale(.2)}4%{opacity:1;transform:scale(1.15)}6%,88%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(.2)}}` +
        `@keyframes flip{0%{opacity:0;transform:scaleX(0)}6%,88%{opacity:1;transform:scaleX(1)}92%,100%{opacity:0;transform:scaleX(0)}}` +
        `@keyframes drop{0%{opacity:0;transform:translateY(-60px)}5%{opacity:1;transform:translateY(4px)}7%,88%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(0)}}` +
        `@keyframes fade{0%{opacity:0}6%,88%{opacity:1}92%,100%{opacity:0}}` +
        extraCss +
        `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
      return (
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">` +
        `<title>${esc(label)}</title><style>${css}</style>` +
        `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="12" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>` +
        body.join("") +
        `</svg>`
      );
    },
  };
  return api;
}

// ---------- icons ----------
const bySlug = new Map(Object.values(simpleIcons).map((i) => [i.slug, i]));
const lineIcons = {
  csharp: "M12 2l8.5 5v10L12 22l-8.5-5V7zM11 9.5a3.5 3.5 0 100 5M14 9v6M17 9v6M12.8 10.8h5.4M12.8 13.2h5.4",
  plantuml: "M3 3h8v6H3zM13 15h8v6h-8zM7 9v9h6",
  gis: "M12 22s-7-6.5-7-12a7 7 0 1114 0c0 5.500-7 12-7 12zM12 7.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z",
  deeplearning: "M3 4h4v4H3zM3 16h4v4H3zM17 10h4v4h-4zM10 4h4v4h-4zM10 16h4v4h-4zM7 6h3M7 18h3M14 6l3 5M14 18l3-5M7 7l3 10M7 17l3-10",
  email: "M3 5h18v14H3zM3 6l9 7 9-7",
  other: "M4 4h16v16H4zM9 9h6v6H9z",
};

function icon(name, x, y, size, color) {
  const brand = bySlug.get(name);
  const open = `<g transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24)})">`;
  if (brand) return `${open}<path d="${brand.path}" fill="${color}"/></g>`;
  return `${open}<path d="${lineIcons[name] ?? lineIcons.other}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

// ---------- portrait ----------
async function portrait() {
  const { file, crop, backgroundThreshold } = config.avatar;
  const oriented = await sharp(await read(file)).rotate().toBuffer();
  const meta = await sharp(oriented).metadata();
  const side = Math.min(Math.round(meta.width * crop.width), meta.width, meta.height);
  const clamp = (v, max) => Math.max(0, Math.min(Math.round(v), max));
  const region = {
    left: clamp(meta.width * crop.centerX - side / 2, meta.width - side),
    top: clamp(meta.height * crop.centerY - side / 2, meta.height - side),
    width: side,
    height: side,
  };
  const S = 40;
  const px = await sharp(oriented).extract(region).resize(S, S, { kernel: "mitchell" }).sharpen({ sigma: 0.8, m1: 1.5, m2: 2.5 }).flatten({ background: "#fff" }).grayscale().raw().toBuffer();
  const channels = px.length / (S * S);
  const lum = Array.from({ length: S * S }, (_, i) => px[i * channels]);

  // Background = near-white cells connected to the top or side edges.
  const bg = new Set();
  const stack = [];
  for (let i = 0; i < S; i++) stack.push([i, 0], [0, i], [S - 1, i]);
  while (stack.length) {
    const [x, y] = stack.pop();
    const k = y * S + x;
    if (x < 0 || y < 0 || x >= S || y >= S || bg.has(k) || lum[k] < backgroundThreshold) continue;
    bg.add(k);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  const face = lum.filter((_, i) => !bg.has(i)).sort((a, b) => a - b);
  const lo = face[Math.floor(face.length * 0.02)] ?? 0;
  const hi = face[Math.floor(face.length * 0.98)] ?? 255;
  return lum.map((v, i) => (bg.has(i) ? null : Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)))));
}
const face = await portrait();

// ---------- 5x7 pixel font ----------
const glyphs = Object.fromEntries(
  ("A:0E11111F111111 B:1E11111E11111E C:0E11101010110E D:1E11111111111E E:1F10101E10101F F:1F10101E101010 " +
    "G:0E11101711110F H:1111111F111111 I:0E04040404040E J:0702020202120C K:11121418141211 L:1010101010101F " +
    "M:111B1515111111 N:11111915131111 O:0E11111111110E P:1E11111E101010 Q:0E11111115120D R:1E11111E141211 " +
    "S:0F10100E01011E T:1F040404040404 U:1111111111110E V:11111111110A04 W:1111111515150A X:11110A040A1111 " +
    "Y:11110A04040404 Z:1F01020408101F 0:0E11131519110E 1:040C040404040E 2:0E11010204081F 3:1F02040201110E " +
    "4:02060A121F0202 5:1F101E0101110E 6:0608101E11110E 7:1F010204080808 8:0E11110E11110E 9:0E11110F01020C " +
    "-:0000001F000000 _:0000000000001F .:00000000000C0C")
    .split(" ")
    .map((entry) => {
      const [ch, hex] = entry.split(":");
      return [ch, hex.match(/../g).map((r) => parseInt(r, 16))];
    })
);

function wrap(str, max) {
  const lines = [""];
  for (const word of str.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 > max) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

// ---------- cards ----------
function header(theme) {
  const k = card({ w: 1280, h: 420, theme, period: 14, label: `${config.name}, ${config.role}, ${config.location}` });
  const { c } = k;
  face.forEach((v, i) => {
    const x = i % 40;
    const y = Math.floor(i / 40);
    let fill = c.squares[0];
    if (v !== null) {
      // Light theme: dark pixels get deep shades. Dark theme: bright pixels get bright shades.
      const level = theme === "light" ? 1 - v : v;
      fill = c.portrait[Math.round(level * 6)];
    }
    k.square(40 + x * 9, 30 + y * 9, v === null ? 5 : 8, fill, (x + y) * 0.035);
  });

  const chars = [...config.name.toUpperCase()].filter((ch) => ch === " " || glyphs[ch]);
  const cols = Math.max(chars.length * 6 - 1, 1) + 4;
  const rows = 11;
  const pitch = Math.min(20, Math.floor(800 / cols));
  const ox = 440 + (800 - cols * pitch) / 2;
  const oy = 60;
  const rnd = random(7);
  const lit = new Set();
  chars.forEach((ch, ci) =>
    (glyphs[ch] ?? []).forEach((bits, row) => {
      for (let col = 0; col < 5; col++) if (bits & (16 >> col)) lit.add(`${2 + ci * 6 + col},${2 + row}`);
    })
  );
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      const r = rnd();
      const level = r < 0.7 ? 0 : r < 0.9 ? 1 : 2;
      k.square(ox + x * pitch, oy + y * pitch, pitch - 3, c.squares[level], (x + y) * 0.03);
    }
  }
  for (const key of lit) {
    const [x, y] = key.split(",").map(Number);
    k.square(ox + x * pitch, oy + y * pitch, pitch - 3, c.squares[theme === "light" ? 4 : 3], 2 + x * 0.06, "fade");
  }
  const width = cols * pitch;
  k.add(
    `<defs><linearGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/>` +
      `<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="clip"><rect x="${ox}" y="${oy}" width="${width}" height="${rows * pitch}"/></clipPath></defs>` +
      `<g clip-path="url(#clip)"><rect class="sweep" x="${ox - 120}" y="${oy}" width="120" height="${rows * pitch}" fill="url(#g)" opacity="0"/></g>`
  );
  k.css(
    `.sweep{animation:sweep 14s linear infinite}@keyframes sweep{0%,35%{opacity:1;transform:translateX(0)}55%{opacity:1;transform:translateX(${width + 120}px)}56%,100%{opacity:0;transform:translateX(0)}}`
  );
  const roleSize = Math.min(24, Math.floor(800 / (config.role.length * 0.6)));
  k.text(840, 335, config.role, { size: roleSize, weight: 700, anchor: "middle" });
  k.text(840, 375, config.location, { size: 20, fill: c.muted, anchor: "middle" });
  return k.done();
}

const shortDate = (iso) => iso.slice(0, 10);

function about(theme) {
  const row = 84;
  const items = config.about;
  const k = card({ w: 1280, h: 90 + items.length * row, theme, label: `About: ${items.map((i) => i.message).join("; ")}` });
  const { c } = k;
  k.text(40, 46, "$ git log --graph", { size: 22, weight: 700 });
  const y0 = 92;
  const end = y0 + (items.length - 1) * row;
  k.add(`<path class="line" d="M60 ${y0}V${end}" pathLength="1" stroke="${c.squares[2]}" stroke-width="4" fill="none" stroke-dasharray="1"/>`);
  k.css(
    `.line{animation:line 12s linear infinite both}@keyframes line{0%{stroke-dashoffset:1;opacity:1}${n(items.length * 4.5)}%,88%{stroke-dashoffset:0;opacity:1}92%,100%{stroke-dashoffset:0;opacity:0}}`
  );
  items.forEach((item, i) => {
    const y = y0 + i * row;
    const at = i * 0.5;
    const hash = createHash("sha1").update(item.message).digest("hex").slice(0, 7);
    const date = item.date || (data.pushedAt[item.repo] ? shortDate(data.pushedAt[item.repo]) : "");
    k.square(50, y - 10, 20, c.squares[i === 0 ? 4 : 3], at);
    k.text(100, y, hash, { size: 18, fill: c.squares[c === config.colors.light ? 3 : 4], weight: 700, cls: "fade", at });
    if (i === 0) k.text(196, y, "(HEAD -> main)", { size: 18, weight: 700, cls: "fade", at });
    if (date) k.text(1240, y, date, { size: 18, fill: c.muted, anchor: "end", cls: "fade", at });
    const size = Math.min(22, Math.floor(1140 / (item.message.length * 0.6)));
    k.text(100, y + 32, item.message, { size, cls: "fade", at: at + 0.15 });
  });
  return k.done();
}

function stack(theme) {
  const rows = Math.ceil(config.stack.length / 8);
  const k = card({ w: 1280, h: 80 + rows * 150, theme, label: `Stack: ${config.stack.map((s) => s.name).join(", ")}` });
  const { c } = k;
  k.text(40, 46, "Stack", { size: 26, weight: 700 });
  config.stack.forEach((tech, i) => {
    const x = 43 + (i % 8) * 150;
    const y = 72 + Math.floor(i / 8) * 150;
    k.add(`<g class="flip" ${delay(i * 0.18)}><rect x="${x}" y="${y}" width="138" height="138" rx="14" fill="${c.squares[0]}" stroke="${c.border}"/>`);
    k.add(icon(tech.icon, x + 43, y + 24, 52, c.text));
    k.text(x + 69, y + 112, tech.name, { size: Math.min(17, Math.floor(126 / (tech.name.length * 0.6))), anchor: "middle" });
    k.add("</g>");
  });
  return k.done();
}

function stats(theme) {
  const items = [
    ["Commits", data.commits],
    ["PRs", data.pullRequests],
    ["Issues", data.issues],
    ["Stars", data.stars],
    ["Repos", data.repos],
  ];
  const k = card({ w: 630, h: 400, theme, sample: data.sample, label: `GitHub stats: ${items.map(([a, b]) => `${b} ${a}`).join(", ")}` });
  const { c } = k;
  k.text(30, 40, "GitHub stats", { size: 24, weight: 700 });
  k.text(600, 40, `${data.followers} followers`, { size: 16, fill: c.muted, anchor: "end" });
  const max = Math.max(...items.map((i) => i[1]), 1);
  items.forEach(([name, value], i) => {
    const levels = value > 0 ? Math.max(1, Math.round((Math.log10(value + 1) / Math.log10(max + 1)) * 12)) : 0;
    const x = 55 + i * 112;
    for (let level = 0; level < levels; level++) {
      const fill = c.squares[level < 4 ? 2 : level < 8 ? 3 : 4];
      for (let col = 0; col < 3; col++) k.square(x + col * 23, 322 - level * 22, 20, fill, i * 0.25 + level * 0.1, "drop");
    }
    k.text(x + 33, 334 - levels * 22, value, { size: 22, weight: 700, anchor: "middle", cls: "fade", at: i * 0.25 + levels * 0.1 });
    k.text(x + 33, 368, name, { size: 16, fill: c.muted, anchor: "middle" });
  });
  return k.done();
}

function languages(theme) {
  const sorted = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((a, [, v]) => a + v, 0);
  if (rest) top.push(["Other", rest]);
  const total = top.reduce((a, [, v]) => a + v, 0);
  // Largest remainder, so the squares always add up to exactly 100.
  const parts = top.map(([name, v]) => ({ name, exact: (v / total) * 100, count: Math.floor((v / total) * 100) }));
  let left = total ? 100 - parts.reduce((a, p) => a + p.count, 0) : 0;
  [...parts].sort((a, b) => (b.exact % 1) - (a.exact % 1)).forEach((p) => left-- > 0 && p.count++);
  const k = card({
    w: 630, h: 400, theme, sample: data.sample,
    label: `Languages: ${parts.map((p) => `${p.name} ${p.count}%`).join(", ") || "no language data"}`,
  });
  const { c } = k;
  const palette = [c.squares[4], c.squares[3], c.squares[2], c.squares[1], c.text, c.muted];
  k.text(30, 40, "Languages", { size: 24, weight: 700 });
  const cells = parts.flatMap((p, i) => Array(p.count).fill(palette[i]));
  for (let i = 0; i < 100; i++) k.square(30 + (i % 10) * 31, 66 + Math.floor(i / 10) * 31, 27, cells[i] ?? c.squares[0], i * 0.035);
  parts.forEach((p, i) => {
    const y = 92 + i * 46;
    k.square(368, y - 16, 18, palette[i], i * 0.3);
    k.text(398, y, p.name.slice(0, 13), { size: 17 });
    k.text(600, y, `${p.count}%`, { size: 17, fill: c.muted, anchor: "end" });
  });
  if (!parts.length) k.text(368, 92, "No code yet", { size: 17, fill: c.muted });
  return k.done();
}

function streaks(days) {
  let longest = [];
  let run = [];
  for (const d of days) {
    run = d.contributionCount ? [...run, d] : [];
    if (run.length > longest.length) longest = run;
  }
  let i = days.length - 1;
  if (i >= 0 && !days[i].contributionCount) i--; // today can still be filled in
  const current = [];
  for (; i >= 0 && days[i].contributionCount; i--) current.unshift(days[i]);
  return { longest, current };
}

function streak(theme) {
  const { days, total } = data;
  const { longest, current } = streaks(days);
  const range = (list) => (list.length ? `${list[0].date} to ${list[list.length - 1].date}` : "none yet");
  const k = card({
    w: 1280, h: 320, theme, period: 14, sample: data.sample,
    label: `${total} contributions in the last year, current streak ${current.length} days, longest streak ${longest.length} days`,
  });
  const { c } = k;
  k.text(30, 44, "Contribution streak", { size: 24, weight: 700 });
  const max = Math.max(...days.map((d) => d.contributionCount), 1);
  const inLongest = new Map(longest.map((d, i) => [d.date, i]));
  const offset = days[0]?.weekday ?? 0;
  const step = Math.min(0.25, 4 / Math.max(longest.length, 1));
  days.forEach((d, i) => {
    const week = Math.floor((i + offset) / 7);
    const level = d.contributionCount ? Math.min(4, Math.ceil((d.contributionCount / max) * 4)) : 0;
    const x = 30 + week * 16.5;
    const y = 90 + d.weekday * 22;
    k.square(x, y, 14, c.squares[level], week * 0.035 + d.weekday * 0.02);
    if (inLongest.has(d.date)) {
      k.add(`<rect x="${n(x - 1)}" y="${y - 1}" width="16" height="16" rx="3" fill="none" stroke="${c.text}" stroke-width="2" class="pop" ${delay(2.5 + inLongest.get(d.date) * step)}/>`);
    }
  });
  k.text(30, 272, range(days), { size: 14, fill: c.muted });
  [
    ["Total contributions", total, range(days), 58],
    ["Current streak", `${current.length} ${current.length === 1 ? "day" : "days"}`, range(current), 142],
    ["Longest streak", `${longest.length} ${longest.length === 1 ? "day" : "days"}`, range(longest), 226],
  ].forEach(([title, value, dates, y], i) => {
    k.text(940, y, title, { size: 16, fill: c.muted });
    k.text(940, y + 33, value, { size: 30, weight: 700, cls: "fade", at: i * 0.4 });
    k.text(940, y + 55, dates, { size: 14, fill: c.muted });
  });
  return k.done();
}

function projectsHeading(theme) {
  const k = card({ w: 1280, h: 90, theme, label: "Projects" });
  k.text(40, 56, "Projects", { size: 30, weight: 700 });
  for (let i = 0; i < 24; i++) k.square(700 + i * 23, 36, 18, k.c.squares[Math.floor(i / 5)], i * 0.08);
  return k.done();
}

const langColor = (c, name) => ({ Python: c.squares[2], Java: c.squares[3] })[name] ?? c.squares[4];

function project(theme, p) {
  const k = card({ w: 630, h: 260, theme, label: `${p.name}: ${p.description}` });
  const { c } = k;
  k.text(30, 48, p.name, { size: Math.min(26, Math.floor(570 / (p.name.length * 0.6))), weight: 700 });
  wrap(p.description, 52).slice(0, 3).forEach((line, i) => k.text(30, 90 + i * 27, line, { size: 18, fill: c.muted, cls: "fade", at: 0.3 + i * 0.25 }));
  k.square(30, 178, 16, langColor(c, p.language), 1);
  k.text(56, 192, p.language, { size: 16 });
  let x = 30;
  p.tags.forEach((tag, i) => {
    const width = tag.length * 9 + 20;
    k.add(`<rect x="${x}" y="212" width="${width}" height="30" rx="5" fill="${c.squares[0]}" stroke="${c.border}" class="pop" ${delay(1.2 + i * 0.2)}/>`);
    k.text(x + 10, 232, tag, { size: 15 });
    x += width + 10;
  });
  return k.done();
}

function link(theme, l) {
  const k = card({ w: 630, h: 96, theme, period: 10, label: l.label });
  const { c } = k;
  k.add(icon(l.icon, 230, 30, 36, c.text));
  k.text(286, 58, l.label, { size: 28, weight: 700 });
  for (let i = 0; i < 4; i++) {
    k.square(40 + i * 24, 40, 18, c.squares[i + 1], i * 0.15);
    k.square(572 - i * 24, 40, 18, c.squares[i + 1], i * 0.15);
  }
  return k.done();
}

function footer(theme) {
  const k = card({ w: 1280, h: 150, theme, period: 10, label: "git push origin main: Everything up-to-date" });
  const { c } = k;
  k.text(40, 46, "$ git push origin main", { size: 22, weight: 700 });
  for (let i = 0; i < 48; i++) k.square(40 + i * 25, 68, 21, c.squares[Math.min(4, 1 + Math.floor(i / 12))], 0.3 + i * 0.06);
  k.text(40, 126, "Everything up-to-date", { size: 20, fill: c.muted, cls: "fade", at: 3.4 });
  return k.done();
}

// ---------- write cards and README ----------
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const cards = {
  header,
  about,
  stack,
  stats,
  languages,
  streak,
  "projects-heading": projectsHeading,
  ...Object.fromEntries(config.projects.map((p) => [`project-${slug(p.name)}`, (t) => project(t, p)])),
  ...Object.fromEntries(config.links.map((l) => [`link-${slug(l.label)}`, (t) => link(t, l)])),
  footer,
};

const out = new URL("profile/cards/", root);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const theme of ["light", "dark"]) {
  for (const [name, draw] of Object.entries(cards)) {
    await writeFile(new URL(`${name}-${theme}.svg`, out), await draw(theme));
  }
}

const picture = (name, alt, width) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg">` +
  `<img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
const linked = (url, html) => `<a href="${esc(url)}">${html}</a>`;
const rowsOfTwo = (list) => {
  const rows = [];
  for (let i = 0; i < list.length; i += 2) rows.push(`<p align="center">\n${list.slice(i, i + 2).join("\n")}\n</p>`);
  return rows.join("\n");
};
const full = (name, alt) => `<p align="center">\n${picture(name, alt, "100%")}\n</p>`;

const readme = [
  "<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->",
  full("header", `${config.name}: ${config.role}, ${config.location}`),
  full("about", `About me: ${config.about.map((a) => a.message).join("; ")}`),
  full("stack", `Tech stack: ${config.stack.map((s) => s.name).join(", ")}`),
  rowsOfTwo([picture("stats", "GitHub stats: commits, pull requests, issues, stars and repositories", "49%"), picture("languages", "Most used programming languages", "49%")]),
  full("streak", "Contribution graph with current and longest streak"),
  full("projects-heading", "Projects"),
  rowsOfTwo(config.projects.map((p) => linked(p.url, picture(`project-${slug(p.name)}`, `${p.name}: ${p.description}`, "49%")))),
  rowsOfTwo(config.links.map((l) => linked(l.url, picture(`link-${slug(l.label)}`, l.label, "49%")))),
  full("footer", "git push origin main: Everything up-to-date"),
].join("\n\n");
await writeFile(new URL("README.md", root), readme + "\n");
console.log(`Rendered ${Object.keys(cards).length * 2} cards${data.sample ? " with sample data" : ""}.`);
