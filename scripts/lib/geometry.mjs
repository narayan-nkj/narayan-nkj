export function chamferPath(x, y, w, h, cTL = 24, cBR = cTL) {
  const tl = Math.min(cTL, w / 2, h / 2);
  const br = Math.min(cBR, w / 2, h / 2);
  return [
    `M ${(x + tl).toFixed(2)} ${y.toFixed(2)}`,
    `L ${(x + w).toFixed(2)} ${y.toFixed(2)}`,
    `L ${(x + w).toFixed(2)} ${(y + h - br).toFixed(2)}`,
    `L ${(x + w - br).toFixed(2)} ${(y + h).toFixed(2)}`,
    `L ${x.toFixed(2)} ${(y + h).toFixed(2)}`,
    `L ${x.toFixed(2)} ${(y + tl).toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function cornerBrackets(w, h, color, { size = 28, inset = 16, strokeWidth = 1.5, opacity = 0.75, omitBottomRight = false } = {}) {
  const x0 = inset;
  const y0 = inset;
  const x1 = w - inset;
  const y1 = h - inset;
  const parts = [
    `<path d="M ${x0} ${y0 + size} L ${x0} ${y0} L ${x0 + size} ${y0}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-opacity="${opacity}"/>`,
    `<path d="M ${x1 - size} ${y0} L ${x1} ${y0} L ${x1} ${y0 + size}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-opacity="${opacity}"/>`,
    `<path d="M ${x0} ${y1 - size} L ${x0} ${y1} L ${x0 + size} ${y1}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-opacity="${opacity}"/>`,
  ];
  if (!omitBottomRight) {
    parts.push(
      `<path d="M ${x1 - size} ${y1} L ${x1} ${y1} L ${x1} ${y1 - size}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-opacity="${opacity}"/>`,
    );
  }
  return parts.join('');
}

export function dotGridPatternDef(id, spacing, color, opacity = 0.05, radius = 1.2) {
  return `<pattern id="${id}" width="${spacing}" height="${spacing}" patternUnits="userSpaceOnUse"><circle cx="${spacing / 2}" cy="${spacing / 2}" r="${radius}" fill="${color}" fill-opacity="${opacity}"/></pattern>`;
}

export function signalBar(x, y, width = 96, height = 8, color, chamfer = 8) {
  const d = `M ${x} ${y} L ${x + width} ${y} L ${x + width - chamfer} ${y + height} L ${x} ${y + height} Z`;
  return `<path d="${d}" fill="${color}"/>`;
}
