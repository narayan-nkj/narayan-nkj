import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, loadTokens, contrastRatio } from './lib/tokens.mjs';

const args = new Set(process.argv.slice(2));
const skipReadme = args.has('--svg-only');
const checkLinks = args.has('--check-links');

const tokens = loadTokens();
const whitelist = new Set(tokens.paletteWhitelist.map((h) => h.toUpperCase()));

const failures = [];
const warnings = [];

function fail(msg) {
  failures.push(msg);
}

function warn(msg) {
  warnings.push(msg);
}

const manifestPath = path.join(ROOT, 'data', 'layout-manifest.json');
if (!fs.existsSync(manifestPath)) {
  fail('Missing data/layout-manifest.json. Run npm run build first.');
  printReportAndExit();
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const builtFiles = manifest.svgs || [];
if (builtFiles.length === 0) {
  fail('layout-manifest.json lists zero built SVGs.');
}

// 1, 2, 3: Layout padding (>=16px), minimum font sizes, contrast ratios from manifest
for (const entry of manifest.texts || []) {
  const { file, text, fontSize, kind, fg, bg, container, box, decorative, minSizeOverride } = entry;
  if (decorative) continue;

  const minReq = minSizeOverride ?? tokens.typography.minMicroPx;
  if (fontSize < minReq) {
    fail(`${file}: Text "${text}" has fontSize ${fontSize}px < minimum ${minReq}px`);
  }

  // SIGNAL_BONE (#D63A47) text rule: >=28px only
  if (fg.toUpperCase() === tokens.colors.SIGNAL_BONE.toUpperCase() && fontSize < 28) {
    fail(`${file}: SIGNAL-BONE (#D63A47) text "${text}" is ${fontSize}px (< 28px minimum)`);
  }

  // Bounding box inside container with >=16px padding (buttons allow 8px horizontal margin if tightly centered, else 16px)
  const pad = entry.paddingOverride ?? 16;
  if (container && box) {
    if (box.x < container.x + pad - 0.5) {
      fail(`${file}: Text "${text}" overflows left container edge (x=${box.x.toFixed(1)} < ${container.x + pad})`);
    }
    if (box.x + box.w > container.x + container.w - pad + 0.5) {
      fail(`${file}: Text "${text}" overflows right container edge (right=${(box.x + box.w).toFixed(1)} > ${container.x + container.w - pad})`);
    }
    if (box.y < container.y + pad - 0.5) {
      fail(`${file}: Text "${text}" overflows top container edge (y=${box.y.toFixed(1)} < ${container.y + pad})`);
    }
    if (box.y + box.h > container.y + container.h - pad + 0.5) {
      fail(`${file}: Text "${text}" overflows bottom container edge (bottom=${(box.y + box.h).toFixed(1)} > ${container.y + container.h - pad})`);
    }
  }

  // Contrast check
  if (fg && bg && fg !== 'none') {
    const ratio = contrastRatio(fg, bg);
    const minRatio = fontSize >= tokens.contrast.largeTextThresholdPx
      ? tokens.contrast.minLargeText
      : tokens.contrast.minNormalText;
    if (ratio < minRatio) {
      fail(`${file}: Text "${text}" (${fontSize}px) contrast ${ratio.toFixed(2)}:1 (${fg} on ${bg}) < ${minRatio}:1`);
    }
  }
}

// 4, 5, 6, 8: Inspect every built SVG file directly
let totalBytes = 0;
for (const svgName of builtFiles) {
  const fullPath = path.join(ROOT, 'assets', svgName);
  if (!fs.existsSync(fullPath)) {
    fail(`Missing built SVG: assets/${svgName}`);
    continue;
  }
  const content = fs.readFileSync(fullPath, 'utf8');
  const bytes = Buffer.byteLength(content, 'utf8');
  totalBytes += bytes;

  if (bytes > tokens.budgets.maxSvgBytes) {
    fail(`assets/${svgName} is ${bytes} bytes (> ${tokens.budgets.maxSvgBytes} byte budget)`);
  }

  // 4) Palette lint (strip text element contents so labels like "#26057" aren't flagged as hexes)
  const attrAndStyleContent = content.replace(/<text\b[^>]*>[^<]*<\/text>/g, '');
  const hexMatches = attrAndStyleContent.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  for (const hex of hexMatches) {
    const upper = hex.toUpperCase();
    const norm6 = upper.length === 4
      ? `#${upper[1]}${upper[1]}${upper[2]}${upper[2]}${upper[3]}${upper[3]}`
      : upper.slice(0, 7);
    if (!whitelist.has(norm6)) {
      fail(`assets/${svgName} uses non-whitelisted hex color: ${hex}`);
    }
  }

  // 5) No external http(s) except xmlns, no script/foreignObject/image/@import/@font-face/SMIL
  const strippedXmlns = content
    .replaceAll('http://www.w3.org/2000/svg', '')
    .replaceAll('http://www.w3.org/1999/xlink', '');
  if (/https?:\/\//i.test(strippedXmlns)) {
    fail(`assets/${svgName} contains disallowed http(s):// reference`);
  }
  for (const forbidden of [
    /<script\b/i,
    /<foreignObject\b/i,
    /<image\b/i,
    /@import\b/i,
    /@font-face\b/i,
    /<animate\b/i,
    /<animateTransform\b/i,
    /<animateMotion\b/i,
    /<set\b/i,
  ]) {
    if (forbidden.test(content)) {
      fail(`assets/${svgName} contains forbidden construct matching ${forbidden}`);
    }
  }

  // Check viewBox preserved
  if (!/viewBox="0 0 \d+ \d+"/.test(content)) {
    fail(`assets/${svgName} is missing explicit viewBox`);
  }

  // Check <text> min font-size >= 16 directly
  const fontSizeMatches = [...content.matchAll(/font-size="([0-9.]+)"/g)];
  for (const m of fontSizeMatches) {
    const fsVal = Number.parseFloat(m[1]);
    if (fsVal < tokens.typography.minMicroPx) {
      fail(`assets/${svgName} has live <text> font-size=${fsVal}px (< ${tokens.typography.minMicroPx}px)`);
    }
  }

  // 6) Reduced-motion + max 12 animated elements + >=8s loops
  const hasKeyframes = /@keyframes\s+/.test(content) || /\banimation\s*:/.test(content);
  if (hasKeyframes) {
    if (!/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/.test(content)) {
      fail(`assets/${svgName} is animated without @media (prefers-reduced-motion: reduce) rule`);
    }
    if (/transform\s*:/.test(content) && (!/transform-box\s*:\s*fill-box/.test(content) || !/transform-origin\s*:\s*center/.test(content))) {
      fail(`assets/${svgName} animates transform without transform-box: fill-box; transform-origin: center (required for Safari)`);
    }
    const animClasses = [...content.matchAll(/animation\s*:[^;}]+/g)];
    // Check loop durations >= 8s
    for (const rule of animClasses) {
      const durMatch = rule[0].match(/(\d+(?:\.\d+)?)s\b/);
      if (durMatch && Number.parseFloat(durMatch[1]) < tokens.budgets.minAnimationLoopSec) {
        fail(`assets/${svgName} has animation duration ${durMatch[1]}s (< ${tokens.budgets.minAnimationLoopSec}s minimum)`);
      }
    }
    // Count animated DOM elements by matching class="...anim..." or explicit animation selectors
    const animatedEls = (content.match(/class="[^"]*\banim-[^"]*"/g) || []).length;
    if (animatedEls > tokens.budgets.maxAnimatedElementsPerSvg) {
      fail(`assets/${svgName} has ${animatedEls} animated elements (> ${tokens.budgets.maxAnimatedElementsPerSvg})`);
    }
  }
}

// 7, 8, 9, 10: README + link checks + stale asset check (full mode)
if (!skipReadme) {
  const readmePath = path.join(ROOT, 'README.md');
  const readme = fs.readFileSync(readmePath, 'utf8');
  const readmeBytes = Buffer.byteLength(readme, 'utf8');
  if (totalBytes + readmeBytes > tokens.budgets.maxTotalBytes) {
    fail(`Total assets + README size (${totalBytes + readmeBytes} bytes) exceeds ${tokens.budgets.maxTotalBytes} byte budget`);
  }

  // No tables, no h1-h6 (# headings or <h1>..<h6>), no third-party widgets
  if (/<table\b/i.test(readme) || /^\|.*\|$/m.test(readme)) {
    fail('README.md must not contain HTML or Markdown tables.');
  }
  if (/^#{1,6}\s/m.test(readme) || /<h[1-6]\b/i.test(readme)) {
    fail('README.md must not contain decorative headings (h1-h6).');
  }
  for (const banned of ['shields.io', 'github-readme-stats', 'streak-stats', 'komarev', 'skillicons']) {
    if (readme.includes(banned)) {
      fail(`README.md still references forbidden third-party service: ${banned}`);
    }
  }

  // Every <img> has non-empty alt, relative asset src, and an enclosing <a href="..."> so GitHub does not auto-link to raw SVGs
  const imgs = [...readme.matchAll(/<img\b[^>]*>/gi)];
  if (imgs.length === 0) fail('README.md contains no <img> elements.');
  const wrappedImgs = [...readme.matchAll(/<a\b[^>]*href="[^"]+"[^>]*>\s*<img\b[^>]*>\s*<\/a>/gi)];
  if (wrappedImgs.length !== imgs.length) {
    fail(`README.md has ${imgs.length - wrappedImgs.length} unwrapped <img> element(s); wrap all non-link images in <a href="#_"> to prevent GitHub asset auto-linking.`);
  }
  for (const [tag] of imgs) {
    const altMatch = tag.match(/\balt="([^"]*)"/i);
    if (!altMatch || !altMatch[1].trim()) {
      fail(`README.md <img> missing non-empty alt: ${tag}`);
    }
    const srcMatch = tag.match(/\bsrc="([^"]*)"/i);
    if (!srcMatch || !srcMatch[1].startsWith('./assets/') && !srcMatch[1].startsWith('assets/')) {
      fail(`README.md <img> src must be relative path under assets/: ${tag}`);
    }
  }

  // No stale assets
  const assetDisk = fs.readdirSync(path.join(ROOT, 'assets')).filter((f) => f.endsWith('.svg'));
  const expectedSet = new Set(builtFiles);
  for (const f of assetDisk) {
    if (!expectedSet.has(f)) {
      fail(`Stale SVG asset left on disk: assets/${f}`);
    }
  }

  if (checkLinks) {
    const hrefs = [...readme.matchAll(/\bhref="(https?:\/\/[^"]+)"/gi)].map((m) => m[1]);
    const uniqueHrefs = [...new Set(hrefs)];
    for (const url of uniqueHrefs) {
      try {
        const res = await fetch(url, { method: 'HEAD', redirect: 'follow' });
        if (res.status >= 400 && res.status !== 405 && res.status !== 999) {
          const resGet = await fetch(url, { method: 'GET', redirect: 'follow' });
          if (resGet.status >= 400 && resGet.status !== 999) {
            fail(`README link returned HTTP ${resGet.status}: ${url}`);
          }
        }
      } catch (err) {
        try {
          const code = execFileSync(
            'curl',
            ['-sSL', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '15', url],
            { encoding: 'utf8' },
          ).trim();
          const num = Number.parseInt(code, 10);
          if (!num || (num >= 400 && num !== 405 && num !== 999)) {
            fail(`README link returned HTTP ${code}: ${url}`);
          }
        } catch (curlErr) {
          fail(`README link check failed for ${url}: ${err.message}`);
        }
      }
    }
  }
}

printReportAndExit();

function printReportAndExit() {
  for (const w of warnings) console.warn(`[WARN] ${w}`);
  if (failures.length > 0) {
    for (const f of failures) console.error(`[FAIL] ${f}`);
    console.error(`\nQA failed with ${failures.length} error(s).`);
    process.exit(1);
  }
  console.log(`[OK] QA check passed: ${builtFiles.length} SVG(s) validated, ${(totalBytes / 1024).toFixed(1)} KB total.`);
}
