import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { ROOT } from './lib/tokens.mjs';
import { FONT_PATHS } from './lib/text.mjs';

const args = process.argv.slice(2);
const requestedFiles = args.filter((a) => !a.startsWith('--'));
const sheetArg = args.find((a) => a.startsWith('--sheet='));
const sheetName = sheetArg ? sheetArg.split('=')[1] : 'contact-sheet.png';

const assetsDir = path.join(ROOT, 'assets');
const outDir = path.join(ROOT, '.preview');
fs.mkdirSync(outDir, { recursive: true });

const svgFiles = requestedFiles.length > 0
  ? requestedFiles
  : fs.readdirSync(assetsDir).filter((f) => f.endsWith('.svg')).sort();

const fontFiles = Object.values(FONT_PATHS);
const widths = [1200, 830, 360];
const bgs = ['#FFFFFF', '#0D1117'];

const panelEntries = [];

for (const svgFile of svgFiles) {
  const rawSvg = fs.readFileSync(path.join(assetsDir, svgFile), 'utf8');
  for (const bg of bgs) {
    for (const w of widths) {
      const resvg = new Resvg(rawSvg, {
        background: bg,
        fitTo: { mode: 'width', value: w },
        font: {
          fontFiles,
          loadSystemFonts: false,
          defaultFontFamily: 'JetBrains Mono',
        },
      });
      const rendered = resvg.render();
      const pngBuffer = rendered.asPng();
      const stem = svgFile.replace(/\.svg$/, '');
      const bgTag = bg === '#FFFFFF' ? 'light' : 'dark';
      const outFile = `${stem}__${w}px__${bgTag}.png`;
      fs.writeFileSync(path.join(outDir, outFile), pngBuffer);
      panelEntries.push({
        label: `${svgFile} @ ${w}px (${bgTag})`,
        w: rendered.width,
        h: rendered.height,
        bg,
        dataUri: `data:image/png;base64,${pngBuffer.toString('base64')}`,
      });
    }
  }
}

// Build composite contact sheet SVG and rasterize to .preview/<sheetName>
const cols = 3; // 1200, 830, 360 across
const colX = [32, 860, 1440];
const scaleDisplay = { 1200: 800, 830: 550, 360: 360 };
let cursorY = 48;
const sheetParts = [];

for (let i = 0; i < panelEntries.length; i += 3) {
  const row = panelEntries.slice(i, i + 3);
  const rowMaxH = Math.max(
    ...row.map((item) => {
      const targetW = item.w === 1200 ? 800 : item.w === 830 ? 550 : 360;
      return Math.round((item.h / item.w) * targetW);
    }),
  );

  for (let c = 0; c < row.length; c++) {
    const item = row[c];
    const dispW = item.w === 1200 ? 800 : item.w === 830 ? 550 : 360;
    const dispH = Math.round((item.h / item.w) * dispW);
    const x = colX[c];
    sheetParts.push(
      `<text x="${x}" y="${cursorY - 8}" fill="#ECE8E1" font-family="JetBrains Mono" font-size="14">${item.label}</text>`,
    );
    sheetParts.push(
      `<rect x="${x - 2}" y="${cursorY - 2}" width="${dispW + 4}" height="${dispH + 4}" fill="none" stroke="#2A3644" stroke-width="1"/>`,
    );
    sheetParts.push(
      `<image x="${x}" y="${cursorY}" width="${dispW}" height="${dispH}" href="${item.dataUri}"/>`,
    );
  }
  cursorY += rowMaxH + 48;
}

const sheetW = 1840;
const sheetH = Math.max(240, cursorY + 16);
const sheetSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheetW} ${sheetH}" width="${sheetW}" height="${sheetH}"><rect width="${sheetW}" height="${sheetH}" fill="#0B0F14"/>${sheetParts.join('')}</svg>`;

const sheetResvg = new Resvg(sheetSvg, {
  font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'JetBrains Mono' },
});
const sheetPng = sheetResvg.render().asPng();
const sheetOut = path.join(outDir, sheetName);
fs.writeFileSync(sheetOut, sheetPng);
console.log(`[OK] Rendered ${panelEntries.length} variants and contact sheet -> ${path.relative(ROOT, sheetOut)}`);
