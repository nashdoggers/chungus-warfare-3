'use strict';
// Draws the graphics of the public page: banner, link preview, the icons of the table and the picture of the two PCs.
//   node tools/page-art.js [folder]      needs Edge; writes into docs/pictures
// All of it is our own drawing, in the colours and with the lettering of our launcher (look.c): a map with two routes, green for player one and
// white for player two. Nothing here is taken from the game.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const out = path.resolve(process.argv[2] || path.join(__dirname, '../docs/pictures'));
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
const PAPER = '#0c0f0e', PANEL = '#171c1b', STRIP = '#252d2c', NOTE = '#3d4633', INK = '#f0f1eb', SOFT = '#c6cbbd', MUTED = '#91998d', LINE = '#3b4542', LIME = '#a6cc52', SLATE = '#333d3b', NEXT = '#537228';
const ONE = LIME, TWO = INK, FONT = `font-family="Bahnschrift, 'Segoe UI', sans-serif"`;
// A title as in the launcher: wide letters, all of them capitals, the first one of a word higher.
const title = (x, y, size, text, colour = INK, wide = 1.22) => `<text transform="translate(${x} ${y}) scale(${wide} 1)" ${FONT} font-size="${size}" fill="${colour}">${text.split(' ').map(w => /^[a-z]/i.test(w) ? `${w[0].toUpperCase()}<tspan font-size="${size * 0.8}">${w.slice(1).toUpperCase()}</tspan>` : w).join(' ')}</text>`;
// The narrow, heavy capitals of its buttons.
const narrow = (x, y, size, text, colour, more = '') => `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="600" style="font-stretch:75%" fill="${colour}" ${more}>${text}</text>`;
const panel = (x, y, w, h, name, inside, body = PANEL) => `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" fill="${body}"/><rect width="${w}" height="34" fill="${STRIP}"/><path d="M0 .5H${w}" stroke="${LINE}"/>${title(16, 24, 19, name, SOFT)}${inside}</g>`;
const button = (x, y, w, h, text, colour, edge) => `<rect x="${x + .5}" y="${y + .5}" width="${w - 1}" height="${h - 1}" fill="${colour}" stroke="${edge}"/>${narrow(x + w / 2, y + h / 2 + 11, 32, text, '#fff', 'text-anchor="middle"')}`;

// Heights of a country that does not exist, and the lines of equal height through it (marching squares).
const hills = [[250, 330, 1, 150], [620, 80, 0.8, 130], [880, 420, 1.1, 170], [1130, 120, 1, 150], [1290, 470, 0.9, 160], [40, 40, 0.7, 140], [480, 560, 0.8, 150], [760, 250, -0.5, 110]];
const height = (x, y) => hills.reduce((h, [a, b, k, r]) => h + k * Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (2 * r * r)), 0) + 0.05 * Math.sin(x / 47) * Math.cos(y / 39);
function contours(w, h, step = 8) {
  let thin = '', thick = '';
  for (let n = 0, level = -0.3; level < 1.5; level += 0.085, n++) {
    let d = '';
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
      const c = [[x, y], [x + step, y], [x + step, y + step], [x, y + step]], v = c.map(p => height(...p) - level), cut = [];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (v[i] > 0 !== v[j] > 0) { const t = v[i] / (v[i] - v[j]); cut.push([c[i][0] + (c[j][0] - c[i][0]) * t, c[i][1] + (c[j][1] - c[i][1]) * t].map(q => q.toFixed(1)).join(' ')); } }
      for (let i = 0; i + 1 < cut.length; i += 2) d += `M${cut[i]}L${cut[i + 1]}`;
    }
    if (n % 5) thin += d; else thick += d;
  }
  return `<path d="${thin}" stroke="#91998d" stroke-opacity=".13" fill="none"/><path d="${thick}" stroke="#91998d" stroke-opacity=".26" fill="none"/>`;
}
function grid(w, h) {
  let s = ''; for (let x = 80; x < w; x += 80) s += `M${x} 0V${h}`; for (let y = 80; y < h; y += 80) s += `M0 ${y}H${w}`;
  return `<path d="${s}" stroke="#91998d" stroke-opacity=".07" fill="none"/>`;
}
const tag = (x, y, text, colour) => `<g transform="translate(${x} ${y})"><rect x="-24" y="-16" width="48" height="32" fill="${colour}"/>${narrow(0, 8, 24, text, PAPER, 'text-anchor="middle"')}</g>`;
// Both routes in a box of 560 x 400: they start apart and end at the same target.
const routes = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})" fill="none" stroke-linecap="round" stroke-width="5">
  <path d="M30 60C120 30 150 130 230 118S330 40 392 92 430 170 462 196" stroke="${ONE}" stroke-dasharray="1 13"/>
  <path d="M60 350C130 380 170 280 250 300S350 372 400 318 436 236 462 208" stroke="${TWO}" stroke-dasharray="1 13"/>
  <g stroke-width="3"><circle cx="230" cy="118" r="7" fill="${PAPER}" stroke="${ONE}"/><circle cx="392" cy="92" r="7" fill="${PAPER}" stroke="${ONE}"/><circle cx="250" cy="300" r="7" fill="${PAPER}" stroke="${TWO}"/><circle cx="400" cy="318" r="7" fill="${PAPER}" stroke="${TWO}"/></g>
  <g transform="translate(478 202)" stroke="${INK}" stroke-width="3"><circle r="34" stroke-opacity=".35"/><circle r="22"/><circle r="5" fill="${INK}"/><path d="M0-46V-34M0 34V46M-46 0H-34M34 0H46"/></g></g>
  ${tag(x + 30 * k, y + 60 * k, 'P1', ONE)}${tag(x + 60 * k, y + 350 * k, 'P2', TWO)}`;
const ground = (w, h) => `<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${PAPER}"/><stop offset="1" stop-color="#1d2421"/></linearGradient><linearGradient id="s"><stop stop-color="${PAPER}"/><stop offset=".2" stop-color="${PAPER}" stop-opacity=".9"/><stop offset=".7" stop-color="${PAPER}" stop-opacity="0"/></linearGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>${grid(w, h)}${contours(w, h)}<rect width="${w}" height="${h}" fill="url(#s)"/>`;
// The bar of a chosen line in the launcher's list, with its tag.
const chosen = (x, y, w, text, tagged) => `<g transform="translate(${x} ${y})"><defs><linearGradient id="c"><stop stop-color="#6b7762"/><stop offset="1" stop-color="#262d29"/></linearGradient></defs><rect width="${w}" height="40" fill="url(#c)"/><rect width="6" height="40" fill="${LIME}"/>${narrow(22, 28, 24, text, '#fff')}<rect x="${w - 132.5}" y="8.5" width="120" height="23" fill="none" stroke="${LIME}"/><text x="${w - 72}" y="26" text-anchor="middle" ${FONT} font-size="16" style="font-stretch:87.5%" fill="${LIME}">${tagged}</text></g>`;
const words = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">
  ${title(0, 0, 20, 'For the 2011 game on Steam', MUTED)}
  ${title(-3, 84, 78, 'Modern Warfare 3', INK, 1.02)}
  ${narrow(0, 146, 54, 'CAMPAIGN CO-OP MOD', LIME)}
  ${chosen(0, 176, 560, 'TWO PLAYERS, TWO PCS, ONE CAMPAIGN', 'FREE FAN MOD')}
  <text y="250" ${FONT} font-size="18" style="font-stretch:87.5%" fill="${MUTED}">Unofficial. Not connected to Activision or Valve.</text></g>`;
const svg = (w, h, inside, round = 0) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><clipPath id="edge"><rect width="${w}" height="${h}" rx="${round}"/></clipPath></defs><g clip-path="url(#edge)">${inside}</g></svg>`;

const line = `fill="none" stroke="${LIME}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"`, solid = `fill="${LIME}"`;
const icons = {
  eyes: `<g ${line}><path d="M12 32C20 19 44 19 52 32 44 45 20 45 12 32Z"/><circle cx="32" cy="32" r="7"/></g><circle cx="32" cy="32" r="2.6" ${solid}/>`,
  gunner: `<g ${line}><path d="M13 22V13H22M42 13H51V22M51 42V51H42M22 51H13V42"/><circle cx="32" cy="32" r="9"/><path d="M32 18V26M32 38V46M18 32H26M38 32H46"/></g>`,
  keys: `<g ${line}><circle cx="22" cy="20" r="7"/><path d="M22 27V51M22 43H29M22 50H28"/></g><g ${line} style="stroke:${INK}"><circle cx="43" cy="20" r="7"/><path d="M43 27V51M43 43H50M43 50H49"/></g>`,
  floating: `<g ${line}><g transform="rotate(38 32 32)"><circle cx="32" cy="17" r="5"/><path d="M32 23V38M32 27L21 21M32 27L43 21M32 38L24 48M32 38L40 48"/></g><path d="M11 40C10 47 15 53 22 54M53 24C54 17 49 11 42 10"/></g>`,
  plane: `<path d="M32 9L36 17V25L55 31V37L36 36V46L43 51V55L32 53 21 55V51L28 46V36L9 37V31L28 25V17Z" ${line}/>`,
  drone: `<g ${line}><path d="M32 22V46M8 32L32 27 56 32M25 47H39"/><path d="M23 16C28 11 36 11 41 16"/></g><circle cx="32" cy="22" r="3.4" ${solid}/>`,
  tank: `<g ${line}><path d="M11 40H50L54 45 48 52H15L9 46Z"/><path d="M19 39L23 28H38L42 39M39 32H57"/></g><g ${solid}><circle cx="20" cy="46" r="2.4"/><circle cx="31" cy="46" r="2.4"/><circle cx="42" cy="46" r="2.4"/></g>`,
};
const pictures = {
  'banner.png': [1280, 400, 1.5, svg(1280, 400, ground(1280, 400) + routes(700, 0, 0.98) + words(56, 84, 1))],
  'link-preview.png': [1280, 640, 1, svg(1280, 640, ground(1280, 640) + routes(690, 96, 1.08) + words(64, 196, 1.02))],
  'two-pcs.png': [1280, 220, 1.5, svg(1280, 220, ground(1280, 220)
    + panel(40, 34, 380, 152, 'Player one', button(16, 50, 348, 52, 'HOST THIS MISSION', NEXT, '#668b33') + `<text x="16" y="134" ${FONT} font-size="18" style="font-stretch:87.5%" fill="${MUTED}">Picks the mission and reads out the address</text>`)
    + panel(860, 34, 380, 152, 'Player two', button(16, 50, 348, 52, 'JOIN', SLATE, '#4a5753') + `<text x="16" y="134" ${FONT} font-size="18" style="font-stretch:87.5%" fill="${MUTED}">Types in that address</text>`)
    + panel(480, 34, 320, 152, 'Between you', narrow(16, 74, 27, 'The same home network,', INK) + narrow(16, 106, 27, 'or a VPN.', INK) + `<text x="16" y="136" ${FONT} font-size="18" style="font-stretch:87.5%" fill="${SOFT}">No open port, no server</text>`, NOTE)
    + `<g stroke-width="5" stroke-dasharray="1 12" stroke-linecap="round"><path d="M432 110H470" stroke="${ONE}"/><path d="M812 110H850" stroke="${TWO}"/></g>`)],
};
for (const [name, drawing] of Object.entries(icons)) pictures[`icon-${name}.png`] = [64, 64, 2, svg(64, 64, `<rect width="64" height="64" fill="${PANEL}"/><rect x="1" y="1" width="62" height="62" fill="none" stroke="${LINE}" stroke-width="2"/>${drawing}`)];

if (!EDGE) throw new Error('Edge is not there');
fs.mkdirSync(out, { recursive: true });
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'page-art-'));
for (const [name, [w, h, k, text]] of Object.entries(pictures)) {
  const page = path.join(work, 'page.html');
  fs.writeFileSync(page, `<!DOCTYPE html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}svg{display:block}</style>${text}`);
  // Edge makes no window narrower than about 500: small ones are cut out by the page itself.
  execFileSync(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000', `--force-device-scale-factor=${k}`, `--window-size=${w},${h}`, `--user-data-dir=${path.join(work, 'edge')}`, `--screenshot=${path.join(out, name)}`, 'file:///' + page.replace(/\\/g, '/')], { stdio: 'ignore', timeout: 30000 });
  console.log(name, Math.round(fs.statSync(path.join(out, name)).size / 1024) + ' KB');
}
try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* Edge still holds a file: Windows cleans its temp folder itself */ }
