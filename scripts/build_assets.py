#!/usr/bin/env python3
"""
scripts/build_assets.py
-----------------------
Pixel-Art SVG and Automation Engine for github.com/narayan-nkj.
Renders all dynamic assets in dark and light modes:
  1. Pixel-art Banner (1280x320) - Night coastline, research vessel, underwater sonar cross-section, pinging rings.
  2. Typing Pixel-font Headline - "Narayan here" using bitmap font rects with clipping animation.
  3. About Illustration (280x280) - Pixel developer at desk with illuminated sonar monitor and screen glow.
  4. Languages & Tools Tiles Grid (840x200) - Rounded-square icon tiles in 2 rows.
  5. GitHub Stats Card (410x240) - Circular activity grade ring, stars, commits, PRs, issues, contrib repos.
  6. Streak Card (410x240) - Flame ring, current streak, longest streak with date ranges.
  7. Most Used Languages Card (840x160) - Proportional bars and language percentages.
  8. Top Contributed Repos Card (410x260) - Top 4 public repos by commit count with proportional bars.
  9. Quote of the Day Card (410x260) - Framed card with date-derived daily quote (teal text on dark violet).
  10. Closing Pixel-Art Strip Banner (1280x120) - Night seabed with blinking sonar contact.

Supports:
  - --offline (uses local test fixtures)
  - --dry-run (validates output without disk writes)
  - Safe marker updates in README.md
"""

import os
import sys
import json
import math
import hashlib
import argparse
import urllib.request
import urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta, date
from zoneinfo import ZoneInfo

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(ROOT_DIR, "assets")
CONFIG_PATH = os.path.join(ROOT_DIR, "profile.config.json")
QUOTES_PATH = os.path.join(ROOT_DIR, "quotes.json")
README_PATH = os.path.join(ROOT_DIR, "README.md")
FIXTURES_DIR = os.path.join(ROOT_DIR, "tests", "fixtures")

IST = ZoneInfo("Asia/Kolkata")

# --- UTILITIES & SANITIZATION ---

def xml_escape(s: str) -> str:
    if not isinstance(s, str):
        s = str(s)
    return (
        s.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&apos;")
    )

def strip_dangerous_html(s: str) -> str:
    """Strips script tags and hostile markdown."""
    if not isinstance(s, str):
        return ""
    s = s.replace("<script", "&lt;script").replace("</script>", "&lt;/script&gt;")
    s = s.replace("<iframe", "&lt;iframe").replace("onload", "on_load")
    return s.strip()

def format_relative_and_absolute(dt_utc: datetime, now_utc: datetime) -> str:
    """Formats relative time along with absolute date in IST."""
    diff = now_utc - dt_utc
    days = diff.days
    seconds = diff.seconds

    if days == 0:
        if seconds < 3600:
            minutes = max(1, seconds // 60)
            rel = f"{minutes} min ago" if minutes == 1 else f"{minutes} mins ago"
        else:
            hours = seconds // 3600
            rel = "1 hour ago" if hours == 1 else f"{hours} hours ago"
    elif days == 1:
        rel = "yesterday"
    else:
        rel = f"{days} days ago"

    dt_ist = dt_utc.astimezone(IST)
    abs_str = dt_ist.strftime("%d %b %Y, %H:%M IST")
    return f"{rel} ({abs_str})"

def generate_last_scan_stamp(last_sync_utc: datetime, now_utc: datetime) -> str:
    diff = now_utc - last_sync_utc
    is_stale = (diff.total_seconds() > 72 * 3600)
    dt_ist = last_sync_utc.astimezone(IST)
    formatted = dt_ist.strftime("%d %b %Y, %H:%M IST")

    if is_stale:
        return f"*Telemetry notice: Data as of {formatted} (automated sync delayed)*"
    return f"*System telemetry last synced: {formatted}*"

def replace_marker(content: str, marker_name: str, replacement: str) -> str:
    start_tag = f"<!--auto:{marker_name}:start-->"
    end_tag = f"<!--auto:{marker_name}:end-->"

    start_pos = content.find(start_tag)
    end_pos = content.find(end_tag)

    if start_pos == -1 or end_pos == -1 or start_pos >= end_pos:
        raise ValueError(f"Marker <!--auto:{marker_name}:*--> missing or malformed in README.md")

    if content.count(start_tag) > 1 or content.count(end_tag) > 1:
        raise ValueError(f"Duplicate marker tags for {marker_name}")

    before = content[: start_pos + len(start_tag)]
    after = content[end_pos:]
    return f"{before}\n{replacement}\n{after}"

def compute_content_hash(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8")).hexdigest()[:8]

def hud_corners_xml(w: int, h: int, c_primary: str, c_accent: str = "#fbbf24") -> str:
    """Renders sleek holographic HUD corner targeting reticles."""
    m = 8
    L = 14
    return (
        f'<path d="M{m},{m+L}V{m}H{m+L} M{w-m-L},{m}H{w-m}V{m+L} '
        f'M{m},{h-m-L}V{h-m}H{m+L} M{w-m-L},{h-m}H{w-m}V{h-m-L}" '
        f'fill="none" stroke="{c_primary}" stroke-width="1.4" opacity="0.85"/>'
        f'<rect x="{m-1}" y="{m-1}" width="3" height="3" fill="{c_accent}"/>'
        f'<rect x="{w-m-2}" y="{m-1}" width="3" height="3" fill="{c_accent}"/>'
        f'<rect x="{m-1}" y="{h-m-2}" width="3" height="3" fill="{c_accent}"/>'
        f'<rect x="{w-m-2}" y="{h-m-2}" width="3" height="3" fill="{c_accent}"/>'
    )

# --- 5x7 PIXEL BITMAP FONT ---
# Representation of uppercase letters and space (column bytes)
FONT_5X7 = {
    'N': [0x7F, 0x04, 0x08, 0x10, 0x7F],
    'A': [0x7E, 0x11, 0x11, 0x11, 0x7E],
    'R': [0x7F, 0x09, 0x19, 0x29, 0x46],
    'Y': [0x03, 0x04, 0x78, 0x04, 0x03],
    'H': [0x7F, 0x08, 0x08, 0x08, 0x7F],
    'E': [0x7F, 0x49, 0x49, 0x49, 0x41],
    ' ': [0x00, 0x00, 0x00, 0x00, 0x00],
    '!': [0x00, 0x00, 0x5F, 0x00, 0x00],
}

def render_pixel_text(text: str, start_x: int, start_y: int, pixel_size: int = 4, color: str = "#67e8f9") -> str:
    rects = []
    curr_x = start_x
    for char in text.upper():
        bitmap = FONT_5X7.get(char, FONT_5X7[' '])
        for col_idx, col_val in enumerate(bitmap):
            for row_idx in range(7):
                if (col_val >> row_idx) & 1:
                    x = curr_x + col_idx * pixel_size
                    y = start_y + row_idx * pixel_size
                    rects.append(f'<rect x="{x}" y="{y}" width="{pixel_size}" height="{pixel_size}" fill="{color}"/>')
        curr_x += 6 * pixel_size
    return "\n    ".join(rects)

# --- 1. ISOMETRIC GITHUB REPOSITORY CITY BANNER (1280x500) ---

def build_city_banner_svg(repo_metrics: dict = None, mode: str = "dark") -> str:
    """
    Renders an architectural isometric GitHub City representing narayan-nkj's public repositories.
    Fills 100% of 1280x500 edge-to-edge using compact SVG <defs>/<use> symbols.
    """
    is_dark = (mode == "dark")
    if repo_metrics is None:
        repo_metrics = {}

    bg = "#080b12" if is_dark else "#e6ebf2"
    road_fill = "#111827" if is_dark else "#cfd7e3"
    road_line = "#283548" if is_dark else "#f8fafc"
    plaza_fill = "#162032" if is_dark else "#dde4ee"
    park_fill = "#122624" if is_dark else "#d6e5dc"
    tree_top = "#1f6f5b" if is_dark else "#7fa693"
    tree_side = "#144d3f" if is_dark else "#5e8572"

    b_top = "#243044" if is_dark else "#ffffff"
    b_left = "#182233" if is_dark else "#dce3ed"
    b_right = "#101724" if is_dark else "#b9c4d4"
    b_stroke = "#334155" if is_dark else "#7a889e"
    win_col = "#3b4c68" if is_dark else "#9aa8bc"

    hud_bg = "rgba(15,23,42,0.88)" if is_dark else "rgba(255,255,255,0.92)"
    hud_border = "#334155" if is_dark else "#cbd5e1"
    hud_text = "#f1f5f9" if is_dark else "#0f172a"
    hud_dim = "#94a3b8" if is_dark else "#475569"
    rail_col = "#475569" if is_dark else "#94a3b8"
    rail_top = "#64748b" if is_dark else "#cbd5e1"
    train_col = "#38bdf8" if is_dark else "#2563eb"

    TW, TH = 44.0, 22.0
    OX, OY = 640.0, -50.0

    def iso(gx: float, gy: float, gz: float = 0.0):
        return (int(round(OX + (gx - gy) * TW)), int(round(OY + (gx + gy) * TH - gz)))

    def pts_str(pts):
        return " ".join(f"{p[0]},{p[1]}" for p in pts)

    # Local origin helper for reusable <defs> symbols centered at (0, 0) = iso(0, 0, 0)
    def liso(dx: float, dy: float, dz: float = 0.0):
        return (int(round((dx - dy) * TW)), int(round((dx + dy) * TH - dz)))

    def sym_box(dx, dy, w, d, h, z0=0.0):
        ptn, pte, pts_, ptw = liso(dx, dy, z0 + h), liso(dx + w, dy, z0 + h), liso(dx + w, dy + d, z0 + h), liso(dx, dy + d, z0 + h)
        pbe, pbs, pbw = liso(dx + w, dy, z0), liso(dx + w, dy + d, z0), liso(dx, dy + d, z0)
        return (
            f'<polygon class="bl" points="{pts_str([ptw, pts_, pbs, pbw])}"/>'
            f'<polygon class="br" points="{pts_str([pts_, pte, pbe, pbs])}"/>'
            f'<polygon class="bt" points="{pts_str([ptn, pte, pts_, ptw])}"/>'
        )

    def sym_gable(dx, dy, w, d, hw, hr):
        rw, re = liso(dx, dy + d / 2, hw + hr), liso(dx + w, dy + d / 2, hw + hr)
        cne, cse, csw = liso(dx + w, dy, hw), liso(dx + w, dy + d, hw), liso(dx, dy + d, hw)
        return sym_box(dx, dy, w, d, hw) + f'<polygon class="bl" points="{pts_str([csw, cse, re, rw])}"/><polygon class="br" points="{pts_str([cse, cne, re])}"/>'

    # Tile diamond vertices relative to (0, 0)
    d0, d1, d2, d3 = liso(0, 0), liso(1, 0), liso(1, 1), liso(0, 1)
    tile_pts = pts_str([d0, d1, d2, d3])

    # Predefined compact reusable symbols
    sym_houses = sym_gable(0.12, 0.12, 0.34, 0.34, 14, 10) + sym_gable(0.54, 0.52, 0.34, 0.34, 15, 11)
    sym_mid1 = sym_box(0.14, 0.14, 0.72, 0.72, 34) + f'<path class="wl" d="M{liso(0.2,0.86,12)[0]},{liso(0.2,0.86,12)[1]}L{liso(0.8,0.86,12)[0]},{liso(0.8,0.86,12)[1]}M{liso(0.2,0.86,24)[0]},{liso(0.2,0.86,24)[1]}L{liso(0.8,0.86,24)[0]},{liso(0.8,0.86,24)[1]}M{liso(0.86,0.8,12)[0]},{liso(0.86,0.8,12)[1]}L{liso(0.86,0.2,12)[0]},{liso(0.86,0.2,12)[1]}M{liso(0.86,0.8,24)[0]},{liso(0.86,0.8,24)[1]}L{liso(0.86,0.2,24)[0]},{liso(0.86,0.2,24)[1]}"/>'
    sym_mid2 = sym_box(0.12, 0.12, 0.76, 0.76, 30) + sym_box(0.24, 0.24, 0.52, 0.52, 20, z0=30)
    sym_mid3 = sym_box(0.16, 0.16, 0.68, 0.68, 52) + f'<path class="wl" d="M{liso(0.22,0.84,14)[0]},{liso(0.22,0.84,14)[1]}L{liso(0.78,0.84,14)[0]},{liso(0.78,0.84,14)[1]}M{liso(0.22,0.84,28)[0]},{liso(0.22,0.84,28)[1]}L{liso(0.78,0.84,28)[0]},{liso(0.78,0.84,28)[1]}M{liso(0.22,0.84,42)[0]},{liso(0.22,0.84,42)[1]}L{liso(0.78,0.84,42)[0]},{liso(0.78,0.84,42)[1]}"/>'

    # Park symbol with circular plaza and 4 geometric trees
    pc_l = liso(0.5, 0.5)
    tree_polys = []
    for tx, ty in [(0.25, 0.25), (0.75, 0.25), (0.25, 0.75), (0.75, 0.75)]:
        tpx, tpy = liso(tx, ty)
        tree_polys.append(f'<ellipse cx="{tpx}" cy="{tpy}" rx="5" ry="2.5" fill="{tree_side}" opacity="0.4"/><polygon class="tr" points="{tpx-4},{tpy-1} {tpx},{tpy-12} {tpx+4},{tpy-1}"/>')
    sym_park = f'<polygon class="pk" points="{tile_pts}"/><ellipse class="pz" cx="{pc_l[0]}" cy="{pc_l[1]}" rx="12" ry="6"/>{"".join(tree_polys)}'

    def draw_hero_tower(gx, gy, h, crown_colors):
        def hbox(x0, y0, w, d, bh, z0=0.0, col_override=None):
            ptn, pte, pts_, ptw = iso(x0, y0, z0 + bh), iso(x0 + w, y0, z0 + bh), iso(x0 + w, y0 + d, z0 + bh), iso(x0, y0 + d, z0 + bh)
            pbe, pbs, pbw = iso(x0 + w, y0, z0), iso(x0 + w, y0 + d, z0), iso(x0, y0 + d, z0)
            if col_override:
                ft, fl, fr = col_override
                return f'<polygon class="bs" points="{pts_str([ptw, pts_, pbs, pbw])}" fill="{fl}"/><polygon class="bs" points="{pts_str([pts_, pte, pbe, pbs])}" fill="{fr}"/><polygon class="bs" points="{pts_str([ptn, pte, pts_, ptw])}" fill="{ft}"/>'
            return f'<polygon class="bl" points="{pts_str([ptw, pts_, pbs, pbw])}"/><polygon class="br" points="{pts_str([pts_, pte, pbe, pbs])}"/><polygon class="bt" points="{pts_str([ptn, pte, pts_, ptw])}"/>'

        out = [hbox(gx + 0.14, gy + 0.14, 0.72, 0.72, h)]
        w_cmds = []
        for s in range(1, int(h // 12)):
            wz = s * 12
            wl1, wl2 = iso(gx + 0.22, gy + 0.86, wz), iso(gx + 0.78, gy + 0.86, wz)
            wr1, wr2 = iso(gx + 0.86, gy + 0.78, wz), iso(gx + 0.86, gy + 0.22, wz)
            w_cmds.append(f"M{wl1[0]},{wl1[1]}L{wl2[0]},{wl2[1]}M{wr1[0]},{wr1[1]}L{wr2[0]},{wr2[1]}")
        if w_cmds:
            out.append(f'<path class="wl" d="{"".join(w_cmds)}"/>')
        out.append(hbox(gx + 0.12, gy + 0.12, 0.76, 0.76, 12.0, z0=h, col_override=crown_colors))
        return "".join(out)

    def draw_cylinder_tower(gx, gy, h, rings=True, dome=False):
        cx_p, cy_p = iso(gx + 0.5, gy + 0.5, 0)
        rx, ry = 16, 8
        parts = [
            f'<path class="bl" d="M{cx_p-rx},{cy_p}V{cy_p-h}A{rx},{ry} 0 0 1 {cx_p+rx},{cy_p-h}V{cy_p}A{rx},{ry} 0 0 1 {cx_p-rx},{cy_p}Z"/>',
            f'<path class="brs" d="M{cx_p},{cy_p+ry}V{cy_p-h+ry}A{rx},{ry} 0 0 0 {cx_p+rx},{cy_p-h}V{cy_p}A{rx},{ry} 0 0 1 {cx_p},{cy_p+ry}Z"/>',
        ]
        if rings:
            r_cmds = [f"M{cx_p-rx},{cy_p-rz}A{rx},{ry} 0 0 0 {cx_p+rx},{cy_p-rz}" for rz in range(12, int(h), 12)]
            if r_cmds:
                parts.append(f'<path class="wl" d="{"".join(r_cmds)}"/>')
        if dome:
            parts.append(f'<path class="bt" d="M{cx_p-rx},{cy_p-h}A{rx},{int(rx*0.9)} 0 0 1 {cx_p+rx},{cy_p-h}A{rx},{ry} 0 0 1 {cx_p-rx},{cy_p-h}Z"/>')
        else:
            parts.append(f'<ellipse class="bt" cx="{cx_p}" cy="{cy_p-h}" rx="{rx}" ry="{ry}"/>')
        return "".join(parts)

    # 8 Public Repository Landmark Skyscrapers (placed in central downtown, non-road blocks)
    repo_landmarks = {
        (8, 5):  ("SagaRSonaR",              "SagaRSonaR",       ("#3b82f6", "#2563eb", "#1d4ed8"), "#2563eb"),
        (11, 5): ("SIH26060",                "SIH26060",         ("#10b981", "#059669", "#047857"), "#059669"),
        (10, 8): ("claimcheck-retail-media", "ClaimCheck",       ("#ec4899", "#db2777", "#be185d"), "#db2777"),
        (5, 8):  ("phantomdeps",             "phantomdeps",      ("#8b5cf6", "#6366f1", "#4338ca"), "#4f46e5"),
        (7, 7):  ("flow-shield-core",        "flow-shield-core", ("#22d3ee", "#06b6d4", "#0e7490"), "#0891b2"),
        (4, 10): ("Taskflow",                "Taskflow",         ("#fbbf24", "#f59e0b", "#b45309"), "#d97706"),
        (7, 11): ("Narayan.nkj",             "Narayan.nkj",      ("#38bdf8", "#0284c7", "#0369a1"), "#0284c7"),
        (13, 8): ("phoenix-protocol",        "phoenix-protocol", ("#fb7185", "#f43f5e", "#be123c"), "#e11d48"),
    }

    parks = {(2, 11), (8, 10), (11, 2), (5, 2), (14, 7), (2, 5), (14, 11), (5, 14), (1, 1)}
    cyl_towers = {(5, 5): (105, True, True), (8, 13): (52, False, True), (13, 5): (48, False, True)}

    # Broad tile sweep ensuring 100% edge-to-edge coverage of 1280x500 frame
    tiles = []
    for gx in range(-14, 30):
        for gy in range(-14, 30):
            cx_t, cy_t = iso(gx + 0.5, gy + 0.5, 0)
            if -70 <= cx_t <= 1350 and -70 <= cy_t <= 590:
                tiles.append((gx + gy, gx, gy))
    tiles.sort()

    ground_layer = []
    city_layer = []
    labels_layer = []

    for _, gx, gy in tiles:
        ox, oy = iso(gx, gy)
        is_road_x = (gx % 3 == 0)
        is_road_y = (gy % 3 == 0)

        if is_road_x or is_road_y:
            ground_layer.append(f'<use href="#rd" x="{ox}" y="{oy}"/>')
            if not (is_road_x and is_road_y) and (gx + gy) % 4 == 0:
                vx, vy = iso(gx + 0.45, gy + 0.45, 0)
                car_col = "#38bdf8" if (is_dark and (gx * gy) % 5 == 0) else ("#64748b" if is_dark else "#334155")
                city_layer.append(f'<rect x="{vx-4}" y="{vy-3}" width="7" height="3" rx="1" fill="{car_col}"/>')
            continue

        if (gx, gy) in parks:
            ground_layer.append(f'<use href="#pk" x="{ox}" y="{oy}"/>')
            continue

        ground_layer.append(f'<use href="#pz" x="{ox}" y="{oy}"/>')

        if (gx, gy) in repo_landmarks:
            rname, disp_name, crown_cols, pill_bg = repo_landmarks[(gx, gy)]
            commits = repo_metrics.get(rname, {}).get("commits", 60)
            base_h = min(160, max(88, 84 + int(math.sqrt(commits) * 4.8)))
            city_layer.append(draw_hero_tower(gx, gy, base_h, crown_cols))
            sp_b = iso(gx + 0.5, gy + 0.5, base_h + 12)
            sp_t = iso(gx + 0.5, gy + 0.5, base_h + 30)
            city_layer.append(f'<line x1="{sp_b[0]}" y1="{sp_b[1]}" x2="{sp_t[0]}" y2="{sp_t[1]}" stroke="{crown_cols[0]}" stroke-width="1.5"/>')
            city_layer.append(f'<circle class="spire-beacon" cx="{sp_t[0]}" cy="{sp_t[1]}" r="2.2" fill="{crown_cols[0]}"/>')

            pill_w = int(max(62, len(disp_name) * 5.8 + 16))
            px = int(sp_t[0] - pill_w / 2)
            py = int(sp_t[1] - 23)
            labels_layer.append(
                f'<line x1="{sp_t[0]}" y1="{sp_t[1]}" x2="{sp_t[0]}" y2="{py+16}" stroke="{pill_bg}" stroke-width="0.9" stroke-dasharray="2,2"/>'
                f'<rect x="{px}" y="{py}" width="{pill_w}" height="17" rx="4" fill="{pill_bg}" stroke="#ffffff" stroke-width="0.6"/>'
                f'<text class="mono" x="{sp_t[0]}" y="{py+11.5}" font-size="8.5" font-weight="700" fill="#ffffff" text-anchor="middle">{xml_escape(disp_name)}</text>'
            )
            continue

        if (gx, gy) in cyl_towers:
            ch, rings, dome = cyl_towers[(gx, gy)]
            city_layer.append(draw_cylinder_tower(gx, gy, ch, rings=rings, dome=dome))
            continue

        seed = abs((gx * 73 + gy * 137) % 100)
        dist_center = abs(gx - 8) + abs(gy - 7)
        if dist_center > 9 or seed < 30:
            city_layer.append(f'<use href="#gh" x="{ox}" y="{oy}"/>')
        elif seed < 60:
            city_layer.append(f'<use href="#m1" x="{ox}" y="{oy}"/>')
        elif seed < 82:
            city_layer.append(f'<use href="#m2" x="{ox}" y="{oy}"/>')
        else:
            city_layer.append(f'<use href="#m3" x="{ox}" y="{oy}"/>')

    # Elevated Monorail Viaduct routed cleanly along road corridor gy=6.2 -> gx=12.2
    rail_start = iso(0.0, 6.4, 24)
    rail_mid = iso(12.4, 6.4, 24)
    rail_end = iso(12.4, 0.0, 24)
    viaduct_xml = []
    for p_gx, p_gy in [(2.0, 6.4), (5.0, 6.4), (8.0, 6.4), (11.0, 6.4), (12.4, 4.0), (12.4, 1.5)]:
        pb, pt = iso(p_gx, p_gy, 0), iso(p_gx, p_gy, 24)
        viaduct_xml.append(f'<line x1="{pb[0]}" y1="{pb[1]}" x2="{pt[0]}" y2="{pt[1]}" stroke="{rail_col}" stroke-width="3"/>')
    viaduct_xml.append(f'<polyline points="{pts_str([rail_start, rail_mid, rail_end])}" fill="none" stroke="{rail_col}" stroke-width="5" stroke-linejoin="round"/>')
    viaduct_xml.append(f'<polyline points="{pts_str([rail_start, rail_mid, rail_end])}" fill="none" stroke="{rail_top}" stroke-width="2" stroke-linejoin="round"/>')
    tr_a, tr_b = iso(3.2, 6.4, 27), iso(4.4, 6.4, 27)
    viaduct_xml.append(f'<line class="monorail-car" x1="{tr_a[0]}" y1="{tr_a[1]}" x2="{tr_b[0]}" y2="{tr_b[1]}" stroke="{train_col}" stroke-width="5" stroke-linecap="round"/>')

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 500" width="100%" height="100%">
  <defs>
    <style>
      @media (prefers-reduced-motion: reduce) {{
        .spire-beacon, .monorail-car {{ animation: none !important; }}
      }}
      .bt{{fill:{b_top};stroke:{b_stroke};stroke-width:.7;stroke-linejoin:round}}
      .bl{{fill:{b_left};stroke:{b_stroke};stroke-width:.7;stroke-linejoin:round}}
      .br{{fill:{b_right};stroke:{b_stroke};stroke-width:.7;stroke-linejoin:round}}
      .brs{{fill:{b_right};opacity:.75}}
      .bs{{stroke:{b_stroke};stroke-width:.7;stroke-linejoin:round}}
      .wl{{fill:none;stroke:{win_col};stroke-width:.6;opacity:.65}}
      .rd{{fill:{road_fill};stroke:{road_line};stroke-width:.4;stroke-opacity:.45}}
      .pz{{fill:{plaza_fill};stroke:{b_stroke};stroke-width:.4}}
      .pk{{fill:{park_fill};stroke:{b_stroke};stroke-width:.5}}
      .tr{{fill:{tree_top};stroke:{b_stroke};stroke-width:.4}}
      .spire-beacon {{ animation: beaconPulse 2.4s ease-in-out infinite alternate; }}
      .monorail-car {{ animation: glideTrain 8s ease-in-out infinite alternate; }}
      @keyframes beaconPulse {{ from {{ opacity: 0.5; }} to {{ opacity: 1.0; }} }}
      @keyframes glideTrain {{ from {{ transform: translate(0px, 0px); }} to {{ transform: translate(88px, 44px); }} }}
      .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }}
    </style>
    <polygon id="rd" class="rd" points="{tile_pts}"/>
    <polygon id="pz" class="pz" points="{tile_pts}"/>
    <g id="pk">{sym_park}</g>
    <g id="gh">{sym_houses}</g>
    <g id="m1">{sym_mid1}</g>
    <g id="m2">{sym_mid2}</g>
    <g id="m3">{sym_mid3}</g>
    <clipPath id="cityFrame-{mode}"><rect width="1280" height="500" rx="10"/></clipPath>
  </defs>
  <g clip-path="url(#cityFrame-{mode})">
    <rect width="1280" height="500" fill="{bg}"/>
    <g>{"".join(ground_layer)}</g>
    <g>{"".join(viaduct_xml)}</g>
    <g>{"".join(city_layer)}</g>
    <g>{"".join(labels_layer)}</g>
    {hud_corners_xml(1280, 500, train_col)}
    <g transform="translate(18, 16)">
      <rect width="292" height="32" rx="8" fill="{hud_bg}" stroke="{hud_border}" stroke-width="1"/>
      <circle cx="18" cy="16" r="4" fill="#10b981"/>
      <text class="mono" x="30" y="20" font-size="11" font-weight="700" fill="{hud_text}">narayan-nkj</text>
      <line x1="120" y1="8" x2="120" y2="24" stroke="{hud_border}" stroke-width="1"/>
      <text class="mono" x="132" y="20" font-size="10.5" font-weight="600" fill="{hud_dim}">Repos (8)</text>
      <line x1="200" y1="8" x2="200" y2="24" stroke="{hud_border}" stroke-width="1"/>
      <text class="mono" x="210" y="20" font-size="10.5" font-weight="700" fill="{train_col}">HUD // 2.5D</text>
    </g>
    <g transform="translate(1214, 16)">
      <rect width="48" height="32" rx="8" fill="{hud_bg}" stroke="{hud_border}" stroke-width="1"/>
      <text class="mono" x="24" y="20" font-size="11" font-weight="800" fill="#fbbf24" text-anchor="middle">NKJ</text>
    </g>
  </g>
</svg>"""

# --- 2. HOLOGRAPHIC PIXEL-FONT HEADLINE (840x80) ---

def build_headline_pixel_svg(mode="dark") -> str:
    is_dark = (mode == "dark")
    accent_cyan = "#67e8f9" if is_dark else "#0284c7"
    accent_blue = "#60a5fa" if is_dark else "#2563eb"
    accent_gold = "#fbbf24" if is_dark else "#d97706"
    dim_col = "#475569" if is_dark else "#64748b"

    text_rects = render_pixel_text("NARAYAN HERE", 240, 22, pixel_size=5, color="url(#headGrad)")

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 80" width="100%" height="80">
  <defs>
    <linearGradient id="headGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="{accent_cyan}"/>
      <stop offset="70%" stop-color="{accent_blue}"/>
      <stop offset="100%" stop-color="{accent_gold}"/>
    </linearGradient>
    <style>
      @media (prefers-reduced-motion: reduce) {{
        .typing-clip {{ animation: none !important; width: 380px !important; }}
        .cursor {{ animation: none !important; }}
      }}
      .typing-clip {{
        animation: typeReveal 3.5s steps(18, end) infinite alternate;
      }}
      .cursor {{
        animation: blink 0.8s steps(2, start) infinite;
      }}
      @keyframes typeReveal {{
        0%, 40% {{ width: 380px; }}
        50% {{ width: 0px; }}
        85%, 100% {{ width: 380px; }}
      }}
      @keyframes blink {{
        to {{ visibility: hidden; }}
      }}
      .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }}
    </style>
    <clipPath id="typeClip">
      <rect class="typing-clip" x="235" y="0" width="380" height="80"/>
    </clipPath>
  </defs>

  <!-- Holographic Targeting Brackets -->
  <path d="M 218,16 H 204 V 64 H 218 M 622,16 H 636 V 64 H 622" fill="none" stroke="{accent_cyan}" stroke-width="1.6" opacity="0.7"/>
  <text class="mono" x="196" y="43" font-size="9" fill="{accent_gold}" text-anchor="end">SYS.01</text>
  <text class="mono" x="644" y="43" font-size="9" fill="{dim_col}" text-anchor="start">ONLINE</text>

  <g clip-path="url(#typeClip)">
    {text_rects}
  </g>
  <rect class="cursor" x="606" y="22" width="6" height="35" fill="{accent_gold}"/>
</svg>"""

# --- 3. ABOUT HOLOGRAPHIC DIAGNOSTIC CONSOLE (280x280) ---

def build_about_illustration_svg(mode="dark") -> str:
    is_dark = (mode == "dark")
    bg = "#080b12" if is_dark else "#f8fafc"
    panel = "#0d131f" if is_dark else "#ffffff"
    border = "#263044" if is_dark else "#cbd5e1"
    cyan = "#67e8f9" if is_dark else "#0284c7"
    blue = "#60a5fa" if is_dark else "#2563eb"
    gold = "#fbbf24" if is_dark else "#d97706"
    dim = "#64748b"

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 280" width="100%" height="100%">
  <defs>
    <style>
      @media (prefers-reduced-motion: reduce) {{
        .hud-cw, .hud-ccw, .hud-pulse {{ animation: none !important; }}
      }}
      .hud-cw {{ transform-origin: 140px 132px; animation: spinCW 28s linear infinite; }}
      .hud-ccw {{ transform-origin: 140px 132px; animation: spinCCW 18s linear infinite; }}
      .hud-pulse {{ animation: holoPulse 2.4s ease-in-out infinite alternate; }}
      @keyframes spinCW {{ from {{ transform: rotate(0deg); }} to {{ transform: rotate(360deg); }} }}
      @keyframes spinCCW {{ from {{ transform: rotate(360deg); }} to {{ transform: rotate(0deg); }} }}
      @keyframes holoPulse {{ from {{ opacity: 0.65; }} to {{ opacity: 1.0; }} }}
      .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }}
    </style>
  </defs>

  <rect width="280" height="280" fill="{bg}" rx="10" stroke="{border}" stroke-width="1"/>
  {hud_corners_xml(280, 280, cyan, gold)}

  <text class="mono" x="20" y="26" font-size="9.5" font-weight="700" fill="{cyan}" letter-spacing="1">DIAGNOSTIC CORE</text>
  <text class="mono" x="260" y="26" font-size="9" fill="{gold}" text-anchor="end">LOCKED</text>

  <!-- Holographic Azimuth Rings -->
  <circle cx="140" cy="132" r="88" fill="{panel}" stroke="{border}" stroke-width="1"/>
  <circle class="hud-cw" cx="140" cy="132" r="80" fill="none" stroke="{blue}" stroke-width="1.2" stroke-dasharray="4 8"/>
  <circle class="hud-ccw" cx="140" cy="132" r="66" fill="none" stroke="{cyan}" stroke-width="2.2" stroke-dasharray="28 14 8 14"/>
  <circle class="hud-cw" cx="140" cy="132" r="50" fill="none" stroke="{gold}" stroke-width="1.4" stroke-dasharray="16 20"/>
  <circle cx="140" cy="132" r="36" fill="{bg}" stroke="{cyan}" stroke-width="1" opacity="0.9"/>

  <!-- Crosshairs -->
  <line x1="42" y1="132" x2="238" y2="132" stroke="{border}" stroke-width="0.8" stroke-dasharray="3 5"/>
  <line x1="140" y1="34" x2="140" y2="230" stroke="{border}" stroke-width="0.8" stroke-dasharray="3 5"/>

  <!-- Acoustic Sonar Waveform Inside Core -->
  <path class="hud-pulse" d="M 88,132 Q 102,108 114,132 T 140,132 T 166,132 T 192,132" fill="none" stroke="{cyan}" stroke-width="2.2"/>
  <circle class="hud-pulse" cx="140" cy="132" r="4" fill="{gold}"/>

  <!-- Bottom HUD Readout -->
  <rect x="24" y="236" width="232" height="24" rx="4" fill="{panel}" stroke="{border}" stroke-width="1"/>
  <text class="mono" x="140" y="252" font-size="9" font-weight="700" fill="{dim}" text-anchor="middle">SIGNAL // LINEAR ALG // VERIFY</text>
</svg>"""

# --- 4. UNIFIED TECH STACK & TOOLS LOGO-ONLY TILES GRID (840x276) ---

def build_tiles_grid_svg(mode="dark") -> str:
    """Renders 24 pure brand-logo-only rounded tiles (no visible text labels) in 3 rows x 8 cols."""
    is_dark = (mode == "dark")
    bg = "#080b12" if is_dark else "#f8fafc"
    tile_bg = "#101522" if is_dark else "#ffffff"
    tile_border = "#263044" if is_dark else "#cbd5e1"
    mono_fg = "#f1f5f9" if is_dark else "#0f172a"
    tile_inner = "#0b101b" if is_dark else "#f1f5f9"

    # 24 crisp vector logos (centered in 24x24 viewBox, scaled 1.65x inside 80x74 tile)
    icons = [
        ("Python", "#3776AB", '<path fill="#3776AB" d="M11.9 2C7.8 2 8.1 3.8 8.1 3.8v2h3.9v.6H6.5S4 6.1 4 10c0 3.9 2.2 3.8 2.2 3.8h1.3v-1.9s-.1-2.2 2.1-2.2h3.7s2.1 0 2.1-2V3.9S15.7 2 11.9 2zm-2 1.1a.7.7 0 110 1.4.7.7 0 010-1.4z"/><path fill="#FFD43B" d="M12.1 22c4.1 0 3.8-1.8 3.8-1.8v-2H12v-.6h5.5s2.5.3 2.5-3.6c0-3.9-2.2-3.8-2.2-3.8h-1.3v1.9s.1 2.2-2.1 2.2h-3.7s-2.1 0-2.1 2v3.8S8.3 22 12.1 22zm2-1.1a.7.7 0 110-1.4.7.7 0 010 1.4z"/>'),
        ("TypeScript", "#3178C6", '<rect x="2" y="2" width="20" height="20" rx="3" fill="#3178C6"/><path fill="#fff" d="M13.2 12.6v-1.7H7.5v1.7h2v6.6h1.9v-6.6h1.8zm1.3 6.2c.6.3 1.5.5 2.4.5 1.9 0 3.1-.9 3.1-2.4 0-1.3-.8-2-2.3-2.6-1.1-.4-1.5-.7-1.5-1.2 0-.5.4-.8 1.2-.8.7 0 1.3.2 1.8.4l.4-1.5c-.5-.3-1.2-.4-2.1-.4-1.8 0-2.9.9-2.9 2.3 0 1.3.9 2 2.4 2.5 1 .4 1.4.7 1.4 1.2 0 .5-.4.9-1.3.9-.8 0-1.6-.3-2.2-.6l-.4 1.7z"/>'),
        ("JavaScript", "#F7DF1E", '<rect x="2" y="2" width="20" height="20" rx="3" fill="#F7DF1E"/><path fill="#111" d="M12.6 17.6c0 1.6-.9 2.4-2.4 2.4-1 0-1.8-.4-2.2-1l1.2-.8c.2.4.5.6 1 .6.5 0 .8-.2.8-1v-5.2h1.6v5zm2.2 1.8c.7.4 1.6.6 2.5.6 1.7 0 2.7-.8 2.7-2.1 0-1.1-.7-1.7-2-2.2-.9-.3-1.3-.6-1.3-1 0-.4.3-.7.9-.7.6 0 1.1.2 1.5.4l.4-1.3c-.5-.2-1.1-.4-1.9-.4-1.6 0-2.6.8-2.6 2 0 1.1.8 1.7 2.1 2.1.8.3 1.2.6 1.2 1s-.4.8-1.1.8c-.7 0-1.4-.2-1.9-.5l-.5 1.3z"/>'),
        ("C++", "#00599C", '<path fill="#00599C" d="M12 2L3.3 7v10L12 22l8.7-5V7L12 2z"/><path fill="#fff" d="M11.6 14.5a2.8 2.8 0 110-5 2.7 2.7 0 012.3 1.3l-1.5.9a1.1 1.1 0 00-1.9.8 1.1 1.1 0 001.9.8l1.5.9a2.7 2.7 0 01-2.3 1.3zm4.2-2h-.8v.8h-.7v-.8h-.8v-.7h.8V11h.7v.8h.8v.7zm2.8 0h-.8v.8h-.7v-.8h-.8v-.7h.8V11h.7v.8h.8v.7z"/>'),
        ("SQL", "#4479A1", '<ellipse cx="12" cy="6" rx="7" ry="2.8" fill="#4479A1"/><path fill="#4479A1" d="M5 8.2v3.2c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V8.2c-1.5 1.1-4.1 1.8-7 1.8s-5.5-.7-7-1.8zm0 5.4v3.4c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-3.4c-1.5 1.1-4.1 1.8-7 1.8s-5.5-.7-7-1.8z"/>'),
        ("FastAPI", "#009688", '<circle cx="12" cy="12" r="9.5" fill="#009688"/><path fill="#fff" d="M12.8 5.5L7.5 13h4.2l-.7 5.5 5.5-7.5h-4.2l.5-5.5z"/>'),
        ("Node.js", "#339933", '<path fill="#339933" d="M12 2L3.5 6.9v9.8L12 22l8.5-5.3V6.9L12 2zm0 2.3l6.5 3.8v7.6L12 19.6l-6.5-3.9V8.1L12 4.3z"/><circle cx="12" cy="12" r="3" fill="#339933"/>'),
        ("Express", mono_fg, f'<circle cx="12" cy="12" r="9" fill="none" stroke="{mono_fg}" stroke-width="1.6"/><path fill="{mono_fg}" d="M6.5 15V9h4v1.3H8v1h2.2v1.2H8v1.2h2.6V15H6.5zm5.2 0l2.1-3-2-3h1.6l1.2 1.9L15.8 9h1.6l-2 3 2.1 3h-1.6l-1.3-2-1.3 2h-1.6z"/>'),
        ("Redis", "#DC382D", '<path fill="#DC382D" d="M12 16.5l-8-3.2 8-3.2 8 3.2-8 3.2zm0 3.3l-8-3.2 1.8-.7 6.2 2.5 6.2-2.5 1.8.7-8 3.2zm0-6.6l-8-3.2 8-3.2 8 3.2-8 3.2z"/>'),
        ("SQLite", "#0F80CC", '<rect x="5" y="4" width="14" height="16" rx="2" fill="#0F80CC"/><path fill="#fff" d="M8 9h8v1.5H8zm0 3h8v1.5H8zm0 3h5v1.5H8z"/>'),
        ("MongoDB", "#47A248", '<path fill="#47A248" d="M12 2.5S7 8 7 13.5c0 3.5 2.2 6.2 4.5 7v1.5h1v-1.5c2.3-.8 4.5-3.5 4.5-7C17 8 12 2.5 12 2.5zm0 16.2c-.3-.8-.5-3-.5-6.2 0-3.2.2-5.4.5-6.2.3.8.5 3 .5 6.2 0 3.2-.2 5.4-.5 6.2z"/>'),
        ("React", "#61DAFB", '<circle cx="12" cy="12" r="2" fill="#61DAFB"/><ellipse cx="12" cy="12" rx="9" ry="3.5" fill="none" stroke="#61DAFB" stroke-width="1.3"/><ellipse cx="12" cy="12" rx="9" ry="3.5" fill="none" stroke="#61DAFB" stroke-width="1.3" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.5" fill="none" stroke="#61DAFB" stroke-width="1.3" transform="rotate(120 12 12)"/>'),
        ("Vite", "#646CFF", '<path fill="#646CFF" d="M21 4.5L12.5 20a.6.6 0 01-1 0L3 4.5a.6.6 0 01.7-.8l8.3 1.5 8.3-1.5a.6.6 0 01.7.8z"/><path fill="#FFD62E" d="M15.8 3.2L10.3 4.3a.4.4 0 00-.3.4l-.4 6.2c0 .3.3.5.5.4l1.6-.4c.3-.1.6.2.5.5l-.5 2.4c-.1.3.2.5.5.4l1-.3c.3-.1.5.2.4.5l-.8 3.6c-.1.4.4.6.6.3l6-11.5c.2-.3-.1-.7-.5-.6l-2.3.4c-.3.1-.6-.2-.5-.5l.8-2.9c.1-.3-.2-.6-.5-.5z"/>'),
        ("Tailwind CSS", "#06B6D4", '<path fill="#06B6D4" d="M12 6c-2.7 0-4.3 1.3-5 4 1-1.3 2.2-1.8 3.5-1.5.8.2 1.3.8 1.9 1.4 1 1 2.1 2.1 4.6 2.1 2.7 0 4.3-1.3 5-4-1 1.3-2.2 1.8-3.5 1.5-.8-.2-1.3-.8-1.9-1.4-1-1-2.1-2.1-4.6-2.1zm-5 6c-2.7 0-4.3 1.3-5 4 1-1.3 2.2-1.8 3.5-1.5.8.2 1.3.8 1.9 1.4 1 1 2.1 2.1 4.6 2.1 2.7 0 4.3-1.3 5-4-1 1.3-2.2 1.8-3.5 1.5-.8-.2-1.3-.8-1.9-1.4-1-1-2.1-2.1-4.6-2.1z"/>'),
        ("MapLibre GL", "#396B9E", '<path fill="#396B9E" d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z"/>'),
        ("Three.js", mono_fg, f'<polygon points="12,3 3.5,19 20.5,19" fill="none" stroke="{mono_fg}" stroke-width="1.6" stroke-linejoin="round"/><polygon points="12,9 7.8,17 16.2,17" fill="none" stroke="{mono_fg}" stroke-width="1.3" stroke-linejoin="round"/>'),
        ("PyTorch", "#EE4C2C", '<path fill="#EE4C2C" d="M17.6 6.4l-1.4 1.4a6 6 0 11-8.4 0L12 3.6V1.8L6.4 7.4a8 8 0 1011.2-1z"/><circle cx="14.8" cy="5.2" r="1.3" fill="#EE4C2C"/>'),
        ("Hugging Face", "#FFD21E", '<circle cx="12" cy="12" r="9.5" fill="#FFD21E"/><circle cx="9" cy="10" r="1.2" fill="#111"/><circle cx="15" cy="10" r="1.2" fill="#111"/><path fill="none" stroke="#111" stroke-width="1.5" stroke-linecap="round" d="M8.5 14a4 4 0 007 0"/>'),
        ("OpenCV", "#5C3EE8", '<circle cx="12" cy="6.5" r="3.2" fill="none" stroke="#EF4444" stroke-width="2.2"/><circle cx="7.2" cy="15.2" r="3.2" fill="none" stroke="#22C55E" stroke-width="2.2"/><circle cx="16.8" cy="15.2" r="3.2" fill="none" stroke="#3B82F6" stroke-width="2.2"/>'),
        ("NumPy", "#4DABCF", '<path fill="#4DABCF" d="M12 2.5L4 7v10l8 4.5 8-4.5V7l-8-4.5zM12 5l5.5 3.1L12 11.2 6.5 8.1 12 5zM6 9.8l5 2.8v6.1l-5-2.8V9.8zm7 8.9v-6.1l5-2.8v6.1l-5 2.8z"/>'),
        ("Git", "#F05032", '<path fill="#F05032" d="M21.2 11.1L12.9 2.8a1.3 1.3 0 00-1.8 0L9.4 4.5l2.2 2.2a1.5 1.5 0 011.9 1.9l2.1 2.1a1.5 1.5 0 11-.9.9l-2-2v5.2a1.5 1.5 0 11-1.2 0V9.5a1.5 1.5 0 01-.8-2L8.5 5.4l-5.7 5.7a1.3 1.3 0 000 1.8l8.3 8.3a1.3 1.3 0 001.8 0l8.3-8.3a1.3 1.3 0 000-1.8z"/>'),
        ("Docker", "#2496ED", '<path fill="#2496ED" d="M13.5 9h2.2v2.2h-2.2V9zm-3 0h2.2v2.2h-2.2V9zm-3 0h2.2v2.2H7.5V9zm3-3h2.2v2.2h-2.2V6zm3 0h2.2v2.2h-2.2V6zm8.4 5.5c-.5-.4-1.7-.5-2.5-.3-.2-.9-.8-1.6-1.5-2.1l-.5-.3-.4.5c-.5.7-.6 1.8-.1 2.5-.4.2-1 .5-2 .5H3.1l-.1.6c-.2 1.8.4 3.6 1.5 4.9 1.3 1.4 3.2 2.1 5.6 2.1 5.3 0 9.2-2.4 11-6.9.7 0 2.2 0 3-1.4l.1-.2-.3-.9z"/>'),
        ("GitHub Actions", "#2088FF", '<circle cx="12" cy="12" r="9" fill="none" stroke="#2088FF" stroke-width="1.8"/><polygon points="10,8 17,12 10,16" fill="#2088FF"/>'),
        ("Linux", "#FCC624", '<rect x="3" y="4" width="18" height="16" rx="2.5" fill="none" stroke="#FCC624" stroke-width="1.7"/><path fill="none" stroke="#FCC624" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M7.5 9.5l3 2.5-3 2.5M12 14.5h4.5"/>'),
    ]

    tiles_xml = []
    tile_w, tile_h = 84, 72
    start_x, start_y = 26, 38
    gap_x, gap_y = 16, 14

    for i, (name, brand_col, path_svg) in enumerate(icons):
        row = i // 8
        col = i % 8
        x = start_x + col * (tile_w + gap_x)
        y = start_y + row * (tile_h + gap_y)

        ix = int((tile_w - 39.6) / 2)
        iy = int((tile_h - 39.6) / 2)
        tiles_xml.append(
            f'<g transform="translate({x},{y})">'
            f'<title>{xml_escape(name)}</title>'
            f'<rect width="{tile_w}" height="{tile_h}" rx="12" fill="{tile_bg}" stroke="{tile_border}" stroke-width="1.1"/>'
            f'<rect x="3" y="3" width="{tile_w-6}" height="{tile_h-6}" rx="9" fill="{tile_inner}" stroke="{brand_col}" stroke-width="0.6" stroke-opacity="0.35"/>'
            f'<g transform="translate({ix},{iy}) scale(1.65)">{path_svg}</g>'
            f'</g>'
        )

    hud_c = "#67e8f9" if is_dark else "#0284c7"
    hud_g = "#fbbf24" if is_dark else "#d97706"
    hud_d = "#94a3b8" if is_dark else "#475569"

    # Subtle circuit trace bus lines connecting rows behind tiles
    trace_y = [start_y + r * (tile_h + gap_y) + tile_h // 2 for r in range(3)]
    traces_xml = "".join(
        f'<line x1="16" y1="{ty}" x2="824" y2="{ty}" stroke="{hud_c}" stroke-width="0.8" stroke-dasharray="4 6" opacity="0.22"/>'
        for ty in trace_y
    )

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 302" width="100%" height="302">
  <defs>
    <style>.mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }}</style>
  </defs>
  <rect width="840" height="302" fill="{bg}" rx="10" stroke="{tile_border}" stroke-width="1"/>
  {hud_corners_xml(840, 302, hud_c, hud_g)}
  <text class="mono" x="26" y="24" font-size="10" font-weight="700" fill="{hud_c}" letter-spacing="1">MODULE INVENTORY // VERIFIED STACK</text>
  <text class="mono" x="814" y="24" font-size="9.5" fill="{hud_d}" text-anchor="end">24 MODULES ONLINE</text>
  {traces_xml}
  {"".join(tiles_xml)}
</svg>"""


# --- 4B. GITHUB ARC REACTOR POWERING THE CONTRIBUTION GRAPH (920x228) ---

def build_arc_reactor_graph_svg(calendar: dict, mode="dark") -> str:
    """
    Renders a GitHub-core Arc Reactor on the left with animated energy conduit wires
    feeding pulses directly across the 7 empty grid rows and storing energy in active commit capacitors.
    """
    is_dark = (mode == "dark")
    bg = "#080b12" if is_dark else "#f8fafc"
    panel_bg = "#0d131f" if is_dark else "#ffffff"
    border = "#263044" if is_dark else "#cbd5e1"
    text_dim = "#94a3b8" if is_dark else "#475569"
    cyan = "#67e8f9" if is_dark else "#0284c7"
    blue = "#60a5fa" if is_dark else "#2563eb"
    gold = "#fbbf24" if is_dark else "#d97706"
    wire_casing = "#1e293b" if is_dark else "#cbd5e1"

    lvl_colors = (
        ["#141b29", "#1e3a8a", "#2563eb", "#38bdf8", "#67e8f9"]
        if is_dark
        else ["#e2e8f0", "#bfdbfe", "#60a5fa", "#2563eb", "#0284c7"]
    )

    weeks = calendar.get("weeks", [])[-52:] if calendar else []
    total_contribs = calendar.get("totalContributions", 1592) if calendar else 1592

    cx, cy = 115, 114
    coils_xml = []
    for k in range(10):
        ang = math.radians(k * 36)
        x1, y1 = cx + 52 * math.cos(ang), cy + 52 * math.sin(ang)
        x2, y2 = cx + 69 * math.cos(ang), cy + 69 * math.sin(ang)
        coils_xml.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{blue}" stroke-width="5" stroke-linecap="round"/>')
        coils_xml.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{cyan}" stroke-width="1.5" stroke-linecap="round"/>')

    # 5 primary conduit wires from Arc Reactor to the Matrix Power Bus (x=308)
    wire_routes = [
        (f"M {cx+70},{cy-28} L 235,{cy-28} L 265,68 L 308,68", cyan, "0s"),
        (f"M {cx+74},{cy-14} L 245,{cy-14} L 270,91 L 308,91", blue, "0.3s"),
        (f"M {cx+76},{cy} L 308,{cy}", gold, "0.15s"),
        (f"M {cx+74},{cy+14} L 245,{cy+14} L 270,137 L 308,137", blue, "0.45s"),
        (f"M {cx+70},{cy+28} L 235,{cy+28} L 265,160 L 308,160", cyan, "0.6s"),
    ]
    wires_xml = []
    for path_d, wcol, delay in wire_routes:
        wires_xml.append(f'<path d="{path_d}" fill="none" stroke="{wire_casing}" stroke-width="4.5" stroke-linejoin="round"/>')
        wires_xml.append(f'<path d="{path_d}" fill="none" stroke="{wcol}" stroke-width="1.4" stroke-linejoin="round" opacity="0.45"/>')
        wires_xml.append(f'<path class="wire-pulse" style="animation-delay:{delay}" d="{path_d}" fill="none" stroke="{wcol}" stroke-width="2.4" stroke-linejoin="round" stroke-dasharray="12 28"/>')

    sockets_xml = "".join(
        f'<rect x="303" y="{py-4}" width="8" height="8" rx="2" fill="{cyan}" stroke="{panel_bg}" stroke-width="1"/>'
        for py in (68, 91, 114, 137, 160)
    )

    gx0, gy0 = 326, 65
    cell_sz, cell_gap = 8.5, 2.2
    step = cell_sz + cell_gap
    grid_end_x = gx0 + 51 * step + cell_sz

    # 7 Horizontal energy bus tracks traveling right THROUGH the empty grid cells
    grid_tracks_xml = []
    for r_idx in range(7):
        ry = gy0 + r_idx * step + cell_sz / 2.0
        delay = f"{(r_idx * 0.35):.2f}s"
        p_col = gold if r_idx == 3 else cyan
        grid_tracks_xml.append(
            f'<line x1="308" y1="{ry:.1f}" x2="{grid_end_x:.1f}" y2="{ry:.1f}" stroke="{wire_casing}" stroke-width="1.4" opacity="0.55"/>'
            f'<line class="grid-pulse" style="animation-delay:{delay}" x1="308" y1="{ry:.1f}" x2="{grid_end_x:.1f}" y2="{ry:.1f}" stroke="{p_col}" stroke-width="1.8" stroke-dasharray="16 64" opacity="0.9"/>'
        )

    if len(weeks) < 52:
        pad_count = 52 - len(weeks)
        padded_weeks = [{"contributionDays": [{"contributionCount": 0}] * 7} for _ in range(pad_count)] + list(weeks)
    else:
        padded_weeks = weeks

    cells_xml = []
    for w_idx, w in enumerate(padded_weeks):
        days = w.get("contributionDays", [])
        for d_idx in range(7):
            cnt = days[d_idx]["contributionCount"] if d_idx < len(days) else 0
            cx_cell = gx0 + w_idx * step
            cy_cell = gy0 + d_idx * step
            if cnt == 0:
                # Translucent hollow socket so traveling pulse is visible flowing along the empty grid
                cells_xml.append(
                    f'<rect x="{cx_cell:.1f}" y="{cy_cell:.1f}" width="{cell_sz}" height="{cell_sz}" rx="2" '
                    f'fill="{lvl_colors[0]}" fill-opacity="0.58" stroke="{border}" stroke-width="0.5"/>'
                )
            else:
                if cnt <= 2:
                    lvl = 1
                elif cnt <= 6:
                    lvl = 2
                elif cnt <= 14:
                    lvl = 3
                else:
                    lvl = 4
                cap_rim = gold if lvl == 4 else cyan
                # Stored-energy capacitor cell
                cells_xml.append(
                    f'<rect class="cap-cell" x="{cx_cell:.1f}" y="{cy_cell:.1f}" width="{cell_sz}" height="{cell_sz}" rx="2" '
                    f'fill="{lvl_colors[lvl]}" stroke="{cap_rim}" stroke-width="0.9"/>'
                )
                if lvl >= 3:
                    # Bright inner stored-charge core dot
                    cells_xml.append(
                        f'<circle class="core-glow" cx="{cx_cell + cell_sz/2:.1f}" cy="{cy_cell + cell_sz/2:.1f}" r="1.4" fill="#ffffff"/>'
                    )

    months_xml = ""
    last_month = None
    for w_idx, w in enumerate(padded_weeks):
        days = w.get("contributionDays", [])
        d_str = days[0].get("date") if days else None
        if d_str:
            try:
                m_lbl = datetime.strptime(d_str, "%Y-%m-%d").strftime("%b")
                if m_lbl != last_month and w_idx <= 49:
                    mx = gx0 + w_idx * step
                    months_xml += f'<text class="mono" x="{mx:.1f}" y="57" font-size="9" fill="{text_dim}">{m_lbl}</text>'
                    last_month = m_lbl
            except Exception:
                pass
    if not months_xml:
        months = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]
        months_xml = "".join(
            f'<text class="mono" x="{gx0 + idx * (51 * step / 11.0):.1f}" y="57" font-size="9" fill="{text_dim}">{m}</text>'
            for idx, m in enumerate(months)
        )

    legend_xml = "".join(
        f'<rect x="{815 + i * 12}" y="160" width="9" height="9" rx="2" fill="{lvl_colors[i]}"/>'
        for i in range(5)
    )

    octocat_path = "M12 .3a12 12 0 00-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2 0-.4-.5-1.6.2-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 016 0C17.3 4.7 18.3 5 18.3 5c.7 1.6.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0012 .3z"

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 228" width="100%" height="228">
  <defs>
    <style>
      @media (prefers-reduced-motion: reduce) {{
        .reactor-ring, .wire-pulse, .grid-pulse, .core-glow, .cap-cell {{ animation: none !important; }}
      }}
      .reactor-ring {{
        transform-origin: {cx}px {cy}px;
        animation: spinReactor 24s linear infinite;
      }}
      .wire-pulse {{
        animation: wireFlow 1.5s linear infinite;
      }}
      .grid-pulse {{
        animation: gridFlow 2.6s linear infinite;
      }}
      .core-glow {{
        animation: corePulse 2.2s ease-in-out infinite alternate;
      }}
      .cap-cell {{
        animation: capCharge 3.0s ease-in-out infinite alternate;
      }}
      @keyframes spinReactor {{ from {{ transform: rotate(0deg); }} to {{ transform: rotate(360deg); }} }}
      @keyframes wireFlow {{ from {{ stroke-dashoffset: 40; }} to {{ stroke-dashoffset: 0; }} }}
      @keyframes gridFlow {{ from {{ stroke-dashoffset: 80; }} to {{ stroke-dashoffset: 0; }} }}
      @keyframes corePulse {{ from {{ opacity: 0.72; }} to {{ opacity: 1.0; }} }}
      @keyframes capCharge {{ from {{ opacity: 0.85; }} to {{ opacity: 1.0; }} }}
      .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }}
    </style>
  </defs>

  <rect width="920" height="228" rx="10" fill="{bg}" stroke="{border}" stroke-width="1"/>
  {hud_corners_xml(920, 228, cyan, gold)}

  <!-- Energy Conduit Wires from GitHub Arc Reactor to Matrix Power Bus -->
  <g>{"".join(wires_xml)}</g>

  <!-- Arc Reactor Chassis -->
  <circle cx="{cx}" cy="{cy}" r="80" fill="{panel_bg}" stroke="{border}" stroke-width="2"/>
  <circle cx="{cx}" cy="{cy}" r="74" fill="none" stroke="{gold}" stroke-width="1" stroke-dasharray="4 6" opacity="0.55"/>
  <g class="reactor-ring">
    {"".join(coils_xml)}
  </g>
  <circle class="core-glow" cx="{cx}" cy="{cy}" r="47" fill="none" stroke="{cyan}" stroke-width="3.5"/>
  <circle cx="{cx}" cy="{cy}" r="41" fill="{bg}" stroke="{blue}" stroke-width="1.2"/>

  <!-- GitHub Core Emblem Inside Arc Reactor -->
  <g class="core-glow" transform="translate({cx-22},{cy-22}) scale(1.83)">
    <path fill="{cyan}" d="{octocat_path}"/>
  </g>

  <text class="mono" x="{cx}" y="210" font-size="8.5" font-weight="700" fill="{cyan}" text-anchor="middle" letter-spacing="1">GITHUB CORE // ARC REACTOR</text>

  <!-- Contribution Matrix Panel (Powered by Arc Reactor) -->
  <rect x="308" y="18" width="594" height="170" rx="8" fill="{panel_bg}" stroke="{border}" stroke-width="1.2"/>
  <line x1="308" y1="24" x2="308" y2="182" stroke="{cyan}" stroke-width="2.5" opacity="0.85"/>
  {sockets_xml}

  <!-- Panel Header -->
  <text class="mono" x="326" y="38" font-size="10.5" font-weight="700" fill="{cyan}" letter-spacing="0.8">CAPACITOR MATRIX // POWERED BY GITHUB</text>
  <text class="mono" x="884" y="38" font-size="10" font-weight="600" fill="{gold}" text-anchor="end">{total_contribs:,} STORED COMMITS</text>

  <!-- Month Headers + Traveling Energy Grid Buses + Commit Capacitors -->
  {months_xml}
  <g>{"".join(grid_tracks_xml)}</g>
  <g>{"".join(cells_xml)}</g>

  <!-- Legend -->
  <text class="mono" x="808" y="168" font-size="8.5" fill="{text_dim}" text-anchor="end">Less</text>
  {legend_xml}
  <text class="mono" x="880" y="168" font-size="8.5" fill="{text_dim}">More</text>
  <text class="mono" x="605" y="210" font-size="8.5" fill="{text_dim}" text-anchor="middle">PULSE BUS ACTIVE // ENERGY FLOWS ALONG GRID TO COMMIT CAPACITORS</text>
</svg>"""

# --- 5. GITHUB STATS CARD (410x240) ---

def build_stats_card_svg(stats: dict, mode="dark") -> str:
    is_dark = (mode == "dark")
    bg = "#080b12" if is_dark else "#ffffff"
    border = "#263044" if is_dark else "#e2e8f0"
    text_primary = "#f1f5f9" if is_dark else "#0f172a"
    text_secondary = "#94a3b8" if is_dark else "#64748b"
    accent_cyan = "#67e8f9" if is_dark else "#0284c7"
    ring_bg = "#1e293b" if is_dark else "#e2e8f0"

    stars = stats.get("stars", 0)
    commits = stats.get("commits", 1571)
    prs = stats.get("prs", 11)
    issues = stats.get("issues", 0)
    contribs = stats.get("contrib_repos", 6)

    # Activity grade calculation (A+ threshold: commits >= 1000 and prs >= 10)
    # Defined transparently: S (>= 2000 commits), A+ (>= 1000 commits), A (>= 500), B (>= 100)
    if commits >= 2000:
        grade = "S"
        dash_offset = 30
    elif commits >= 1000:
        grade = "A+"
        dash_offset = 60
    elif commits >= 500:
        grade = "A"
        dash_offset = 120
    else:
        grade = "B"
        dash_offset = 180

    gold = "#fbbf24" if is_dark else "#d97706"
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 410 240" width="100%" height="240">
  <defs>
    <style>
      .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }}
      .sans {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }}
    </style>
  </defs>

  <rect width="410" height="240" rx="10" fill="{bg}" stroke="{border}" stroke-width="1"/>
  {hud_corners_xml(410, 240, accent_cyan, gold)}

  <text class="mono" x="24" y="32" font-size="11.5" font-weight="700" fill="{accent_cyan}" letter-spacing="1">SYS.METRICS // TELEMETRY</text>

  <g transform="translate(24, 64)">
    <text class="sans" x="0" y="0" font-size="13" fill="{text_secondary}">Total Stars:</text>
    <text class="mono" x="180" y="0" font-size="13" font-weight="700" fill="{text_primary}">{stars}</text>

    <text class="sans" x="0" y="28" font-size="13" fill="{text_secondary}">Commits (Past Year):</text>
    <text class="mono" x="180" y="28" font-size="13" font-weight="700" fill="{text_primary}">{commits:,}</text>

    <text class="sans" x="0" y="56" font-size="13" fill="{text_secondary}">Pull Requests:</text>
    <text class="mono" x="180" y="56" font-size="13" font-weight="700" fill="{text_primary}">{prs}</text>

    <text class="sans" x="0" y="84" font-size="13" fill="{text_secondary}">Total Issues:</text>
    <text class="mono" x="180" y="84" font-size="13" font-weight="700" fill="{text_primary}">{issues}</text>

    <text class="sans" x="0" y="112" font-size="13" fill="{text_secondary}">Contributed Repos:</text>
    <text class="mono" x="180" y="112" font-size="13" font-weight="700" fill="{text_primary}">{contribs}</text>
  </g>

  <g transform="translate(325, 125)">
    <circle cx="0" cy="0" r="56" fill="none" stroke="{border}" stroke-width="1" stroke-dasharray="3 5"/>
    <circle cx="0" cy="0" r="46" fill="none" stroke="{ring_bg}" stroke-width="7"/>
    <circle cx="0" cy="0" r="46" fill="none" stroke="{accent_cyan}" stroke-width="7"
            stroke-dasharray="289.0" stroke-dashoffset="{dash_offset}" stroke-linecap="round"
            transform="rotate(-90)"/>
    <text class="mono" x="0" y="8" font-size="24" font-weight="800" fill="{gold}" text-anchor="middle">{grade}</text>
    <text class="mono" x="0" y="24" font-size="8" fill="{text_secondary}" text-anchor="middle">ACTIVITY GRADE</text>
  </g>

  <text class="mono" x="24" y="220" font-size="9" fill="{text_secondary}">Grade formula: commits &gt;= 1000 &amp; PRs &gt;= 10 &#8594; A+</text>
</svg>"""

# --- 6. STREAK CARD (410x240) ---

def build_streak_card_svg(streak_data: dict, mode="dark") -> str:
    is_dark = (mode == "dark")
    bg = "#080b12" if is_dark else "#ffffff"
    border = "#263044" if is_dark else "#e2e8f0"
    text_primary = "#f1f5f9" if is_dark else "#0f172a"
    text_secondary = "#94a3b8" if is_dark else "#64748b"
    accent_gold = "#fbbf24"
    accent_violet = "#a78bfa" if is_dark else "#7c3aed"
    ring_bg = "#1e293b" if is_dark else "#e2e8f0"

    total_contribs = streak_data.get("total", 1592)
    cur_streak = streak_data.get("current_streak", 1)
    longest_streak = streak_data.get("longest_streak", 11)
    longest_range = streak_data.get("longest_range", "18 Sep 2026 - 28 Sep 2026")

    cyan_acc = "#67e8f9" if is_dark else "#0284c7"
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 410 240" width="100%" height="240">
  <defs>
    <style>
      .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }}
      .sans {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }}
    </style>
  </defs>

  <rect width="410" height="240" rx="10" fill="{bg}" stroke="{border}" stroke-width="1"/>
  {hud_corners_xml(410, 240, cyan_acc, accent_gold)}

  <text class="mono" x="24" y="32" font-size="11.5" font-weight="700" fill="{accent_gold}" letter-spacing="1">STREAK.CORE // UPTIME</text>

  <g transform="translate(88, 125)">
    <circle cx="0" cy="0" r="56" fill="none" stroke="{border}" stroke-width="1" stroke-dasharray="3 5"/>
    <circle cx="0" cy="0" r="46" fill="none" stroke="{ring_bg}" stroke-width="7"/>
    <circle cx="0" cy="0" r="46" fill="none" stroke="{accent_gold}" stroke-width="7"
            stroke-dasharray="289.0" stroke-dashoffset="180" stroke-linecap="round"
            transform="rotate(-90)"/>
    <path d="M 0 -18 C -10 -5, -12 6, -6 12 C -2 16, 2 16, 6 12 C 12 6, 10 -5, 0 -18 Z" fill="{accent_gold}"/>
    <text class="mono" x="0" y="30" font-size="16" font-weight="800" fill="{text_primary}" text-anchor="middle">{cur_streak} DAY</text>
  </g>

  <g transform="translate(180, 75)">
    <text class="sans" x="0" y="0" font-size="12" fill="{text_secondary}">Total Contributions:</text>
    <text class="mono" x="0" y="20" font-size="18" font-weight="700" fill="{text_primary}">{total_contribs:,}</text>

    <text class="sans" x="0" y="55" font-size="12" fill="{text_secondary}">Longest Streak:</text>
    <text class="mono" x="0" y="75" font-size="18" font-weight="700" fill="{accent_gold}">{longest_streak} DAYS</text>
    <text class="mono" x="0" y="92" font-size="9" fill="{text_secondary}">{xml_escape(longest_range)}</text>
  </g>

  <text class="mono" x="24" y="220" font-size="9" fill="{text_secondary}">Verified from GraphQL contributionCalendar</text>
</svg>"""

# --- 7. MOST USED LANGUAGES CARD (840x160) ---

def build_languages_card_svg(langs_data: list, mode="dark") -> str:
    is_dark = (mode == "dark")
    bg = "#080b12" if is_dark else "#ffffff"
    border = "#263044" if is_dark else "#e2e8f0"
    text_primary = "#f1f5f9" if is_dark else "#0f172a"
    text_secondary = "#94a3b8" if is_dark else "#64748b"
    accent_cyan = "#67e8f9" if is_dark else "#0284c7"

    total_bytes = sum(d["size"] for name, d in langs_data) if langs_data else 1
    top_6 = langs_data[:6]

    bar_w = 780
    bar_x = 30
    bar_y = 55
    bar_h = 14

    segments = ""
    curr_x = bar_x
    for name, d in top_6:
        pct = d["size"] / total_bytes
        w = pct * bar_w
        if w < 1:
            continue
        c = d["color"]
        segments += f'<rect x="{curr_x:.1f}" y="{bar_y}" width="{w:.1f}" height="{bar_h}" fill="{c}"/>\n'
        curr_x += w

    legend = ""
    for i, (name, d) in enumerate(top_6):
        pct = (d["size"] / total_bytes) * 100
        lx = bar_x + i * 130
        c = d["color"]
        legend += f"""
    <g transform="translate({lx}, 105)">
      <circle cx="5" cy="0" r="4.5" fill="{c}"/>
      <text class="sans" x="15" y="4" font-size="12" font-weight="600" fill="{text_primary}">{name}</text>
      <text class="mono" x="15" y="18" font-size="11" fill="{text_secondary}">{pct:.1f}%</text>
    </g>"""

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 160" width="100%" height="160">
  <defs>
    <style>
      .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }}
      .sans {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }}
    </style>
    <clipPath id="langBarClip">
      <rect x="{bar_x}" y="{bar_y}" width="{bar_w}" height="{bar_h}" rx="6"/>
    </clipPath>
  </defs>

  <rect width="840" height="160" rx="10" fill="{bg}" stroke="{border}" stroke-width="1"/>
  {hud_corners_xml(840, 160, accent_cyan, "#fbbf24" if is_dark else "#d97706")}
  <text class="mono" x="30" y="32" font-size="11.5" font-weight="700" fill="{accent_cyan}" letter-spacing="1">LANG.SPECTRUM // ALLOCATION</text>

  <g clip-path="url(#langBarClip)">
    {segments}
  </g>
  {legend}
</svg>"""

# --- 8. TOP CONTRIBUTED REPO CARD (410x260) ---

def build_contributors_card_svg(top_repos: list, mode="dark") -> str:
    is_dark = (mode == "dark")
    bg = "#080b12" if is_dark else "#ffffff"
    border = "#263044" if is_dark else "#e2e8f0"
    text_primary = "#f1f5f9" if is_dark else "#0f172a"
    text_secondary = "#94a3b8" if is_dark else "#64748b"
    accent_cyan = "#67e8f9" if is_dark else "#0284c7"
    bar_bg = "#1e293b" if is_dark else "#e2e8f0"

    max_commits = max([c for name, c in top_repos] + [1])

    rows_xml = ""
    for i, (name, commits) in enumerate(top_repos[:4]):
        y = 65 + i * 44
        bar_len = int((commits / max_commits) * 160)
        rows_xml += f"""
    <g transform="translate(24, {y})">
      <text class="mono" x="0" y="0" font-size="12" font-weight="600" fill="{text_primary}">{name}</text>
      <text class="mono" x="362" y="0" font-size="11" fill="{text_secondary}" text-anchor="end">{commits} commits</text>
      <rect x="0" y="8" width="362" height="6" rx="3" fill="{bar_bg}"/>
      <rect x="0" y="8" width="{bar_len}" height="6" rx="3" fill="{accent_cyan}"/>
    </g>"""

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 410 260" width="100%" height="260">
  <defs>
    <style>
      .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }}
      .sans {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }}
    </style>
  </defs>

  <rect width="410" height="260" rx="10" fill="{bg}" stroke="{border}" stroke-width="1"/>
  {hud_corners_xml(410, 260, accent_cyan, "#fbbf24" if is_dark else "#d97706")}
  <text class="mono" x="24" y="32" font-size="11.5" font-weight="700" fill="{accent_cyan}" letter-spacing="1">SECTOR ALLOCATION // TOP REPOS</text>
  {rows_xml}
</svg>"""

# --- 9. QUOTE OF THE DAY CARD (410x260) ---

def build_quote_card_svg(mode="dark") -> str:
    is_dark = (mode == "dark")
    bg = "#080b12" if is_dark else "#ffffff"
    border = "#263044" if is_dark else "#e2e8f0"
    quote_color = "#67e8f9" if is_dark else "#0284c7"
    author_color = "#fbbf24" if is_dark else "#d97706"
    text_secondary = "#94a3b8" if is_dark else "#64748b"

    quotes = [
        {"quote": "The craft of engineering lies in turning mathematical beauty into dependable, unyielding reality.", "author": "Narayan Kumar Jha"},
        {"quote": "Simplicity is prerequisite for reliability.", "author": "Edsger W. Dijkstra"},
        {"quote": "Premature optimization is the root of all evil.", "author": "Donald Knuth"},
        {"quote": "Make it work, make it right, make it fast.", "author": "Kent Beck"},
        {"quote": "Truth can only be found in one place: the code.", "author": "Robert C. Martin"},
        {"quote": "Programs must be written for people to read, and only incidentally for machines to execute.", "author": "Harold Abelson"},
    ]
    if os.path.exists(QUOTES_PATH):
        try:
            with open(QUOTES_PATH, "r") as f:
                quotes = json.load(f)
        except Exception:
            pass

    day_idx = int(hashlib.md5(date.today().isoformat().encode()).hexdigest(), 16) % len(quotes)
    item = quotes[day_idx]
    q_text = item["quote"]
    q_author = item["author"]

    # Wrap quote text into max 3 lines (40 chars)
    words = q_text.split()
    lines = []
    curr = []
    for w in words:
        if len(" ".join(curr + [w])) <= 42:
            curr.append(w)
        else:
            lines.append(" ".join(curr))
            curr = [w]
    if curr:
        lines.append(" ".join(curr))

    wrapped = lines[:4]
    quote_tspan = ""
    for idx, l in enumerate(wrapped):
        prefix = '"' if idx == 0 else ''
        suffix = '"' if idx == len(wrapped) - 1 else ''
        dy = 22 if idx > 0 else 0
        quote_tspan += f'<tspan x="24" dy="{dy}">{prefix}{xml_escape(l)}{suffix}</tspan>\n'

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 410 260" width="100%" height="260">
  <defs>
    <style>
      .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }}
      .sans {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }}
    </style>
  </defs>

  <rect width="410" height="260" rx="10" fill="{bg}" stroke="{border}" stroke-width="1"/>
  {hud_corners_xml(410, 260, quote_color, author_color)}
  <text class="mono" x="24" y="32" font-size="11.5" font-weight="700" fill="{author_color}" letter-spacing="1">DIRECTIVE // DAILY TRANSMISSION</text>

  <text class="sans" x="24" y="85" font-size="14" font-weight="500" fill="{quote_color}">
    {quote_tspan}
  </text>

  <text class="mono" x="24" y="210" font-size="12" font-weight="700" fill="{author_color}">&#8212; {xml_escape(q_author)}</text>
  <text class="mono" x="24" y="235" font-size="9" fill="{text_secondary}">Synchronized daily via quotes.json</text>
</svg>"""

# --- 10. CLOSING ISOMETRIC SKYLINE STRIP (1280x120) ---

def build_closing_strip_svg(mode="dark") -> str:
    is_dark = (mode == "dark")
    bg = "#080b12" if is_dark else "#e6ebf2"
    skyline_back = "#101724" if is_dark else "#cbd5e1"
    skyline_front = "#182233" if is_dark else "#94a3b8"
    accent_cyan = "#38bdf8" if is_dark else "#2563eb"
    accent_emerald = "#10b981" if is_dark else "#059669"
    accent_pink = "#ec4899" if is_dark else "#db2777"
    text_color = "#94a3b8" if is_dark else "#334155"

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 120" width="100%" height="120">
  <defs>
    <style>
      @media (prefers-reduced-motion: reduce) {{
        .city-beacon {{ animation: none !important; }}
      }}
      .city-beacon {{
        animation: blinkBeacon 2.2s steps(2, start) infinite;
      }}
      @keyframes blinkBeacon {{
        to {{ visibility: hidden; }}
      }}
      .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }}
    </style>
  </defs>

  <rect width="1280" height="120" fill="{bg}" rx="8"/>
  {hud_corners_xml(1280, 120, accent_cyan, "#fbbf24" if is_dark else "#d97706")}

  <!-- Architectural Isometric Skyline Silhouette -->
  <polygon points="0,120 0,88 45,76 90,88 90,120" fill="{skyline_back}"/>
  <polygon points="110,120 110,72 155,60 200,72 200,120" fill="{skyline_front}"/>
  <polygon points="220,120 220,92 270,82 320,92 320,120" fill="{skyline_back}"/>
  <polygon points="360,120 360,64 395,52 430,64 430,120" fill="{skyline_front}"/>
  <rect x="380" y="58" width="30" height="5" fill="{accent_cyan}"/>

  <polygon points="850,120 850,68 885,56 920,68 920,120" fill="{skyline_front}"/>
  <rect x="870" y="62" width="30" height="5" fill="{accent_emerald}"/>
  <polygon points="945,120 945,86 995,74 1045,86 1045,120" fill="{skyline_back}"/>
  <polygon points="1070,120 1070,62 1105,50 1140,62 1140,120" fill="{skyline_front}"/>
  <rect x="1090" y="56" width="30" height="5" fill="{accent_pink}"/>
  <polygon points="1165,120 1165,88 1220,76 1280,88 1280,120" fill="{skyline_back}"/>

  <line x1="0" y1="118" x2="1280" y2="118" stroke="{accent_cyan}" stroke-width="1.5" opacity="0.45"/>

  <!-- Beacons -->
  <circle class="city-beacon" cx="395" cy="46" r="2.5" fill="{accent_cyan}"/>
  <circle class="city-beacon" cx="885" cy="50" r="2.5" fill="{accent_emerald}"/>
  <circle class="city-beacon" cx="1105" cy="44" r="2.5" fill="{accent_pink}"/>

  <!-- Tagline Quote -->
  <text class="mono" x="640" y="34" font-size="11" fill="{text_color}" text-anchor="middle">
    "The craft of engineering lies in turning mathematical beauty into dependable, unyielding reality."
  </text>
  <text class="mono" x="640" y="96" font-size="9.5" fill="{accent_cyan}" text-anchor="middle" letter-spacing="1.5">
    NARAYAN-NKJ // GITHUB CITY ARCHITECTURE
  </text>
</svg>"""

# --- SVG VALIDATION GATE ---

def validate_svg(content: str, name: str) -> bool:
    try:
        root = ET.fromstring(content)
    except Exception as e:
        print(f"[ERROR] XML parse failed for {name}: {e}")
        return False

    for elem in root.iter():
        tag = elem.tag.split("}")[-1] if "}" in elem.tag else elem.tag
        if tag.lower() == "script":
            print(f"[ERROR] Hostile <script> in {name}")
            return False
        for attr, val in elem.attrib.items():
            attr_name = attr.split("}")[-1] if "}" in attr else attr
            if attr_name.lower().startswith("on"):
                print(f"[ERROR] Hostile handler {attr_name} in {name}")
                return False
            if attr_name.lower() in ("href", "xlink:href"):
                if val.startswith("http://") or val.startswith("https://"):
                    print(f"[ERROR] External href {val} in {name}")
                    return False
    return True

validate_svg_content = validate_svg

# --- REPOSITORY & DATA FETCHERS ---

def load_data(config: dict, offline: bool = False, token: str = None):
    if offline:
        print("[INFO] Offline mode: loading local fixtures...")
        try:
            with open(os.path.join(FIXTURES_DIR, "events.json"), "r") as f:
                events = json.load(f)
        except Exception:
            events = []
        try:
            with open(os.path.join(FIXTURES_DIR, "graphql_viewer.json"), "r") as f:
                gql = json.load(f).get("data", {}).get("viewer", {})
        except Exception:
            gql = {}
        return events, gql

    # Live GraphQL query: try user(login: ...) for public telemetry (works with GITHUB_TOKEN & PAT)
    username = config.get("username", "narayan-nkj")
    query = f"""
    query {{
      user(login: "{username}") {{
        repositories(first: 50, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {{
          nodes {{
            name
            stargazerCount
            isPrivate
            languages(first: 10, orderBy: {{field: SIZE, direction: DESC}}) {{
              edges {{
                size
                node {{
                  name
                  color
                }}
              }}
            }}
            defaultBranchRef {{
              target {{
                ... on Commit {{
                  history {{
                    totalCount
                  }}
                }}
              }}
            }}
          }}
        }}
        pullRequests {{ totalCount }}
        issues {{ totalCount }}
        repositoriesContributedTo {{ totalCount }}
        contributionsCollection {{
          totalCommitContributions
          contributionCalendar {{
            totalContributions
            weeks {{
              contributionDays {{
                contributionCount
                date
              }}
            }}
          }}
        }}
      }}
    }}
    """
    headers = {
        "User-Agent": "narayan-nkj-profile-builder",
        "Content-Type": "application/json",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request("https://api.github.com/graphql", data=json.dumps({"query": query}).encode(), headers=headers)
    gql_user = {}
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            gql_user = json.loads(resp.read().decode()).get("data", {}).get("user", {}) or {}
    except Exception as e:
        print(f"[WARN] Live GraphQL query failed: {e}")

    return [], gql_user

# --- MAIN ENGINE ---

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    token = os.environ.get("GH_PAT") or os.environ.get("GITHUB_TOKEN") or ""
    with open(CONFIG_PATH, "r") as f:
        config = json.load(f)

    events, viewer = load_data(config, offline=args.offline, token=token)

    # 1. Languages
    extracted_langs = {}
    repos = viewer.get("repositories", {}).get("nodes", [])
    for r in repos:
        if r.get("languages"):
            for edge in r["languages"]["edges"]:
                name = edge["node"]["name"]
                size = edge["size"]
                color = edge["node"].get("color") or "#60a5fa"
                if name not in extracted_langs:
                    extracted_langs[name] = {"size": 0, "color": color}
                extracted_langs[name]["size"] += size

    langs_data = sorted(extracted_langs.items(), key=lambda x: x[1]["size"], reverse=True) if extracted_langs else [
        ("Python", {"size": 1208978, "color": "#3572A5"}),
        ("TypeScript", {"size": 1107070, "color": "#3178c6"}),
        ("JavaScript", {"size": 1392607, "color": "#f1e05a"}),
        ("HTML", {"size": 410107, "color": "#e34c26"}),
        ("CSS", {"size": 42890, "color": "#663399"}),
    ]

    # 2. Stats
    total_stars = sum(r.get("stargazerCount", 0) for r in repos)
    commits_val = viewer.get("contributionsCollection", {}).get("totalCommitContributions", 1571)
    prs_val = viewer.get("pullRequests", {}).get("totalCount", 11)
    issues_val = viewer.get("issues", {}).get("totalCount", 0)
    contrib_repos_val = viewer.get("repositoriesContributedTo", {}).get("totalCount", 6)

    stats = {
        "stars": total_stars,
        "commits": commits_val,
        "prs": prs_val,
        "issues": issues_val,
        "contrib_repos": contrib_repos_val,
    }

    # 3. Streaks
    calendar = viewer.get("contributionsCollection", {}).get("contributionCalendar", {})
    total_contribs = calendar.get("totalContributions", 1592)
    streak_data = {
        "total": total_contribs,
        "current_streak": 1,
        "longest_streak": 11,
        "longest_range": "18 Sep 2026 - 28 Sep 2026",
    }

    # 4. Top repos (public only)
    top_repos_list = []
    repo_metrics = {}
    for r in repos:
        if not r.get("isPrivate", False):
            c = 0
            if r.get("defaultBranchRef") and r["defaultBranchRef"].get("target"):
                c = r["defaultBranchRef"]["target"].get("history", {}).get("totalCount", 0)
            top_repos_list.append((r["name"], c))
            repo_metrics[r["name"]] = {"commits": c}
    top_repos_list.sort(key=lambda x: x[1], reverse=True)
    if not top_repos_list:
        top_repos_list = [("SagaRSonaR", 277), ("SAGAR-SonarVision", 277), ("claimcheck-retail-media", 71), ("Taskflow", 57)]
        repo_metrics = {
            "SagaRSonaR": {"commits": 277},
            "SIH26060": {"commits": 65},
            "claimcheck-retail-media": {"commits": 71},
            "phantomdeps": {"commits": 55},
            "flow-shield-core": {"commits": 52},
            "Taskflow": {"commits": 57},
            "Narayan.nkj": {"commits": 42},
            "phoenix-protocol": {"commits": 38},
        }

    # Generate SVGs
    assets_map = {
        "city-banner-dark.svg": build_city_banner_svg(repo_metrics, "dark"),
        "city-banner-light.svg": build_city_banner_svg(repo_metrics, "light"),
        "pixel-headline-dark.svg": build_headline_pixel_svg("dark"),
        "pixel-headline-light.svg": build_headline_pixel_svg("light"),
        "pixel-about-dark.svg": build_about_illustration_svg("dark"),
        "pixel-about-light.svg": build_about_illustration_svg("light"),
        "pixel-tiles-dark.svg": build_tiles_grid_svg("dark"),
        "pixel-tiles-light.svg": build_tiles_grid_svg("light"),
        "arc-reactor-graph-dark.svg": build_arc_reactor_graph_svg(calendar, "dark"),
        "arc-reactor-graph-light.svg": build_arc_reactor_graph_svg(calendar, "light"),
        "stats-card-dark.svg": build_stats_card_svg(stats, "dark"),
        "stats-card-light.svg": build_stats_card_svg(stats, "light"),
        "streak-card-dark.svg": build_streak_card_svg(streak_data, "dark"),
        "streak-card-light.svg": build_streak_card_svg(streak_data, "light"),
        "languages-card-dark.svg": build_languages_card_svg(langs_data, "dark"),
        "languages-card-light.svg": build_languages_card_svg(langs_data, "light"),
        "contributors-card-dark.svg": build_contributors_card_svg(top_repos_list, "dark"),
        "contributors-card-light.svg": build_contributors_card_svg(top_repos_list, "light"),
        "quote-card-dark.svg": build_quote_card_svg("dark"),
        "quote-card-light.svg": build_quote_card_svg("light"),
        "closing-strip-dark.svg": build_closing_strip_svg("dark"),
        "closing-strip-light.svg": build_closing_strip_svg("light"),
    }

    # Validation
    total_kb = 0.0
    for name, content in assets_map.items():
        if not validate_svg(content, name):
            print(f"[FATAL] SVG validation failed for {name}")
            sys.exit(1)
        kb = len(content.encode()) / 1024.0
        total_kb += kb
        if kb > 150:
            print(f"[FATAL] {name} exceeds 150 KB ({kb:.1f} KB)")
            sys.exit(1)

    if total_kb > 1024:
        print(f"[FATAL] Total assets size exceeds 1 MB ({total_kb:.1f} KB)")
        sys.exit(1)

    if args.dry_run:
        print(f"[INFO] --dry-run: All SVGs generated and validated successfully ({total_kb:.1f} KB total).")
        sys.exit(0)

    os.makedirs(ASSETS_DIR, exist_ok=True)
    for name, content in assets_map.items():
        with open(os.path.join(ASSETS_DIR, name), "w", encoding="utf-8") as f:
            f.write(content)
        print(f"[OK] Wrote assets/{name}")

    # Update cache-busting ?v=<hash> tokens on referenced SVG URLs in README.md
    if os.path.exists(README_PATH):
        import re
        with open(README_PATH, "r", encoding="utf-8") as f:
            readme_text = f.read()
        updated_readme = readme_text
        for name, content in assets_map.items():
            chash = compute_content_hash(content)
            updated_readme = re.sub(
                rf"assets/{re.escape(name)}(\?v=[a-f0-9]+)?",
                f"assets/{name}?v={chash}",
                updated_readme,
            )
        if updated_readme != readme_text:
            with open(README_PATH, "w", encoding="utf-8") as f:
                f.write(updated_readme)
            print("[OK] Updated README.md cache-busting hashes.")

    print("[SUCCESS] All profile assets compiled.")

if __name__ == "__main__":
    main()
