import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const root = new URL('../', import.meta.url);
const read = (p) => readFile(new URL(p, root));
const config = JSON.parse(await read('profile/config.json'));
const fonts = { 400: await read('profile/fonts/JetBrainsMono-Regular.ttf'), 700: await read('profile/fonts/JetBrainsMono-Bold.ttf') };

const THEMES = {
  light: { card: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A',
    scale: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    face: ['#F9D5CF', '#F5B3AA', '#F08A80', '#E8524D', '#E1141A', '#9A0B10', '#4C0508'] },
  dark: { card: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B',
    scale: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    face: ['#3A0F12', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E', '#FF9C9E', '#FFE0DF'] },
};

// ---------- data ----------
function rng(seed) {
  let n = createHash('sha1').update(seed).digest().readUInt32LE(0);
  return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
function sampleData() {
  const r = rng('sample'), weeks = [], start = Date.UTC(2025, 11, 14);
  for (let w = 0; w < 53; w++) {
    weeks.push([]);
    for (let d = 0; d < 7 && w * 7 + d < 368; d++) {
      const count = r() < 0.4 ? 0 : Math.floor(r() * 9) + 1;
      weeks[w].push({ date: new Date(start + (w * 7 + d) * 864e5).toISOString().slice(0, 10), weekday: d,
        contributionCount: count, contributionLevel: ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'][Math.ceil(count / 2.4)] });
    }
  }
  return { sample: true, commits: 640, pullRequests: 48, issues: 17, stars: 9, repos: 23, followers: 31,
    languages: { TypeScript: 52000, JavaScript: 31000, CSS: 11000, HTML: 5000, Shell: 1000 },
    total: weeks.flat().reduce((s, d) => s + d.contributionCount, 0), weeks };
}
const dataFile = new URL('profile/data/github.json', root);
const data = existsSync(dataFile) ? JSON.parse(await readFile(dataFile)) : sampleData();

// ---------- svg helpers ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => Math.round(n * 100) / 100;
const fmt = (n) => (n >= 10000 ? `${(n / 1000).toFixed(1)}k` : String(n));

function card(w, h, period, theme) {
  const used = { 400: new Set(), 700: new Set() };
  const body = [], frames = new Map(), classes = new Map();
  const pct = (sec) => num((sec / period) * 100);
  const HIDDEN = { pop: 'opacity:0;transform:scale(.2)', drop: 'opacity:0;transform:translateY(-60px)', flip: 'opacity:0;transform:scaleX(0)', fade: 'opacity:0' };
  const c = {
    theme, period, body,
    add: (s) => body.push(s),
    // Element is hidden until `delay`, holds, clears, and rebuilds. Without animation it is finished.
    anim(kind, delay, inner) {
      if (!frames.has(kind)) frames.set(kind, `@keyframes ${kind}{0%{${HIDDEN[kind]}}${pct(0.5)}%,88%{opacity:1;transform:none}93%,100%{${HIDDEN[kind]}}}`);
      const key = `${kind}-${Math.round(delay * 100)}`;
      classes.set(key, `.${key}{animation:${kind} ${period}s ease-out ${num(delay)}s infinite both;transform-box:fill-box;transform-origin:center}`);
      body.push(`<g class="${key}">${inner}</g>`);
    },
    css: (name, rule) => frames.set(name, rule),
    rect: (x, y, s, fill, extra = '') => `<rect x="${num(x)}" y="${num(y)}" width="${num(s)}" height="${num(s)}" rx="${num(s * 0.18)}" fill="${fill}" ${extra}/>`,
    text(x, y, str, { size = 18, bold = false, fill = theme.text, anchor = 'start', max = 0 } = {}) {
      str = String(str);
      if (max && str.length * size * 0.6 > max) size = Math.max(12, max / (str.length * 0.6));
      if (max && str.length * size * 0.6 > max + 1) str = str.slice(0, Math.floor(max / (size * 0.6)) - 1) + '…';
      const weight = bold ? 700 : 400;
      for (const ch of str) used[weight].add(ch);
      return `<text x="${num(x)}" y="${num(y)}" font-size="${num(size)}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" xml:space="preserve">${esc(str)}</text>`;
    },
    sample() { if (data.sample) body.push(c.text(w - 24, h - 14, 'Sample data', { size: 14, fill: theme.sub, anchor: 'end' })); },
    async svg(label) {
      let faces = '';
      for (const weight of [400, 700]) {
        if (!used[weight].size) continue;
        const font = await subsetFont(fonts[weight], [...used[weight]].join(''), { targetFormat: 'woff2' });
        faces += `@font-face{font-family:M;font-weight:${weight};src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2')}`;
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">` +
        `<style>${faces}text{font-family:M,monospace}${[...frames.values()].join('')}${[...classes.values()].join('')}` +
        `@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>` +
        `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="16" fill="${theme.card}" stroke="${theme.border}" stroke-width="2"/>${body.join('')}</svg>`;
    },
  };
  return c;
}

function icon(slug, x, y, size, color) {
  const found = Object.values(simpleIcons).find((i) => i?.slug === slug);
  if (found) return `<path transform="translate(${x} ${y}) scale(${size / 24})" fill="${color}" d="${found.path}"/>`;
  const shapes = {
    email: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 7 9 7 9-7"/>',
    linkedin: '<rect x="2" y="2" width="20" height="20" rx="3"/><path d="M7 10v7M7 7v.1M11 17v-7M11 13c0-4 6-4 6 0v4"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/>',
  };
  return `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round">${shapes[slug] ?? '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>'}</g>`;
}

// ---------- photo ----------
const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#fff"/>
<path d="M50 400c10-90 70-110 150-110s140 20 150 110z" fill="#444"/><ellipse cx="200" cy="185" rx="92" ry="112" fill="#c9a58f"/>
<path d="M100 180C85 40 320 30 300 185c-15-60-35-75-60-95-40 35-90 45-140 90z" fill="#222"/>
<g fill="#222"><ellipse cx="165" cy="190" rx="13" ry="8"/><ellipse cx="237" cy="190" rx="13" ry="8"/></g>
<path d="M165 248q36 24 72 0" stroke="#5a2a2a" stroke-width="9" fill="none"/></svg>`;

async function face() {
  const file = new URL(config.photo, root);
  const input = existsSync(file) ? await readFile(file) : Buffer.from(PLACEHOLDER);
  const { data: px, info } = await sharp(input).rotate().flatten({ background: '#fff' }).toColourspace('srgb')
    .resize({ width: 500, height: 500, fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;
  const at = (i) => [px[i * C], px[i * C + 1], px[i * C + 2]];

  // Plain background: flood fill from the top and sides with pixels close to the edge colours.
  const corners = [
    at(2 * W + 2),
    at(2 * W + W - 3),
    at(Math.floor(H * 0.4) * W + 2),
    at(Math.floor(H * 0.4) * W + W - 3),
    at(Math.floor(H * 0.65) * W + 2),
    at(Math.floor(H * 0.65) * W + W - 3),
  ];
  const bg = new Uint8Array(W * H), stack = [];
  for (let x = 0; x < W; x++) stack.push(x);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const i = stack.pop();
    if (bg[i] || !corners.some((k) => Math.hypot(...at(i).map((v, n) => v - k[n])) < config.backgroundTolerance)) continue;
    bg[i] = 1;
    if (i % W) stack.push(i - 1);
    if (i % W < W - 1) stack.push(i + 1);
    if (i >= W) stack.push(i - W);
    if (i < W * (H - 1)) stack.push(i + W);
  }

  // Head crop: top of the subject and its width in the rows just below. "crop" in config overrides it.
  let box = config.crop && { x: config.crop.x * W, y: config.crop.y * H, size: config.crop.size * W };
  if (!box) {
    const rows = [];
    for (let y = 0; y < H; y++) {
      let min = W, max = -1;
      for (let x = 0; x < W; x++) if (!bg[y * W + x]) { min = Math.min(min, x); max = x; }
      if (max - min > W * 0.03) rows.push({ y, min, max });
    }
    if (rows.length) {
      const top = rows[0].y, head = rows.filter((r) => r.y < top + (H - top) * 0.3);
      const mid = (list) => list.sort((a, b) => a - b)[list.length >> 1];
      const size = Math.min(mid(head.map((r) => r.max - r.min)) * 1.45, W, H);
      box = { x: mid(head.map((r) => (r.min + r.max) / 2)) - size / 2, y: top - size * 0.06, size };
    } else box = { x: 0, y: 0, size: Math.min(W, H) };
  }

  const cells = [];
  for (let gy = 0; gy < 40; gy++) for (let gx = 0; gx < 40; gx++) {
    let sum = 0, n = 0, total = 0;
    for (let y = Math.floor(box.y + gy * box.size / 40); y < box.y + (gy + 1) * box.size / 40; y++)
      for (let x = Math.floor(box.x + gx * box.size / 40); x < box.x + (gx + 1) * box.size / 40; x++) {
        total++;
        if (x < 0 || y < 0 || x >= W || y >= H || bg[y * W + x]) continue;
        const [r, g, b] = at(y * W + x);
        sum += 0.299 * r + 0.587 * g + 0.114 * b; n++;
      }
    cells.push({ gx, gy, v: n > total / 2 ? sum / n : null });
  }
  const values = cells.filter((c) => c.v !== null).map((c) => c.v).sort((a, b) => a - b);
  const lo = values[Math.floor(values.length * 0.02)], hi = values[Math.floor(values.length * 0.98)];
  for (const c of cells) if (c.v !== null) c.level = Math.max(0, Math.min(6, Math.floor(((c.v - lo) / (hi - lo || 1)) * 7)));
  return cells;
}
const faceCells = await face();

// ---------- cards ----------
const GLYPHS = Object.fromEntries(('A:ehhvhhh B:uhhuhhu C:ehggghe D:uhhhhhu E:vgguggv F:vgguggg G:ehgnhhf H:hhhvhhh I:e44444e J:72222ic ' +
  'K:hikokih L:ggggggv M:hrllhhh N:hhpljhh O:ehhhhhe P:uhhuggg Q:ehhhlid R:uhhukih S:fgge11u T:v444444 U:hhhhhhe V:hhhhha4 W:hhhllla ' +
  'X:hha4ahh Y:hha4444 Z:v1248gv 0:ehjlphe 1:4c4444e 2:eh1248v 3:v24210e 4:26aiv22 5:vgu11he 6:68guhhe 7:v124888 8:ehhehhe 9:ehhf12c ' +
  '-:000v000 .:00000cc _:000000v').split(' ').map((g) => [g[0], [...g.slice(2)].map((d) => parseInt(d, 32))]));

function header(t) {
  const c = card(1280, 420, 12, t), r = rng(config.username);
  faceCells.forEach((p) => {
    const rect = c.rect(30 + p.gx * 9, 30 + p.gy * 9, 8, p.v === null ? t.scale[0] : t.face[t === THEMES.light ? 6 - p.level : p.level]);
    c.anim('pop', (p.gx + p.gy) * 0.035, rect);
  });
  const name = [...config.name.toUpperCase()].slice(0, 8);
  const cols = name.length * 6 - 1, total = 51, offset = Math.floor((total - cols) / 2), x0 = 434, y0 = 80, s = 16;
  let base = '', noise = '';
  for (let x = 0; x < total; x++) for (let y = 0; y < 11; y++) {
    base += c.rect(x0 + x * s, y0 + y * s, 14, t.scale[0]);
    noise += c.rect(x0 + x * s, y0 + y * s, 14, t.scale[Math.floor(r() * 5)]);
  }
  c.css('noise', '@keyframes noise{0%{opacity:1}12%,94%{opacity:0}100%{opacity:1}}.noise{opacity:0;animation:noise 12s linear infinite}');
  c.add(`${base}<g class="noise">${noise}</g>`);
  name.forEach((ch, i) => GLYPHS[ch]?.forEach((bits, y) => {
    for (let b = 0; b < 5; b++) if (bits & (16 >> b)) {
      const col = offset + i * 6 + b;
      c.anim('pop', 1 + col * 0.05, c.rect(x0 + col * s, y0 + (y + 2) * s, 14, t.scale[3]));
    }
  }));
  c.css('sweep', '@keyframes sweep{0%,34%{opacity:0;transform:translateX(0)}36%{opacity:1}52%{opacity:1}54%,100%{opacity:0;transform:translateX(940px)}}.sweep{opacity:0;animation:sweep 12s linear infinite}');
  c.add(`<defs><linearGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<clipPath id="k"><rect x="${x0}" y="${y0}" width="${total * s}" height="${11 * s}"/></clipPath></defs><g clip-path="url(#k)"><rect class="sweep" x="${x0 - 120}" y="${y0}" width="120" height="${11 * s}" fill="url(#g)"/></g>`);
  c.anim('fade', 3.4, c.text(x0, 312, config.role, { size: 24, max: 816 }));
  c.anim('fade', 3.8, c.text(x0, 350, config.location, { size: 20, fill: t.sub, max: 816 }));
  return c.svg(`${config.name}, ${config.role}, ${config.location}`);
}

function about(t) {
  const list = config.about, h = 110 + list.length * 56, c = card(1280, h, 12, t);
  c.add(c.text(40, 52, '$ git log --graph', { size: 22, bold: true }));
  const top = 100, len = (list.length - 1) * 56, end = 0.6 + list.length * 0.7;
  const p = (s) => num((s / 12) * 100);
  c.css('draw', `@keyframes draw{0%,${p(0.6)}%{stroke-dashoffset:${len}}${p(end - 0.7)}%,88%{stroke-dashoffset:0}93%,100%{stroke-dashoffset:${len}}}.draw{stroke-dasharray:${len};animation:draw 12s linear infinite}`);
  if (len) c.add(`<path class="draw" d="M50 ${top}v${len}" stroke="${t.scale[2]}" stroke-width="4" fill="none"/>`);
  list.forEach((item, i) => {
    const y = top + i * 56, hash = createHash('sha1').update(item.message).digest('hex').slice(0, 7);
    const head = i === 0 ? '(HEAD -> main)' : '';
    const mx = 180 + (head ? head.length * 12 + 14 : 0);
    c.anim('pop', 0.6 + i * 0.7, c.rect(40, y - 10, 20, t.scale[i === 0 ? 3 : 2]));
    c.anim('fade', 0.8 + i * 0.7, c.text(80, y + 7, hash, { size: 20, fill: t.sub }) +
      (head ? c.text(180, y + 7, head, { size: 20, bold: true, fill: t.scale[3] }) : '') +
      c.text(mx, y + 7, item.message, { size: 20, max: 1030 - mx }) +
      c.text(1240, y + 7, item.date, { size: 18, fill: t.sub, anchor: 'end', max: 190 }));
  });
  return c.svg(`About: ${list.map((a) => `${a.message} (${a.date})`).join('; ')}`);
}

function stack(t) {
  const list = config.stack.slice(0, 16), h = 64 + Math.ceil(list.length / 8) * 152, c = card(1280, h, 11, t);
  list.forEach((tool, i) => {
    const x = 40 + (i % 8) * 152, y = 40 + Math.floor(i / 8) * 152;
    c.anim('flip', i * 0.14, c.rect(x, y, 136, t.card, `stroke="${t.border}" stroke-width="2"`) +
      icon(tool.icon, x + 44, y + 28, 48, t.scale[3]) + c.text(x + 68, y + 112, tool.name, { size: 16, anchor: 'middle', max: 124 }));
  });
  return c.svg(`Stack: ${list.map((s) => s.name).join(', ')}`);
}

function stats(t) {
  const c = card(630, 420, 10, t);
  const items = [['commits', data.commits], ['PRs', data.pullRequests], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos]];
  const max = Math.log1p(Math.max(1, ...items.map((i) => i[1])));
  c.add(c.text(32, 46, 'Stats', { size: 22, bold: true }));
  items.forEach(([label, value], i) => {
    const x = 50 + i * 112, blocks = value ? Math.max(1, Math.round((Math.log1p(value) / max) * 10)) : 0;
    for (let b = 0; b < blocks; b++) c.anim('drop', i * 0.3 + b * 0.12, c.rect(x + 27, 346 - b * 24 - 22, 22, t.scale[1 + Math.min(3, Math.floor(b / 2.5))]) +
      c.rect(x + 51, 346 - b * 24 - 22, 22, t.scale[1 + Math.min(3, Math.floor(b / 2.5))]));
    c.anim('fade', i * 0.3 + blocks * 0.12 + 0.3, c.text(x + 50, 346 - blocks * 24 - 10, fmt(value), { size: 22, bold: true, anchor: 'middle' }));
    c.add(c.text(x + 50, 376, label, { size: 17, fill: t.sub, anchor: 'middle' }));
  });
  c.sample();
  return c.svg(items.map(([l, v]) => `${v} ${l}`).join(', ') + (data.sample ? ' (sample data)' : ''));
}

function languages(t) {
  const c = card(630, 420, 11, t);
  const sorted = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 5), rest = sorted.slice(5).reduce((s, l) => s + l[1], 0);
  if (rest) top.push(['Other', rest]);
  const sum = top.reduce((s, l) => s + l[1], 0);
  // Largest remainder, so the grid always totals exactly 100 squares.
  const parts = top.map(([name, size]) => ({ name, exact: (size / sum) * 100, n: Math.floor((size / sum) * 100) }));
  [...parts].sort((a, b) => (b.exact % 1) - (a.exact % 1)).slice(0, sum ? 100 - parts.reduce((s, p) => s + p.n, 0) : 0).forEach((p) => p.n++);
  const colors = [t.scale[4], t.scale[3], t.scale[2], t.scale[1], t.sub, t.border];
  c.add(c.text(32, 46, 'Languages', { size: 22, bold: true }));
  const squares = parts.flatMap((p, i) => Array(p.n).fill(colors[i]));
  for (let i = 0; i < 100; i++) {
    const x = 32 + (i % 10) * 32, y = 70 + Math.floor(i / 10) * 32;
    c.add(c.rect(x, y, 28, t.scale[0]));
    if (squares[i]) c.anim('pop', i * 0.04, c.rect(x, y, 28, squares[i]));
  }
  parts.forEach((p, i) => c.anim('fade', 1 + i * 0.4, c.rect(382, 96 + i * 44, 18, colors[i]) +
    c.text(412, 111 + i * 44, p.name, { size: 17, max: 130 }) + c.text(598, 111 + i * 44, `${p.n}%`, { size: 17, fill: t.sub, anchor: 'end' })));
  if (!sum) c.add(c.text(382, 111, 'No code yet', { size: 17, fill: t.sub }));
  c.sample();
  return c.svg(`Languages: ${parts.map((p) => `${p.name} ${p.n}%`).join(', ')}${data.sample ? ' (sample data)' : ''}`);
}

function streaks() {
  const days = data.weeks.flat();
  let run = [], longest = [];
  for (const d of days) {
    run = d.contributionCount ? [...run, d] : [];
    if (run.length > longest.length) longest = run;
  }
  const list = days.at(-1)?.contributionCount ? days : days.slice(0, -1); // today may not have happened yet
  let i = list.length;
  while (i > 0 && list[i - 1].contributionCount) i--;
  return { longest, current: list.slice(i) };
}
const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const range = (s) => (s.length ? `${day(s[0].date)} to ${day(s.at(-1).date)}` : 'none yet');

function streak(t) {
  const c = card(1280, 300, 14, t), { longest, current } = streaks();
  const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
  const lit = new Set(longest.map((d) => d.date)), step = Math.min(0.15, 5 / (longest.length || 1));
  c.add(c.text(32, 46, 'The past year', { size: 22, bold: true }) + c.text(32, 262, 'Outlined squares: longest streak', { size: 15, fill: t.sub }));
  let order = 0;
  data.weeks.forEach((week, w) => week.forEach((d) => {
    const x = 32 + w * 17, y = 90 + d.weekday * 17;
    c.anim('pop', w * 0.04 + d.weekday * 0.02, c.rect(x, y, 14, t.scale[LEVEL[d.contributionLevel]]));
    if (lit.has(d.date)) {
      // Lights up one day at a time, but clears together with the graph underneath.
      const n = order++, at = 3 + n * step, p = (s) => num((s / c.period) * 100);
      c.css(`day${n}`, `@keyframes day${n}{0%,${p(at)}%{opacity:0}${p(at + 0.3)}%,88%{opacity:1}93%,100%{opacity:0}}.day${n}{animation:day${n} ${c.period}s linear infinite}`);
      c.add(c.rect(x, y, 14, t.scale[4], `class="day${n}" stroke="${t.text}" stroke-width="2"`));
    }
  }));
  [[data.total, 'total contributions', days0()], [current.length, 'current streak, days', range(current)], [longest.length, 'longest streak, days', range(longest)]]
    .forEach(([value, label, dates], i) => {
      const y = 62 + i * 76;
      c.anim('fade', 1 + i * 0.5, c.text(960, y, fmt(value), { size: 32, bold: true, fill: t.scale[3] }) +
        c.text(1070, y - 4, label, { size: 15, max: 186 }) + c.text(960, y + 24, dates, { size: 14, fill: t.sub, max: 300 }));
    });
  c.sample();
  return c.svg(`${data.total} contributions in the past year, current streak ${current.length} days, longest ${longest.length} days${data.sample ? ' (sample data)' : ''}`);
}
function days0() { const d = data.weeks.flat(); return range([d[0], d.at(-1)]); }

function projectsHeading(t) {
  const c = card(1280, 90, 10, t);
  for (let i = 0; i < 4; i++) c.anim('pop', i * 0.15, c.rect(32 + i * 26, 35, 20, t.scale[i + 1]));
  c.anim('fade', 0.6, c.text(150, 53, 'Projects', { size: 26, bold: true }));
  return c.svg('Projects');
}

function project(t, p, index) {
  const c = card(630, 260, 12, t), words = p.description.split(' '), lines = [''];
  for (const word of words) {
    if ((lines.at(-1) + ' ' + word).trim().length > 52) lines.push('');
    lines[lines.length - 1] = `${lines.at(-1)} ${word}`.trim();
  }
  if (lines.length > 3) lines.splice(3, Infinity, lines[2] + '…'), lines.splice(2, 1);
  for (let i = 0; i < 6; i++) c.anim('pop', index * 0.2 + i * 0.1, c.rect(600 - 20 - (i % 3) * 18, 28 + Math.floor(i / 3) * 18, 14, t.scale[1 + ((i + index) % 4)]));
  c.anim('fade', 0.3, c.text(32, 54, p.name, { size: 26, bold: true, max: 490 }));
  lines.forEach((line, i) => c.anim('fade', 0.6 + i * 0.25, c.text(32, 104 + i * 30, line, { size: 18, fill: t.sub, max: 566 })));
  c.anim('pop', 1.4, c.rect(32, 210, 16, t.scale[1 + (index % 4)]));
  c.anim('fade', 1.4, c.text(58, 224, p.language, { size: 17, max: 170 }));
  let x = 598;
  [...p.tags].slice(0, 3).reverse().forEach((tag, i) => {
    const width = Math.min(tag.length, 12) * 9 + 20;
    x -= width;
    c.anim('pop', 1.9 - i * 0.2, `<rect x="${x}" y="202" width="${width}" height="32" rx="6" fill="${t.scale[0]}"/>` + c.text(x + width / 2, 223, tag, { size: 15, anchor: 'middle', max: width - 12 }));
    x -= 10;
  });
  return c.svg(`${p.name}: ${p.description}`);
}

function link(t, l) {
  const c = card(300, 90, 10, t);
  const labelWidth = Math.min(190, l.label.length * 13.2);
  const width = 34 + 14 + labelWidth;
  const x = (300 - width) / 2;
  c.anim('flip', 0.2, icon(l.icon, x, 28, 34, t.scale[3]));
  c.anim('fade', 0.6, c.text(x + 48, 53, l.label, { size: 22, bold: true, max: 190 }));
  return c.svg(l.label);
}

function footer(t) {
  const c = card(1280, 170, 12, t);
  c.anim('fade', 0.2, c.text(40, 52, '$ git push origin main', { size: 22, bold: true }));
  for (let i = 0; i < 48; i++) {
    c.add(c.rect(40 + i * 25, 76, 21, t.scale[0]));
    c.anim('pop', 1 + i * 0.07, c.rect(40 + i * 25, 76, 21, t.scale[1 + Math.floor(i / 12)]));
  }
  c.anim('fade', 4.8, c.text(40, 138, 'Everything up-to-date', { size: 20, fill: t.sub }));
  return c.svg('git push origin main: Everything up-to-date');
}

// ---------- write ----------
await mkdir(new URL('profile/cards/', root), { recursive: true });
async function emit(name, draw, ...args) {
  let alt;
  for (const [mode, theme] of Object.entries(THEMES)) {
    const svg = await draw(theme, ...args);
    alt = svg.match(/aria-label="([^"]*)"/)[1];
    await writeFile(new URL(`profile/cards/${name}-${mode}.svg`, root), svg);
  }
  return (width, href) => {
    const picture = `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${alt}"></picture>`;
    return href ? `<a href="${esc(href)}">${picture}</a>` : picture;
  };
}
const row = (...items) => `<p align="center">\n${items.join('\n')}\n</p>`;
const md = [];
md.push(row((await emit('header', header))('100%')));
md.push(row((await emit('about', about))('100%')));
md.push(row((await emit('stack', stack))('100%')));
md.push(row((await emit('stats', stats))('49%'), (await emit('languages', languages))('49%')));
md.push(row((await emit('streak', streak))('100%')));
md.push(row((await emit('projects', projectsHeading))('100%')));
const projects = [];
for (const [i, p] of config.projects.slice(0, 4).entries()) projects.push((await emit(`project-${i + 1}`, project, p, i))('49%', p.url));
for (let i = 0; i < projects.length; i += 2) md.push(row(...projects.slice(i, i + 2)));
const links = [];
for (const [i, l] of config.links.slice(0, 4).entries()) links.push((await emit(`link-${i + 1}`, link, l))('23%', l.url));
md.push(row(...links));
md.push(row((await emit('footer', footer))('100%')));
md.push(row(`<picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/${config.username}/${config.username}/output/snake-dark.svg"><img src="https://raw.githubusercontent.com/${config.username}/${config.username}/output/snake-light.svg" width="100%" alt="Contribution graph snake animation"></picture>`));
await writeFile(new URL('README.md', root), md.join('\n\n') + '\n');
console.log(`Rendered cards${data.sample ? ' with sample data' : ''}.`);
