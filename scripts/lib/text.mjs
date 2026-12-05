import path from 'node:path';
import opentype from 'opentype.js';
import { ROOT } from './tokens.mjs';

const fontCache = new Map();

export const FONT_PATHS = {
  displayBlack: path.join(ROOT, 'fonts/BigShouldersDisplay-Black.ttf'),
  displayExtraBold: path.join(ROOT, 'fonts/BigShouldersDisplay-ExtraBold.ttf'),
  monoRegular: path.join(ROOT, 'fonts/JetBrainsMono-Regular.ttf'),
  monoMedium: path.join(ROOT, 'fonts/JetBrainsMono-Medium.ttf'),
  monoBold: path.join(ROOT, 'fonts/JetBrainsMono-Bold.ttf'),
};

export const MONO_FALLBACK = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

export function getFont(fontKey) {
  if (!FONT_PATHS[fontKey]) {
    throw new Error(`Unknown fontKey: ${fontKey}`);
  }
  if (!fontCache.has(fontKey)) {
    fontCache.set(fontKey, opentype.loadSync(FONT_PATHS[fontKey]));
  }
  return fontCache.get(fontKey);
}

export function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function measureText(fontKey, text, fontSize, letterSpacingEm = 0) {
  const font = getFont(fontKey);
  const str = String(text);
  const scale = fontSize / font.unitsPerEm;
  const trackingPx = letterSpacingEm * fontSize;
  let cursorX = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  let minX = Infinity;
  let maxX = -Infinity;

  const glyphs = font.stringToGlyphs(str);
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    const next = i + 1 < glyphs.length ? glyphs[i + 1] : null;
    const gPath = g.getPath(cursorX, 0, fontSize);
    const bb = gPath.getBoundingBox();
    if (Number.isFinite(bb.x1) && bb.x2 > bb.x1) {
      minX = Math.min(minX, bb.x1);
      maxX = Math.max(maxX, bb.x2);
    }
    if (Number.isFinite(bb.y1) && bb.y2 > bb.y1) {
      minY = Math.min(minY, bb.y1);
      maxY = Math.max(maxY, bb.y2);
    }
    const kern = next ? font.getKerningValue(g, next) * scale : 0;
    cursorX += g.advanceWidth * scale + kern + (i + 1 < glyphs.length ? trackingPx : 0);
  }

  const width = Math.max(0, Number.isFinite(maxX) ? Math.max(cursorX, maxX) : cursorX);
  const ascender = font.ascender * scale;
  const descender = Math.abs(font.descender * scale);
  const visualHeight = Number.isFinite(minY) && Number.isFinite(maxY) ? maxY - minY : fontSize * 0.72;
  return {
    width,
    advanceWidth: cursorX,
    visualHeight,
    minY: Number.isFinite(minY) ? minY : -fontSize * 0.72,
    maxY: Number.isFinite(maxY) ? maxY : 0,
    ascender,
    descender,
  };
}

export function renderOutlinedText(
  fontKey,
  text,
  x,
  baselineY,
  fontSize,
  {
    fill = '#ECE8E1',
    stroke = null,
    strokeWidth = 0,
    fillOpacity = 1,
    strokeOpacity = 1,
    letterSpacingEm = 0,
    align = 'left',
    paddingOverride,
    precision = 1,
    audit = null,
  } = {},
) {
  const font = getFont(fontKey);
  const str = String(text);
  const m = measureText(fontKey, str, fontSize, letterSpacingEm);
  const scale = fontSize / font.unitsPerEm;
  const trackingPx = letterSpacingEm * fontSize;

  let startX = x;
  if (align === 'center') startX = x - m.advanceWidth / 2;
  else if (align === 'right') startX = x - m.advanceWidth;

  let cursorX = startX;
  const glyphs = font.stringToGlyphs(str);
  const dParts = [];
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    const next = i + 1 < glyphs.length ? glyphs[i + 1] : null;
    const p = g.getPath(cursorX, baselineY, fontSize);
    const d = p.toPathData(precision);
    if (d) dParts.push(d);
    const kern = next ? font.getKerningValue(g, next) * scale : 0;
    cursorX += g.advanceWidth * scale + kern + (i + 1 < glyphs.length ? trackingPx : 0);
  }

  const box = {
    x: startX,
    y: baselineY + m.minY,
    w: m.advanceWidth,
    h: m.visualHeight,
  };

  if (audit) {
    audit.push({
      text: str,
      fontKey,
      fontSize,
      kind: 'outlined',
      fg: stroke && fill === 'none' ? stroke : fill,
      bg: audit.bg,
      container: audit.container,
      box,
      ...(paddingOverride !== undefined ? { paddingOverride } : {}),
    });
  }

  const attrs = [`d="${dParts.join('')}"`, `fill="${fill}"`];
  if (fill !== 'none' && fillOpacity < 1) attrs.push(`fill-opacity="${fillOpacity}"`);
  if (stroke) {
    attrs.push(`stroke="${stroke}"`, `stroke-width="${strokeWidth || 1}"`);
    if (strokeOpacity < 1) attrs.push(`stroke-opacity="${strokeOpacity}"`);
  }
  return {
    xml: `<path ${attrs.join(' ')}/>`,
    box,
    metrics: m,
  };
}

export function renderMonoText(
  text,
  x,
  baselineY,
  fontSize,
  {
    fontKey = 'monoMedium',
    fill = '#8B97A6',
    fillOpacity = 1,
    letterSpacingEm = 0.14,
    align = 'left',
    fontWeight = null,
    className = '',
    exactTextLength = true,
    paddingOverride,
    audit = null,
  } = {},
) {
  const str = String(text);
  const m = measureText(fontKey, str, fontSize, letterSpacingEm);
  let anchor = 'start';
  let boxX = x;
  if (align === 'center') {
    anchor = 'middle';
    boxX = x - m.advanceWidth / 2;
  } else if (align === 'right') {
    anchor = 'end';
    boxX = x - m.advanceWidth;
  }

  const box = {
    x: boxX,
    y: baselineY + m.minY,
    w: m.advanceWidth,
    h: m.visualHeight,
  };

  if (audit) {
    audit.push({
      text: str,
      fontKey,
      fontSize,
      kind: 'live-text',
      fg: fill,
      bg: audit.bg,
      container: audit.container,
      box,
      ...(paddingOverride !== undefined ? { paddingOverride } : {}),
    });
  }

  const weight = fontWeight || (fontKey === 'monoBold' ? 700 : fontKey === 'monoMedium' ? 500 : 400);
  const attrs = [
    `x="${x.toFixed(1)}"`,
    `y="${baselineY.toFixed(1)}"`,
    `fill="${fill}"`,
    `font-family="${MONO_FALLBACK}"`,
    `font-size="${fontSize}"`,
    `font-weight="${weight}"`,
  ];
  if (fillOpacity < 1) attrs.push(`fill-opacity="${fillOpacity}"`);
  if (exactTextLength && m.advanceWidth > 0) {
    attrs.push(`textLength="${m.advanceWidth.toFixed(1)}"`, `lengthAdjust="spacingAndGlyphs"`);
  } else if (letterSpacingEm) {
    attrs.push(`letter-spacing="${letterSpacingEm}em"`);
  }
  if (anchor !== 'start') attrs.push(`text-anchor="${anchor}"`);
  if (className) attrs.push(`class="${className}"`);

  return {
    xml: `<text ${attrs.join(' ')}>${escapeXml(str)}</text>`,
    box,
    metrics: m,
  };
}

export function wrapText(fontKey, text, fontSize, maxWidth, letterSpacingEm = 0) {
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    const { advanceWidth } = measureText(fontKey, candidate, fontSize, letterSpacingEm);
    if (advanceWidth <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function truncateToWidth(fontKey, text, fontSize, maxWidth, letterSpacingEm = 0) {
  const str = String(text).trim();
  if (measureText(fontKey, str, fontSize, letterSpacingEm).advanceWidth <= maxWidth) {
    return str;
  }
  const chars = Array.from(str);
  while (chars.length > 1) {
    chars.pop();
    const candidate = `${chars.join('').trimEnd()}...`;
    if (measureText(fontKey, candidate, fontSize, letterSpacingEm).advanceWidth <= maxWidth) {
      return candidate;
    }
  }
  return '...';
}
