import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(path.join(root, 'profile/config.json'), 'utf8'));
const dataPath = path.join(root, 'profile/data/github.json');
let profileData = null;
try {
  profileData = JSON.parse(await readFile(dataPath, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const isSample = !profileData;
const sampleData = {
  contributions: {
    total: 0,
    commits: 512,
    pullRequests: 18,
    issues: 9,
    days: Array.from({ length: 365 }, (_, index) => {
      const date = new Date(Date.UTC(2025, 0, 1 + index));
      const count = (index * 17 + Math.floor(index / 11)) % 5 === 0 ? (index % 8) + 1 : 0;
      return { date: date.toISOString().slice(0, 10), weekday: date.getUTCDay(), contributionCount: count * 2 };
    })
  },
  repositories: { count: 12, stars: 47 },
  pullRequests: 18,
  issues: 9,
  followers: 26,
  languages: [
    { name: 'Python', color: '#3572A5', size: 54000 },
    { name: 'JavaScript', color: '#f1e05a', size: 33000 },
    { name: 'C#', color: '#178600', size: 18000 },
    { name: 'C++', color: '#f34b7d', size: 12000 },
    { name: 'C', color: '#555555', size: 8000 },
    { name: 'HTML', color: '#e34c26', size: 5000 },
    { name: 'CSS', color: '#663399', size: 3000 }
  ]
};
sampleData.contributions.total = sampleData.contributions.days.reduce((sum, day) => sum + day.contributionCount, 0);
const data = profileData ?? sampleData;
const palette = {
  light: {
    background: '#fcfbff',
    surface: '#f5f3fa',
    border: '#e7e2ef',
    text: '#24202d',
    muted: '#777181',
    faint: '#b7b0c2',
    accent: ['#f3f0f8', '#e3dcf0', '#cbbde4', '#ae9ad5', '#9075c3', '#7154a6', '#50377f'],
    empty: '#eeeaf3'
  },
  dark: {
    background: '#0d1117',
    surface: '#151b23',
    border: '#30363d',
    text: '#e6edf3',
    muted: '#9da7b3',
    faint: '#66717e',
    accent: ['#211a31', '#302445', '#42325f', '#5a4380', '#7659a3', '#9a7bc5', '#c8b3ea'],
    empty: '#212730'
  }
};
const fontPaths = [
  path.join(root, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'),
  path.join(root, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-ext-400-normal.woff2')
];
const cardsDir = path.join(root, 'profile/cards');
const animatedCells = [];
const animatedFlips = [];
const animatedDrops = [];
const animatedRows = [];
const animatedLines = [];
const animatedHighlights = [];
const htmlEscape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
})[char]);
const stableNumber = (text) => parseInt(createHash('sha256').update(text).digest('hex').slice(0, 8), 16);
const formatNumber = (value) => new Intl.NumberFormat('en-US').format(value);

function text(x, y, value, size = 14, color = 'text', extra = '') {
  return `<text x="${x}" y="${y}" class="${color}" font-size="${size}" ${extra}>${htmlEscape(value)}</text>`;
}

function panel(x, y, width, height, mode, radius = 16) {
  const colors = palette[mode];
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${colors.surface}" stroke="${colors.border}"/>`;
}

function tile(x, y, size, mode, level = 0, radius = 2, extra = '', extraClass = '', customColor) {
  const color = customColor ?? palette[mode].accent[Math.max(0, Math.min(6, level))];
  const index = animatedCells.length;
  animatedCells.push(index);
  return `<rect class="tile tile-${index} ${extraClass}" x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}" fill="${color}" ${extra}/>`;
}

function dropTile(x, y, size, mode, level, radius = 3) {
  const index = animatedDrops.length;
  animatedDrops.push(index);
  return tile(x, y, size, mode, level, radius, '', `drop-${index}`);
}

function flipGroup(content, inward = 1) {
  const index = animatedFlips.length;
  animatedFlips.push(inward);
  return `<g class="flip-${index}">${content}</g>`;
}

function sequenceGroup(content) {
  const index = animatedRows.length;
  animatedRows.push(index);
  return `<g class="sequence-${index}">${content}</g>`;
}

function branchLine(d, mode) {
  const index = animatedLines.length;
  animatedLines.push(index);
  return `<path class="branch-${index}" d="${d}" pathLength="1" stroke="${palette[mode].accent[4]}" stroke-width="2" fill="none"/>`;
}

function highlightTile(x, y, size, mode, level) {
  const index = animatedHighlights.length;
  animatedHighlights.push({ mode, level });
  return tile(x, y, size, mode, level, 2, '', `highlight-${index}`);
}

function iconSvg(iconName, x, y, size, color, fallbackLabel) {
  const icon = simpleIcons[iconName];
  if (icon?.path) {
    const viewBox = icon.svg.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 24 24';
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${viewBox}"><path fill="${color ?? `#${icon.hex}`}" d="${icon.path}"/></svg>`;
  }
  if (iconName === 'siLinkedin') {
    return `<g transform="translate(${x} ${y})"><rect width="${size}" height="${size}" rx="5" fill="#0a66c2"/><text x="${size / 2}" y="${size * 0.74}" text-anchor="middle" fill="#fff" style="font-family:Arial,sans-serif;font-size:${size * 0.62}px;font-weight:700">in</text></g>`;
  }
  return `<g transform="translate(${x} ${y})" fill="none" stroke="${color ?? '#8d7bb5'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="${size - 4}" height="${size - 4}" rx="5"/><path d="M7 ${size / 2}h${size - 14}M${size / 2} 7v${size - 14}"/>${text(size / 2, size / 2 + 4, fallbackLabel.slice(0, 1).toUpperCase(), 10, 'text', 'text-anchor="middle" stroke="none"')}</g>`;
}

const toolIcons = {
  'C': ['siC', 'C'],
  'C++': ['siCplusplus', '++'],
  'C#': ['siCsharp', '#'],
  Python: ['siPython', 'Py'],
  Git: ['siGit', 'Git'],
  GitHub: ['siGithub', 'GH'],
  'VS Code': ['siVisualstudiocode', 'VS'],
  Docker: ['siDocker', 'D'],
  Unity: ['siUnity', 'U'],
  Blender: ['siBlender', 'B'],
  React: ['siReact', 'R'],
  'Node.js': ['siNodedotjs', 'N'],
  PostgreSQL: ['siPostgresql', 'PG'],
  Linux: ['siLinux', 'L'],
  STM32: ['siStmicroelectronics', '32'],
  'n8n': ['siN8n', 'n8n']
};
const linkIcons = {
  github: 'siGithub',
  linkedin: 'siLinkedin',
  email: 'siGmail'
};

const pixelGlyphs = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110']
};

function pixelText(value, x, y, unit, mode, level = 6) {
  const cells = [];
  const normalized = value.toUpperCase();
  const glyphWidth = 5 * unit;
  normalized.split('').forEach((character, characterIndex) => {
    const glyph = pixelGlyphs[character];
    if (!glyph) return;
    glyph.forEach((row, rowIndex) => {
      [...row].forEach((filled, columnIndex) => {
        if (filled === '1') {
          cells.push(tile(x + characterIndex * (glyphWidth + unit) + columnIndex * unit, y + rowIndex * unit, unit, mode, level, Math.max(1, unit * 0.12)));
        }
      });
    });
  });
  return cells.join('');
}

function animationCss() {
  const cells = animatedCells.map((index, order) => {
    const progress = animatedCells.length < 2 ? 0 : order / (animatedCells.length - 1);
    const revealStart = 2 + progress * 16;
    const revealEnd = revealStart + 0.6;
    const clearStart = 80 + progress * 7;
    const clearEnd = clearStart + 0.6;
    return `@keyframes tile-${index}{0%,2%{opacity:.12} ${revealStart.toFixed(2)}%{opacity:.12} ${revealEnd.toFixed(2)}%,78%{opacity:1} ${clearStart.toFixed(2)}%{opacity:1} ${clearEnd.toFixed(2)}%,96%{opacity:.12} 100%{opacity:1}}.tile-${index}{animation:tile-${index} 12s linear infinite}`;
  }).join('');
  const flips = animatedFlips.map((direction, index) => {
    const progress = animatedFlips.length < 2 ? 0 : index / (animatedFlips.length - 1);
    const start = 4 + progress * 14;
    return `@keyframes flip-${index}{0%,${start.toFixed(2)}%{transform:rotateY(0);opacity:.12} ${(start + 0.35).toFixed(2)}%{transform:rotateY(${direction * 88}deg);opacity:.5} ${(start + 0.7).toFixed(2)}%,82%{transform:rotateY(0);opacity:1} 88%,96%{opacity:.12} 100%{transform:rotateY(0);opacity:1}}.flip-${index}{transform-box:fill-box;transform-origin:center;animation:flip-${index} 12s ease-in-out infinite}`;
  }).join('');
  const drops = animatedDrops.map((index, order) => {
    const progress = animatedDrops.length < 2 ? 0 : order / (animatedDrops.length - 1);
    const start = 4 + progress * 14;
    return `@keyframes drop-${index}{0%,${start.toFixed(2)}%{transform:translateY(-26px);opacity:0} ${(start + 0.7).toFixed(2)}%,82%{transform:translateY(0);opacity:1} 88%,96%{transform:translateY(-26px);opacity:0} 100%{transform:translateY(0);opacity:1}}.drop-${index}{animation:drop-${index} 12s ease-in-out infinite}`;
  }).join('');
  const rows = animatedRows.map((index, order) => {
    const progress = animatedRows.length < 2 ? 0 : order / (animatedRows.length - 1);
    const start = 4 + progress * 14;
    return `@keyframes sequence-${index}{0%,${start.toFixed(2)}%{opacity:.12} ${(start + 1.2).toFixed(2)}%,82%{opacity:1} 88%,96%{opacity:.12} 100%{opacity:1}}.sequence-${index}{animation:sequence-${index} 12s linear infinite}`;
  }).join('');
  const lines = animatedLines.map((index, order) => {
    const progress = animatedLines.length < 2 ? 0 : order / (animatedLines.length - 1);
    const start = 4 + progress * 14;
    return `@keyframes branch-${index}{0%,${start.toFixed(2)}%{stroke-dashoffset:1} ${(start + 1.2).toFixed(2)}%,82%{stroke-dashoffset:0} 88%,96%{stroke-dashoffset:1} 100%{stroke-dashoffset:0}}.branch-${index}{stroke-dasharray:1;stroke-dashoffset:1;animation:branch-${index} 12s ease-out infinite}`;
  }).join('');
  const highlights = animatedHighlights.map(({ mode, level }, index) => {
    const progress = animatedHighlights.length < 2 ? 0 : index / (animatedHighlights.length - 1);
    const start = 29 + progress * 18;
    const baseColor = palette[mode].accent[Math.max(0, Math.min(6, level))];
    const brightColor = palette[mode].accent[6];
    return `@keyframes highlight-${index}{0%,${start.toFixed(2)}%{fill:${baseColor}} ${(start + 0.7).toFixed(2)}%,78%{fill:${brightColor}} 90%,100%{fill:${baseColor}}}.highlight-${index}{animation:highlight-${index} 12s linear infinite}`;
  }).join('');
  return `${cells}${flips}${drops}${rows}${lines}${highlights}`;
}

async function svgDocument(width, height, mode, body, options = {}) {
  const colors = palette[mode];
  const sampleLabel = options.sample
    ? `<g><rect x="${width - 146}" y="14" width="126" height="27" rx="13" fill="${colors.surface}" stroke="${colors.border}"/>${text(width - 135, 32, 'Örnek veri', 11, 'muted')}</g>`
    : '';
  const visibleText = [...`${body}${sampleLabel}`.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)]
    .map((match) => match[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"))
    .join('');
  const usedCharacters = [...new Set(visibleText)];
  const fontFaces = [];
  for (const [index, fontPath] of fontPaths.entries()) {
    const characters = usedCharacters.filter((character) => {
      const codePoint = character.codePointAt(0);
      return index === 0
        ? codePoint <= 0x00ff || (codePoint >= 0x2000 && codePoint <= 0x206f) || codePoint === 0x20ac || codePoint === 0x2122 || codePoint === 0xfffd
        : codePoint >= 0x0100 && codePoint <= 0x02ff;
    });
    if (!characters.length) continue;
    const font = await subsetFont(await readFile(fontPath), characters.join(''), { targetFormat: 'woff2' });
    const unicodeRange = characters.map((character) => `U+${character.codePointAt(0).toString(16).toUpperCase()}`).join(',');
    fontFaces.push(`@font-face{font-family:JetBrainsMono;src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2');font-weight:400;unicode-range:${unicodeRange}}`);
  }
  const animation = animationCss();
  const css = `
    ${fontFaces.join('')}
    text{font-family:JetBrainsMono,monospace;fill:${colors.text}}
    .muted{fill:${colors.muted}}.faint{fill:${colors.faint}}.accentText{fill:${colors.accent[5]}}
    ${animation}
    .shine{animation:shine 12s ease-in-out infinite;transform-box:fill-box}
    @keyframes shine{0%,22%{opacity:0;transform:translateX(-620px)}26%{opacity:.42}39%{opacity:0;transform:translateX(660px)}100%{opacity:0;transform:translateX(660px)}}
    @media(prefers-reduced-motion:reduce){.tile{animation:none!important;opacity:1!important;transform:none!important}.shine{animation:none!important;opacity:0!important}[class^="flip-"]{animation:none!important;transform:none!important}[class^="sequence-"]{animation:none!important;opacity:1!important}[class^="branch-"]{animation:none!important;stroke-dashoffset:0!important}[class^="highlight-"]{animation:none!important}}
  `;
  animatedCells.length = 0;
  animatedFlips.length = 0;
  animatedDrops.length = 0;
  animatedRows.length = 0;
  animatedLines.length = 0;
  animatedHighlights.length = 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"><rect width="${width}" height="${height}" rx="20" fill="${colors.background}"/><style>${css}</style>${sampleLabel}${body}</svg>`;
}

async function saveCard(name, width, height, draw, sample = false) {
  for (const mode of ['light', 'dark']) {
    animatedCells.length = 0;
    const body = await draw(mode);
    const svg = await svgDocument(width, height, mode, body, { sample });
    await writeFile(path.join(cardsDir, `${name}-${mode}.svg`), `${svg}\n`, 'utf8');
  }
}

const heading = (title, mode) => `${text(38, 48, title, 19)}${text(38, 72, 'idoganeng  /  profile', 11, 'muted')}`;

async function header(mode) {
  const colors = palette[mode];
  const { data: pixels, info } = await sharp(path.join(root, config.avatar))
    .resize(40, 40, { fit: 'cover', position: 'attention' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const squares = [];
  const size = 7.5;
  const gap = 1.15;
  const originX = 71;
  const originY = 38;
  for (let y = 0; y < 40; y += 1) {
    for (let x = 0; x < 40; x += 1) {
      const offset = (y * 40 + x) * info.channels;
      const luminance = (pixels[offset] * 0.2126 + pixels[offset + 1] * 0.7152 + pixels[offset + 2] * 0.0722);
      const level = Math.max(0, Math.min(6, Math.floor(luminance / 256 * 7)));
      const isFlat = luminance > 246 && Math.abs(pixels[offset] - pixels[offset + 1]) < 4 && Math.abs(pixels[offset + 1] - pixels[offset + 2]) < 4;
      squares.push(tile(originX + x * (size + gap), originY + y * (size + gap), size, mode, isFlat ? 0 : level, 2));
    }
  }

  const grid = [];
  const seed = stableNumber(config.username);
  for (let col = 0; col < 51; col += 1) {
    for (let row = 0; row < 7; row += 1) {
      const value = (seed + col * 37 + row * 53 + col * row * 13) % 17;
      const level = value < 7 ? 0 : Math.min(5, Math.floor(value / 3));
      const x = 515 + col * 13;
      const y = 92 + row * 16;
      grid.push(tile(x, y, 9.5, mode, level, 2, `opacity="${value < 7 ? 0.65 : 0.24}"`));
    }
  }
  const name = config.name.toUpperCase();
  const nameScale = name.length > 10 ? 11 : 14;
  const nameWidth = name.length * 6 * nameScale;
  const nameX = 515 + Math.max(0, (650 - nameWidth) / 2);
  const nameY = 125;
  const nameArt = pixelText(name, nameX, nameY, nameScale, mode, 6);
  const role = config.role;
  const roleSize = role.length > 56 ? 12 : 14;
  return `
    ${panel(32, 24, 408, 372, mode, 20)}
    ${squares.join('')}
    ${text(526, 61, 'ENGINEERING / BUILDING / LEARNING', 11, 'muted')}
    ${grid.join('')}
    ${nameArt}
    <defs><linearGradient id="nameSweep" x1="0" x2="1"><stop offset="0" stop-color="${colors.background}" stop-opacity="0"/><stop offset=".48" stop-color="${colors.accent[6]}" stop-opacity=".85"/><stop offset="1" stop-color="${colors.background}" stop-opacity="0"/></linearGradient></defs>
    <rect class="shine" x="515" y="86" width="690" height="118" fill="url(#nameSweep)"/>
    ${text(526, 292, role, roleSize, 'muted')}
    ${text(526, 332, config.location, 14, 'accentText')}
    ${text(526, 370, `github.com/${config.username}`, 12, 'muted')}
  `;
}

function aboutCard(mode) {
  const colors = palette[mode];
  const rows = config.about.map((item, index) => {
    const hash = createHash('sha1').update(`${item.date}:${item.message}`).digest('hex').slice(0, 7);
    const y = 127 + index * 64;
    const line = index < config.about.length - 1
      ? branchLine(`M58 ${y + 10}v54`, mode)
      : '';
    const label = index === 0 ? '(HEAD -> main)' : '';
    const messageSize = item.message.length > 95 ? 10 : 11;
    return `${line}${sequenceGroup(`${tile(51, y - 10, 15, mode, 4 + (index % 3), 4)}${text(81, y, hash, 12, 'accentText')}${text(154, y, label, 11, 'muted')}${text(315, y, item.message, messageSize)}${text(1170, y, item.date, 11, 'muted', 'text-anchor="end"')}`)}`;
  }).join('');
  return `${heading('ABOUT  /  git log --graph', mode)}${panel(32, 91, 1216, 286, mode)}${text(54, 111, '*  (main)', 11, 'muted')}${rows}${text(54, 357, '4 commits  /  newest first', 11, 'muted')}`;
}

function stackCard(mode) {
  const cellW = 145;
  const cellH = 88;
  const startX = 43;
  const startY = 100;
  const items = config.tools.map((tool, index) => {
    const x = startX + (index % 8) * 149;
    const y = startY + Math.floor(index / 8) * 104;
    const icon = toolIcons[tool] ?? [];
    const tileContent = `${panel(x, y, cellW, cellH, mode, 12)}${iconSvg(icon[0], x + 17, y + 22, 24, null, icon[1] ?? tool)}${text(x + 54, y + 51, tool, tool.length > 12 ? 11 : 13)}${text(x + 54, y + 68, 'TOOL', 9, 'muted')}`;
    return flipGroup(tileContent, index % 8 < 4 ? 1 : -1);
  }).join('');
  return `${heading('STACK  /  tools & technologies', mode)}${items}`;
}

function statsCard(mode) {
  const stats = [
    ['COMMITS', data.contributions.commits],
    ['PULL REQUESTS', data.pullRequests],
    ['ISSUES', data.issues],
    ['STARS', data.repositories.stars],
    ['REPOSITORIES', data.repositories.count]
  ];
  const towers = stats.map(([label, count], index) => {
    const x = 57 + index * 118;
    const height = count === 0 ? 8 : Math.max(8, Math.log2(count + 1) * 13);
    const blocks = Math.max(1, Math.min(9, Math.ceil(height / 13)));
    const cells = Array.from({ length: blocks }, (_, level) => dropTile(x + 18, 245 - level * 14, 28, mode, Math.min(6, 2 + level), 4)).join('');
    return `${text(x + 32, 111, formatNumber(count), 19, 'accentText', 'text-anchor="middle"')}${text(x + 32, 132, label, 9, 'muted', 'text-anchor="middle"')}${cells}`;
  }).join('');
  return `${heading('STATISTICS  /  public activity', mode)}${panel(32, 91, 566, 271, mode)}${towers}${text(54, 337, 'Log-scaled blocks  /  public repositories', 10, 'muted')}`;
}

function languagesCard(mode) {
  const sorted = data.languages.filter((language) => language.size > 0).sort((a, b) => b.size - a.size);
  const total = sorted.reduce((sum, language) => sum + language.size, 0);
  const top = sorted.slice(0, 5);
  const otherSize = sorted.slice(5).reduce((sum, language) => sum + language.size, 0);
  const categories = otherSize > 0 ? [...top, { name: 'Other', size: otherSize, color: palette[mode].accent[2] }] : top;
  const percentages = categories.map((language) => (language.size / total) * 100);
  const assigned = percentages.map((percentage) => Math.floor(percentage));
  const remainder = 100 - assigned.reduce((sum, value) => sum + value, 0);
  const order = percentages.map((percentage, index) => ({ index, fraction: percentage - assigned[index] }))
    .sort((a, b) => b.fraction - a.fraction);
  for (let index = 0; index < remainder; index += 1) {
    const category = order[index % order.length];
    if (category) assigned[category.index] += 1;
  }
  let squares = '';
  const legend = [];
  let squareIndex = 0;
  categories.forEach((language, index) => {
    const color = palette[mode].accent[6 - index];
    for (let count = 0; count < assigned[index]; count += 1) {
      const x = 48 + (squareIndex % 10) * 22;
      const y = 109 + Math.floor(squareIndex / 10) * 22;
      squares += tile(x, y, 16, mode, Math.min(6, index + 1), 3, '', '', color);
      squareIndex += 1;
    }
    if (assigned[index] > 0) {
      legend.push(`<circle cx="289" cy="${115 + legend.length * 37}" r="5" fill="${color}"/>${text(303, 120 + (legend.length) * 37, language.name, 11)}${text(570, 120 + (legend.length) * 37, `${assigned[index]}%`, 10, 'muted', 'text-anchor="end"')}`);
    }
  });
  while (squareIndex < 100) {
    const x = 48 + (squareIndex % 10) * 22;
    const y = 109 + Math.floor(squareIndex / 10) * 22;
    squares += `<rect x="${x}" y="${y}" width="16" height="16" rx="3" fill="${palette[mode].empty}"/>`;
    squareIndex += 1;
  }
  return `${heading('LANGUAGES  /  byte share', mode)}${panel(32, 91, 566, 271, mode)}${squares}${legend.join('')}${text(48, 350, '100 squares  /  1% each', 10, 'muted')}`;
}

function streakCard(mode) {
  const calendar = data.contributions.days;
  const byDate = new Map(calendar.map((day) => [day.date, day.contributionCount]));
  const sortedDates = [...byDate.keys()].sort();
  let best = { length: 0, start: '', end: '' };
  let current = null;
  for (const date of sortedDates) {
    if ((byDate.get(date) ?? 0) > 0) {
      const previous = current?.end ? new Date(`${current.end}T00:00:00Z`) : null;
      const currentDate = new Date(`${date}T00:00:00Z`);
      if (previous && currentDate - previous === 86400000) {
        current.end = date;
        current.length += 1;
      } else {
        current = { start: date, end: date, length: 1 };
      }
      if (current.length > best.length) best = { ...current };
    } else {
      current = null;
    }
  }
  let latestStreak = 0;
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const lastActive = (byDate.get(today) ?? 0) > 0
    ? today
    : (byDate.get(yesterday) ?? 0) > 0 ? yesterday : null;
  if (lastActive) {
    for (let offset = 0; offset < sortedDates.length; offset += 1) {
      const date = new Date(`${lastActive}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() - offset);
      const dateString = date.toISOString().slice(0, 10);
      if ((byDate.get(dateString) ?? 0) === 0) break;
      latestStreak += 1;
    }
  }
  const startDate = sortedDates[0] ? new Date(`${sortedDates[0]}T00:00:00Z`) : new Date();
  const firstWeekday = startDate.getUTCDay();
  const weeks = Math.ceil((calendar.length + firstWeekday) / 7);
  const cellSize = 10;
  const gap = 3;
  const cells = calendar.map((day, index) => {
    const date = new Date(`${day.date}T00:00:00Z`);
    const column = Math.floor((index + firstWeekday) / 7);
    const row = date.getUTCDay();
    const count = day.contributionCount;
    const level = count === 0 ? 0 : Math.min(6, Math.ceil(Math.log2(count + 1)));
    const onBestStreak = best.start && day.date >= best.start && day.date <= best.end;
    return onBestStreak
      ? highlightTile(48 + column * (cellSize + gap), 123 + row * (cellSize + gap), cellSize, mode, level)
      : tile(48 + column * (cellSize + gap), 123 + row * (cellSize + gap), cellSize, mode, level, 2);
  }).join('');
  const formatDate = (date) => date ? new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '—';
  const statsX = 890;
  return `${heading('STREAK  /  contribution calendar', mode)}${panel(32, 91, 1216, 287, mode)}${text(51, 112, `${weeks} weeks  /  each square represents one day`, 10, 'muted')}${cells}
    ${text(statsX, 148, formatNumber(data.contributions.total), 28, 'accentText')}
    ${text(statsX, 171, 'CONTRIBUTIONS', 10, 'muted')}
    ${text(statsX, 224, String(latestStreak), 23)}${text(statsX + 104, 224, String(best.length), 23)}
    ${text(statsX, 246, 'CURRENT STREAK', 9, 'muted')}    ${text(statsX + 104, 246, 'LONGEST IN YEAR', 9, 'muted')}
    ${text(statsX + 104, 269, `${formatDate(best.start)} — ${formatDate(best.end)}`, 9, 'muted')}
    ${text(51, 357, 'Less', 10, 'muted')}${palette[mode].accent.map((color, index) => `<rect x="${90 + index * 16}" y="348" width="11" height="11" rx="2" fill="${color}"/>`).join('')}${text(211, 357, 'More', 10, 'muted')}`;
}

function projectTitle(mode) {
  const squares = Array.from({ length: 8 }, (_, index) =>
    tile(1175 + (index % 4) * 16, 29 + Math.floor(index / 4) * 16, 9, mode, 2 + (index % 5), 2)
  ).join('');
  return sequenceGroup(`${text(42, 48, 'PROJECTS  /  selected work', 19)}${text(42, 73, 'Four repositories  /  click a card to open', 11, 'muted')}${squares}`);
}

function projectCard(mode, index) {
  const project = config.projects[index];
  const x = 32 + (index % 2) * 618;
  const y = 24 + Math.floor(index / 2) * 197;
  const colors = palette[mode];
  const dotColors = { JavaScript: colors.accent[5], Python: colors.accent[5], 'C#': colors.accent[5], JSON: colors.accent[5] };
  const tags = project.tags.map((tag, tagIndex) => {
    const tagX = x + 22 + tagIndex * 111;
    return `<rect x="${tagX}" y="${y + 137}" width="99" height="25" rx="12" fill="${colors.background}" stroke="${colors.border}"/>${text(tagX + 11, y + 154, tag, 10, 'muted')}`;
  }).join('');
  const ornament = tile(x + 568, y + 21, 7, mode, 4, 2);
  return sequenceGroup(`${panel(x, y, 598, 177, mode, 14)}${text(x + 22, y + 38, project.name, 16, 'accentText')}${text(x + 22, y + 64, project.description, project.description.length > 70 ? 10 : 11)}<circle cx="${x + 29}" cy="${y + 91}" r="5" fill="${dotColors[project.language] ?? colors.accent[4]}"/>${text(x + 43, y + 95, project.language, 10, 'muted')}${tags}${text(x + 568, y + 38, '>', 13, 'muted', 'text-anchor="end"')}${ornament}`);
}

function linkCard(mode, index) {
  const link = config.links[index];
  const x = 32;
  const y = 20;
  const ornament = tile(x + 373, y + 12, 6, mode, 4, 2);
  return `${panel(x, y, 398, 78, mode, 15)}${iconSvg(linkIcons[link.icon], x + 24, y + 26, 26, null, link.label)}${text(x + 72, y + 48, link.label, 14)}${text(x + 360, y + 48, 'OPEN  >', 9, 'muted', 'text-anchor="end"')}${ornament}`;
}

function footer(mode) {
  const colors = palette[mode];
  const progress = Array.from({ length: 24 }, (_, index) => tile(474 + index * 14, 35, 10, mode, index < 17 ? 2 + (index % 5) : 0, 2)).join('');
  return `${text(42, 55, 'git push origin main', 13, 'muted')}${progress}${text(850, 55, 'Her şey güncel', 12, 'accentText')}${text(1224, 55, '>', 15, 'muted', 'text-anchor="end"')}`;
}

async function renderCards() {
  await mkdir(cardsDir, { recursive: true });
  const jobs = [
    () => saveCard('header', 1280, 420, header),
    () => saveCard('about', 1280, 400, aboutCard),
    () => saveCard('stack', 1280, 320, stackCard),
    () => saveCard('stats', 630, 400, statsCard, isSample),
    () => saveCard('languages', 630, 400, languagesCard, isSample),
    () => saveCard('streak', 1280, 400, streakCard, isSample),
    () => saveCard('projects-title', 1280, 96, projectTitle),
    ...config.projects.map((_, index) => () => saveCard(`project-${index + 1}`, 630, 205, (mode) => projectCard(mode, index))),
    ...config.links.map((_, index) => () => saveCard(`link-${config.links[index].icon}`, 420, 118, (mode) => linkCard(mode, index))),
    () => saveCard('footer', 1280, 92, footer)
  ];
  for (const render of jobs) await render();
}

const cardList = [
  { name: 'header', alt: 'Ibrahim profile header with a pixel-art avatar, name, role, and location', width: '100%' },
  { name: 'about', alt: 'About Ibrahim, shown as a git commit timeline', width: '100%' },
  { name: 'stack', alt: "Ibrahim's tools and technologies", width: '100%' },
  { name: 'stats', alt: 'GitHub commits, pull requests, issues, stars, and repositories', width: '49%' },
  { name: 'languages', alt: 'Programming language proportions across public repositories', width: '49%' },
  { name: 'streak', alt: 'Yearly GitHub contribution graph and contribution streaks', width: '100%' },
  { name: 'projects-title', alt: 'Selected projects', width: '100%' },
  ...config.projects.map((project, index) => ({
    name: `project-${index + 1}`,
    alt: project.description,
    width: '49%',
    url: project.url
  })),
  ...config.links.map((link) => ({
    name: `link-${link.icon}`,
    alt: `${link.label} contact link`,
    width: '32%',
    url: link.url
  })),
  { name: 'footer', alt: 'git push origin main — all up to date', width: '100%' }
];

function cardHtml(card, mode, preview) {
  const source = `profile/cards/${card.name}-${mode}.svg`;
  if (preview) {
    const image = `<img src="${source}" width="${card.width}" alt="${htmlEscape(card.alt)}">`;
    return card.url ? `<a href="${htmlEscape(card.url)}">${image}</a>` : image;
  }
  const picture = `<picture><source media="(prefers-color-scheme: dark)" srcset="${source.replace(`-${mode}.svg`, '-dark.svg')}"><img src="${source.replace(`-${mode}.svg`, '-light.svg')}" width="${card.width}" alt="${htmlEscape(card.alt)}"></picture>`;
  return card.url ? `<a href="${htmlEscape(card.url)}">${picture}</a>` : picture;
}

function profileMarkup(mode, preview = false) {
  const groups = [
    [cardList[0]],
    [cardList[1]],
    [cardList[2]],
    [cardList[3], cardList[4]],
    [cardList[5]],
    [cardList[6]],
    [cardList[7], cardList[8]],
    [cardList[9], cardList[10]],
    [cardList[11], cardList[12], cardList[13]],
    [cardList[14]]
  ];
  return groups.map((group) => `<div class="card-row">${group.map((card) => cardHtml(card, mode, preview)).join('')}</div>`).join('\n');
}

function makeReadme() {
  const rows = profileMarkup('light')
    .replaceAll('<div class="card-row">', '<p align="center">')
    .replaceAll('</div>', '</p>');
  return `<!-- Generated by profile/render.mjs. Edit profile/config.json instead. -->\n${rows}\n`;
}

function makePreview() {
  const light = profileMarkup('light', true);
  const dark = profileMarkup('dark', true);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${htmlEscape(config.name)} — profile cards preview</title>
  <style>
    *{box-sizing:border-box}body{margin:0;padding:24px;background:#f3f1f7;color:#24202d;font:14px system-ui,sans-serif}
    header{max-width:1810px;margin:0 auto 20px;display:flex;justify-content:space-between;align-items:center}
    h1{font-size:20px;margin:0}header p{margin:4px 0;color:#777181}
    main{max-width:1810px;margin:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px}
    section{min-width:0;padding:16px;border-radius:16px;background:#fff;box-shadow:0 6px 24px #251b3510}
    h2{margin:0 0 14px;font-size:15px} .card-row{display:flex;align-items:flex-start;justify-content:center;gap:1%;margin:0 0 8px}
    .card-row picture{display:block;min-width:0;line-height:0} .card-row img{display:block;height:auto}
    .card-row img[width="100%"]{width:100%}.card-row img[width="49%"]{width:49%}.card-row img[width="32%"]{width:32%}
    .card-row>a{display:block;width:49%;line-height:0}.card-row>a img{width:100%}
    .card-row a:has(img[width="32%"]){width:32%}
    @media(max-width:900px){main{grid-template-columns:1fr}header{align-items:flex-start;flex-direction:column;gap:8px}}
  </style>
</head>
<body>
  <header><div><h1>${htmlEscape(config.name)} — animated profile cards</h1><p>README-width card previews · light and dark themes · ${isSample ? 'Sample data shown' : 'Live GitHub data'}</p></div><p>Each panel is 860px wide on desktop</p></header>
  <main>
    <section><h2>Light theme</h2>${light}</section>
    <section style="background:#0d1117;color:#e6edf3"><h2>Dark theme</h2>${dark}</section>
  </main>
</body>
</html>
`;
}

await renderCards();
await writeFile(path.join(root, 'README.md'), makeReadme(), 'utf8');
await writeFile(path.join(root, 'profile/preview.html'), makePreview(), 'utf8');
console.log(`Rendered ${cardList.length} cards in light and dark themes${isSample ? ' using sample data' : ''}.`);
