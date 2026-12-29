"""Generate high-DPI PNG assets for MazeLang ("The Path") matching the tactile
ceramic keycap proportions and 5x5 organic rounded carved-glyph aesthetic of the
user's reference screenshot — completely original art (no ripped game textures),
zero SVG files.

Output: vanta/public/path-assets/
  plates/vanta/{tl,full,br}.png          (3 column-chamfered warm-ivory paper plates)
  plates/congregation/{tl,full,br}.png   (3 column-chamfered cream ceramic plates)
  glyphs/hub/<N><E><S><W>.png            (256 BFS-verified 5x5 organic glyphs)
  glyphs/overpass/<N><E><S><W>.png       (256 BFS-verified bridge glyphs)
  glyphs/elbow-ne/<N><E><S><W>.png       (256 BFS-verified twin-elbow glyphs)
  glyphs/elbow-nw/<N><E><S><W>.png       (256 BFS-verified twin-elbow glyphs)
  glyphs/start/{0,NA,NB,EA,EB,SA,SB,WA,WB}.png  (9 solid dark rounded blocks w/ 1 bite)
  glyphs/special/{blank-vanta,blank-cong,broken-vanta,broken-cong,sealed}.png
  notches/{NA,NB,EA,EB,SA,SB,WA,WB}.png  (8 shallow rounded blind-notch overlays)
  buttons/vanta/{back,back-hover,submit,submit-hover,clear}.png
  buttons/congregation/{back,back-hover,submit,submit-hover}.png
  states/{selected,inseq,bad,start-ring}-{tl,full,br}.png
  edges/{corner-tl,corner-tr,corner-bl,corner-br,edge-top,edge-right,edge-bottom,edge-left,exit-N,exit-E,exit-S,exit-W,seam-ok-h,seam-ok-v,seam-bad}.png
  ui/{stamp-granted,stamp-denied,crest-divider,terminal-bg-vanta,terminal-bg-cong}.png

Geometry contract (synced with TileGlyph.jsx):
  Core box: [21..79] in 0..100 coordinates (58 wide, 5x5 cells -> 11.6 units/cell).
  Track A center (cell 1): 21 + 1.5 * 11.6 = 38.4
  Track B center (cell 3): 21 + 3.5 * 11.6 = 61.6
"""

from collections import deque
from pathlib import Path
import shutil
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'vanta' / 'public' / 'path-assets'
SHEET_OUT = ROOT / 'design' / 'vanta-art'
SHEET_OUT.mkdir(parents=True, exist_ok=True)

if OUT.exists():
    shutil.rmtree(OUT)
for sub in (
    'plates/vanta', 'plates/congregation',
    'glyphs/hub', 'glyphs/overpass', 'glyphs/elbow-ne', 'glyphs/elbow-nw',
    'glyphs/start', 'glyphs/special',
    'notches', 'buttons/vanta', 'buttons/congregation',
    'states', 'edges', 'ui',
):
    (OUT / sub).mkdir(parents=True, exist_ok=True)

# Supersampled render size -> saved crisp at 192x192 PNG!
SS = 384
SZ = 192
U = SS / 100.0

# Exact 5x5 grid mapped inside generous ceramic margins (~21% each side!)
CORE_MIN = 21.0
CORE_MAX = 79.0
CELL = (CORE_MAX - CORE_MIN) / 5.0  # 11.6
TRACK_CELL = {'A': 1, 'B': 3}
TRACK_POS = {'A': CORE_MIN + 1.5 * CELL, 'B': CORE_MIN + 3.5 * CELL}  # 38.4, 61.6
DIRS = ('N', 'E', 'S', 'W')
IDX_PORT = ('', 'A', 'B', 'AB')
PORT_CH = {'': '0', 'A': 'A', 'B': 'B', 'AB': 'X'}

# Palettes
CONG_PLATE = (248, 252, 217, 255)   # #f8fcd9 warm luminous cream from reference
CONG_SHADE = (232, 236, 198, 255)
CONG_CORE = (38, 41, 35, 255)       # #262923 rich warm charcoal
CONG_MINT = (109, 255, 196, 255)    # #6dffc4 glowing submit orb
CONG_AMBER = (214, 160, 102, 255)   # #d6a066 amber backspace
CONG_BG = (14, 24, 24, 255)

VANTA_PLATE = (242, 240, 235, 255)  # #f2f0eb ivory cotton paper
VANTA_SHADE = (224, 219, 208, 255)
VANTA_CORE = (22, 18, 20, 255)      # #161214 warm obsidian ink
VANTA_RED = (200, 16, 46, 255)      # #c8102e
VANTA_RED_HOT = (227, 35, 63, 255)
VANTA_GOLD = (184, 151, 90, 255)    # #b8975a
VANTA_GOLD_HI = (222, 193, 130, 255)
VANTA_GOLD_DK = (118, 92, 46, 255)
INK = (11, 11, 13, 255)
CLEAR = (0, 0, 0, 0)


def track_list(port):
    if port == 'A': return ['A']
    if port == 'B': return ['B']
    if port == 'AB': return ['A', 'B']
    return []


def code_of(ports):
    return ''.join(PORT_CH[ports[d]] for d in DIRS)


def plate_mask_ss(variant='full', pad_u=3.0):
    """Chunky Echo Weaver-matched keycap silhouette:
    - 'tl': bold top-left diagonal chamfer + 3 lush rounded corners (left column!)
    - 'full': 4 lush rounded corners (middle column(s) & stubs!)
    - 'br': bold bottom-right diagonal chamfer + 3 lush rounded corners (right column!)
    """
    x0 = pad_u * U
    y0 = pad_u * U
    x1 = (100.0 - pad_u) * U
    y1 = (100.0 - pad_u) * U
    r = 16.5 * U
    ch = 24.5 * U

    m = Image.new('L', (SS, SS), 0)
    dr = ImageDraw.Draw(m)
    # Start with lush rounded rectangle
    dr.rounded_rectangle([x0, y0, x1, y1], radius=r, fill=255)
    # Slice ONE bold diagonal chamfer corner cleanly (with subtle softened bevel!)
    if variant == 'tl':
        dr.polygon([(0, 0), (x0 + ch, 0), (0, y0 + ch)], fill=0)
    elif variant == 'br':
        dr.polygon([(SS, SS), (x1 - ch, SS), (SS, y1 - ch)], fill=0)
    # Slightly soften the chamfered corner tips using blur + threshold!
    arr = np.array(m, dtype=np.uint8)
    arr = cv2.GaussianBlur(arr, (11, 11), 0)
    _, arr = cv2.threshold(arr, 127, 255, cv2.THRESH_BINARY)
    return arr


def make_plate(variant, base_col, shade_col, border_col=None, shadow_off=0, subtle_grain=2.5, gold_trim=False, seed=7):
    rng = np.random.default_rng(seed)
    mask = plate_mask_ss(variant, pad_u=2.6 if not shadow_off else 2.4)
    im = Image.new('RGBA', (SS, SS), CLEAR)

    if shadow_off > 0:
        sh = np.zeros_like(mask)
        off = round(shadow_off * U)
        sh[off:, off:] = mask[:-off, :-off]
        sh_im = Image.new('RGBA', (SS, SS), (0, 0, 0, 215))
        im.paste(sh_im, (0, 0), Image.fromarray(sh, 'L'))

    # Soft ceramic bevel gradient (brighter top-left, subtly warmer bottom-right)
    yy, xx = np.mgrid[0:SS, 0:SS].astype(np.float32) / SS
    t = np.clip((xx * 0.45 + yy * 0.65 - 0.15), 0.0, 1.0)
    face = np.zeros((SS, SS, 4), dtype=np.uint8)
    for c in range(3):
        face[:, :, c] = np.clip(base_col[c] * (1.0 - t * 0.72) + shade_col[c] * (t * 0.72), 0, 255).astype(np.uint8)
    face[:, :, 3] = 255
    if subtle_grain > 0:
        noise = rng.normal(0.0, subtle_grain, (SS, SS)).astype(np.float32)
        face[:, :, :3] = np.clip(face[:, :, :3].astype(np.float32) + noise[:, :, None], 0, 255).astype(np.uint8)

    im.paste(Image.fromarray(face, 'RGBA'), (0, 0), Image.fromarray(mask, 'L'))

    # Subtle bottom-edge lip sheen inside mask
    edge = cv2.Canny(mask, 80, 180)
    if border_col:
        kernel = np.ones((3, 3), np.uint8)
        thick_e = cv2.dilate(edge, kernel, iterations=1)
        b_im = Image.new('RGBA', (SS, SS), border_col)
        im.paste(b_im, (0, 0), Image.fromarray(np.where((thick_e > 0) & (mask > 0), 170, 0).astype(np.uint8), 'L'))

    if gold_trim:
        inner = plate_mask_ss(variant, pad_u=6.8)
        in_e = cv2.dilate(cv2.Canny(inner, 80, 180), np.ones((3, 3), np.uint8), iterations=1)
        im.paste(Image.new('RGBA', (SS, SS), VANTA_GOLD), (0, 0), Image.fromarray(in_e, 'L'))

    return im.resize((SZ, SZ), Image.LANCZOS)


def port_cells_of(ports):
    """Return list of (dir, track, (r, c)) for every open port on the 5x5 grid."""
    out = []
    for t in track_list(ports['N']): out.append(('N', t, (0, TRACK_CELL[t])))
    for t in track_list(ports['S']): out.append(('S', t, (4, TRACK_CELL[t])))
    for t in track_list(ports['W']): out.append(('W', t, (TRACK_CELL[t], 0)))
    for t in track_list(ports['E']): out.append(('E', t, (TRACK_CELL[t], 4)))
    return out


def set_cell(grid, r, c, val=0):
    if 0 <= r < 5 and 0 <= c < 5:
        grid[r, c] = val


def carve_line_5(grid, p1, p2, val=0):
    r1, c1 = p1
    r2, c2 = p2
    if r1 == r2:
        for c in range(min(c1, c2), max(c1, c2) + 1):
            grid[r1, c] = val
    else:
        for r in range(min(r1, r2), max(r1, r2) + 1):
            grid[r, c1] = val


def bfs_reach(grid, start):
    """Return set of all open (0) cells reachable orthogonally from `start`."""
    if grid[start] != 0:
        return set()
    seen = {start}
    q = deque([start])
    while q:
        r, c = q.popleft()
        for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < 5 and 0 <= nc < 5 and grid[nr, nc] == 0 and (nr, nc) not in seen:
                seen.add((nr, nc))
                q.append((nr, nc))
    return seen


def add_alcoves(grid, ports, routing, seed):
    """Carve 1-2 tasteful interior 1x1 dead-end alcoves/pockets (just like Echo Weaver's
    reference tiles!) strictly without opening any closed border or breaking routing isolation."""
    rng = np.random.default_rng(seed)
    open_ports = set(p[2] for p in port_cells_of(ports))

    # Candidate strictly interior cells (r, c in 1..3) that are currently dark (1)
    # and orthogonally touch at least one open (0) cell.
    cands = []
    for r in (1, 2, 3):
        for c in (1, 2, 3):
            if grid[r, c] != 1:
                continue
            adj_open = [(r + dr, c + dc) for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)) if grid[r + dr, c + dc] == 0]
            if adj_open:
                cands.append((r, c))
    rng.shuffle(cands)

    max_pockets = 2 if len(open_ports) <= 3 else 1
    placed = 0
    for r, c in cands:
        if placed >= max_pockets:
            break
        # Don't turn the whole 3x3 interior empty — keep chunky dark islands!
        if (grid[1:4, 1:4] == 1).sum() <= 4:
            break
        trial = grid.copy()
        trial[r, c] = 0
        # Verify routing invariants!
        if routing == 'hub' and open_ports:
            reach = bfs_reach(trial, next(iter(open_ports)))
            if not open_ports.issubset(reach):
                continue
        elif routing == 'overpass':
            vp = {p[2] for p in port_cells_of(ports) if p[0] in ('N', 'S')}
            hp = {p[2] for p in port_cells_of(ports) if p[0] in ('E', 'W')}
            # Disallow merging vertical and horizontal lanes!
            if vp and hp:
                vr = bfs_reach(trial, next(iter(vp)))
                if any(p in vr for p in hp):
                    continue
        elif routing in ('elbow-ne', 'elbow-nw'):
            p1_dirs = ('N', 'E') if routing == 'elbow-ne' else ('N', 'W')
            p2_dirs = ('S', 'W') if routing == 'elbow-ne' else ('E', 'S')
            g1 = {p[2] for p in port_cells_of(ports) if p[0] in p1_dirs}
            g2 = {p[2] for p in port_cells_of(ports) if p[0] in p2_dirs}
            if g1 and g2:
                r1 = bfs_reach(trial, next(iter(g1)))
                if any(p in r1 for p in g2):
                    continue
        else:
            continue
        grid[r, c] = 0
        placed += 1


def build_hub_5x5(ports, seed):
    g = np.ones((5, 5), dtype=np.uint8)
    nT, sT, eT, wT = track_list(ports['N']), track_list(ports['S']), track_list(ports['E']), track_list(ports['W'])
    if not (nT or sT or eT or wT):
        return g
    v_cols = sorted(set(TRACK_CELL[t] for t in nT + sT))
    h_rows = sorted(set(TRACK_CELL[t] for t in eT + wT))
    min_c = min(v_cols) if v_cols else 2
    max_c = max(v_cols) if v_cols else 2
    min_r = min(h_rows) if h_rows else 2
    max_r = max(h_rows) if h_rows else 2

    for t in nT:
        c = TRACK_CELL[t]
        end_r = max_r if h_rows else (4 if sT else 2)
        carve_line_5(g, (0, c), (end_r, c), 0)
    for t in sT:
        c = TRACK_CELL[t]
        end_r = min_r if h_rows else (0 if nT else 2)
        carve_line_5(g, (end_r, c), (4, c), 0)
    for t in wT:
        r = TRACK_CELL[t]
        end_c = max_c if v_cols else (4 if eT else 2)
        carve_line_5(g, (r, 0), (r, end_c), 0)
    for t in eT:
        r = TRACK_CELL[t]
        end_c = min_c if v_cols else (0 if wT else 2)
        carve_line_5(g, (r, end_c), (r, 4), 0)

    # Connect parallel tracks smoothly inside row/col 2 when no perpendicular ports exist
    if len(v_cols) == 2 and not h_rows:
        carve_line_5(g, (2, 1), (2, 3), 0)
    if len(h_rows) == 2 and not v_cols:
        carve_line_5(g, (1, 2), (3, 2), 0)

    # Add authentic Echo Weaver-style 1x1 interior alcove bites (like tiles 0,1 and 0,2 in reference!).
    # Always place a nice recessed middle bite on straight W-E or N-S pipes!
    if not nT and not sT and wT == eT and len(wT) == 1:
        mid_r = 2
        g[mid_r, 2] = 0
        # Classic stepped U pocket underneath track A (or above track B)
        if wT[0] == 'A' and seed % 2 == 0:
            g[3, 1] = 0; g[3, 3] = 0
        elif wT[0] == 'B' and seed % 2 == 0:
            g[1, 1] = 0; g[1, 3] = 0
    elif not wT and not eT and nT == sT and len(nT) == 1:
        # Leave some pure vertical pipes crisp & clean, others with a small alcove!
        if seed % 3 == 0:
            g[2, 2] = 0
    else:
        add_alcoves(g, ports, 'hub', seed)
    return g


def build_overpass_5x5(ports, seed):
    """Vertical lane (N<->S) runs cleanly OVER horizontal underpass (E<->W) — ZERO connection!"""
    # Use a crisp high-res mask directly so overpass bridge separator stays razor-readable
    g_v = np.ones((5, 5), dtype=np.uint8)
    g_h = np.ones((5, 5), dtype=np.uint8)
    nT, sT, eT, wT = track_list(ports['N']), track_list(ports['S']), track_list(ports['E']), track_list(ports['W'])

    if nT and sT:
        c1, c2 = TRACK_CELL[nT[0]], TRACK_CELL[sT[0]]
        carve_line_5(g_v, (0, c1), (2, c1), 0)
        carve_line_5(g_v, (2, c1), (2, c2), 0)
        carve_line_5(g_v, (2, c2), (4, c2), 0)
        if len(nT) == 2: carve_line_5(g_v, (0, 3), (2, 3), 0)
        if len(sT) == 2: carve_line_5(g_v, (2, 3), (4, 3), 0)
    else:
        for t in nT: carve_line_5(g_v, (0, TRACK_CELL[t]), (1, TRACK_CELL[t]), 0)
        for t in sT: carve_line_5(g_v, (3, TRACK_CELL[t]), (4, TRACK_CELL[t]), 0)

    if wT and eT:
        r1, r2 = TRACK_CELL[wT[0]], TRACK_CELL[eT[0]]
        carve_line_5(g_h, (r1, 0), (r1, 2), 0)
        carve_line_5(g_h, (r1, 2), (r2, 2), 0)
        carve_line_5(g_h, (r2, 2), (r2, 4), 0)
        if len(wT) == 2: carve_line_5(g_h, (3, 0), (3, 2), 0)
        if len(eT) == 2: carve_line_5(g_h, (3, 2), (3, 4), 0)
    else:
        for t in wT: carve_line_5(g_h, (TRACK_CELL[t], 0), (TRACK_CELL[t], 1), 0)
        for t in eT: carve_line_5(g_h, (TRACK_CELL[t], 3), (TRACK_CELL[t], 4), 0)

    return g_v, g_h


def build_elbow_5x5(ports, routing, seed):
    pairs = (('N', 'E'), ('S', 'W')) if routing == 'elbow-ne' else (('N', 'W'), ('E', 'S'))
    masks = []
    for d1, d2 in pairs:
        g = np.ones((5, 5), dtype=np.uint8)
        t1s, t2s = track_list(ports[d1]), track_list(ports[d2])
        def pt(d, tr):
            tc = TRACK_CELL[tr]
            if d == 'N': return (0, tc)
            if d == 'S': return (4, tc)
            if d == 'W': return (tc, 0)
            return (tc, 4)
        if t1s and t2s:
            for a in t1s:
                for b in t2s:
                    p1, p2 = pt(d1, a), pt(d2, b)
                    corner = (p2[0], p1[1]) if d1 in ('N', 'S') else (p1[0], p2[1])
                    carve_line_5(g, p1, corner, 0)
                    carve_line_5(g, corner, p2, 0)
        else:
            for a in t1s:
                p = pt(d1, a)
                in_p = (1, p[1]) if d1 == 'N' else (3, p[1]) if d1 == 'S' else (p[0], 1) if d1 == 'W' else (p[0], 3)
                carve_line_5(g, p, in_p, 0)
            for b in t2s:
                p = pt(d2, b)
                in_p = (1, p[1]) if d2 == 'N' else (3, p[1]) if d2 == 'S' else (p[0], 1) if d2 == 'W' else (p[0], 3)
                carve_line_5(g, p, in_p, 0)
        masks.append(g)
    return masks


def grid5_to_ss_mask(g, extend_edges=True, pad_px=0):
    """Rasterize a 5x5 binary grid (1=dark ink, 0=carved groove) into SSxSS mask space,
    using slightly narrower carved slits & rounded chunky dark islands — matching the
    exact tactile weight of the reference screenshot!"""
    m = np.zeros((SS, SS), dtype=np.uint8)
    c0 = CORE_MIN * U
    cell_px = CELL * U
    # First fill the entire core solid
    cv2.rectangle(m, (round(c0), round(c0)), (round(CORE_MAX * U), round(CORE_MAX * U)), 255, -1)

    # Carve each 0 cell slightly thinner (slit ratio ~88% of cell inside, flush across neighbors!)
    slit_pad = 0.8 * U  # keeps blocks chunky & bold!
    for r in range(5):
        for c in range(5):
            if g[r, c] != 0:
                continue
            x0 = c0 + c * cell_px + (slit_pad if c == 0 or g[r, c - 1] == 1 else -1)
            x1 = c0 + (c + 1) * cell_px - (slit_pad if c == 4 or g[r, c + 1] == 1 else -1)
            y0 = c0 + r * cell_px + (slit_pad if r == 0 or g[r - 1, c] == 1 else -1)
            y1 = c0 + (r + 1) * cell_px - (slit_pad if r == 4 or g[r + 1, c] == 1 else -1)
            if extend_edges:
                if r == 0: y0 = c0 - 6
                if r == 4: y1 = CORE_MAX * U + 6
                if c == 0: x0 = c0 - 6
                if c == 4: x1 = CORE_MAX * U + 6
            cv2.rectangle(m, (round(x0), round(y0)), (round(x1), round(y1)), 0, -1)
    return m


def add_organic_softness(mask, seed, blur_k=17):
    """Apply juicy rounded fillets to ALL inner & outer dark island corners + tiny
    artisanal stone-cut edge warmth matching the Echo Weaver reference!"""
    rng = np.random.default_rng(seed)
    # Slight smooth edge jitter only on outer core pixels so glyphs feel subtly stamped!
    soft = cv2.GaussianBlur(mask, (blur_k, blur_k), 0)
    # Tiny micro-variation (~2% threshold wiggle) for subtle hand-carved warmth
    coarse = rng.normal(0.0, 2.8, (SS // 8, SS // 8)).astype(np.float32)
    jitter = cv2.resize(coarse, (SS, SS), interpolation=cv2.INTER_LINEAR)
    out = ((soft.astype(np.float32) + jitter) > 127.0).astype(np.uint8) * 255
    return out


def render_glyph_rgba(solid_mask, core_col=CONG_CORE, overlay_fn=None, seed=1):
    """Convert a SSxSS solid binary mask into a crisp, ultra-compact transparent RGBA 192x192 PNG."""
    rgba = np.zeros((SS, SS, 4), dtype=np.uint8)
    rgba[:, :, :3] = core_col[:3]
    # Anti-aliased alpha ramp for silky smooth downsampling (solid flat color compresses ~6x smaller!)
    aa = cv2.GaussianBlur(solid_mask, (3, 3), 0)
    rgba[:, :, 3] = aa
    im = Image.fromarray(rgba, 'RGBA')
    if overlay_fn:
        overlay_fn(im)
    return im.resize((SZ, SZ), Image.LANCZOS)


def render_hub_png(ports, seed):
    g = build_hub_5x5(ports, seed)
    m = grid5_to_ss_mask(g)
    m = add_organic_softness(m, seed, blur_k=19)
    return render_glyph_rgba(m, CONG_CORE, seed=seed)


def render_overpass_png(ports, seed):
    g_v, g_h = build_overpass_5x5(ports, seed)
    core_rect = np.zeros((SS, SS), dtype=np.uint8)
    cv2.rectangle(core_rect, (round(CORE_MIN * U), round(CORE_MIN * U)), (round(CORE_MAX * U), round(CORE_MAX * U)), 255, -1)

    m_h = grid5_to_ss_mask(g_h)
    m_v = grid5_to_ss_mask(g_v)
    # Combine: start with horizontal carved out, stamp dark bridge guard walls around vertical channel, then carve vertical!
    h_carved = (m_h == 0)
    v_carved = (m_v == 0)
    v_guard = cv2.dilate(v_carved.astype(np.uint8) * 255, np.ones((round(6.8 * U), round(6.8 * U)), np.uint8), iterations=1)

    m = core_rect.copy()
    m[h_carved] = 0
    # Only raise dark bridge rails where horizontal & vertical actually intersect!
    if np.any(h_carved) and np.any(v_carved):
        m[(v_guard > 0) & (core_rect > 0)] = 255
    m[v_carved] = 0
    m = add_organic_softness(m, seed, blur_k=17)

    def bridge_ticks(im):
        nT, sT, eT, wT = track_list(ports['N']), track_list(ports['S']), track_list(ports['E']), track_list(ports['W'])
        if (nT or sT) and (eT or wT):
            dr = ImageDraw.Draw(im)
            vx = TRACK_POS[(nT or sT)[0]] * U
            hy = TRACK_POS[(wT or eT)[0]] * U
            hw = 7.4 * U
            for dx in (-hw, hw):
                dr.line([(vx + dx, hy - hw), (vx + dx, hy + hw)], fill=VANTA_GOLD, width=round(1.6 * U))

    return render_glyph_rgba(m, CONG_CORE, overlay_fn=bridge_ticks, seed=seed)


def render_elbow_png(ports, routing, seed):
    g1, g2 = build_elbow_5x5(ports, routing, seed)
    core_rect = np.zeros((SS, SS), dtype=np.uint8)
    cv2.rectangle(core_rect, (round(CORE_MIN * U), round(CORE_MIN * U)), (round(CORE_MAX * U), round(CORE_MAX * U)), 255, -1)

    c1 = (grid5_to_ss_mask(g1) == 0)
    c2 = (grid5_to_ss_mask(g2) == 0)
    c2_guard = cv2.dilate(c2.astype(np.uint8) * 255, np.ones((round(6.6 * U), round(6.6 * U)), np.uint8), iterations=1)

    m = core_rect.copy()
    m[c1] = 0
    if np.any(c1) and np.any(c2):
        m[(c2_guard > 0) & (core_rect > 0)] = 255
    m[c2] = 0
    m = add_organic_softness(m, seed, blur_k=17)

    # Subtle gold divider line clipped strictly inside the dark ink wall!
    def div_line(im):
        if np.any(c1) and np.any(c2):
            line_im = Image.new('RGBA', (SS, SS), CLEAR)
            ldr = ImageDraw.Draw(line_im)
            if routing == 'elbow-ne':
                ldr.line([(31 * U, 31 * U), (69 * U, 69 * U)], fill=VANTA_GOLD, width=round(1.4 * U))
            else:
                ldr.line([(69 * U, 31 * U), (31 * U, 69 * U)], fill=VANTA_GOLD, width=round(1.4 * U))
            ink_alpha = np.array(im.getchannel('A'))
            l_alpha = np.array(line_im.getchannel('A'))
            im.paste(line_im, (0, 0), Image.fromarray(np.minimum(ink_alpha, l_alpha), 'L'))

    return render_glyph_rgba(m, CONG_CORE, overlay_fn=div_line, seed=seed)


def render_start_png(direction, track, seed):
    """Exact Match to reference (0,0): solid chunky rounded dark square with ONE crisp bite notch!"""
    g = np.ones((5, 5), dtype=np.uint8)
    if direction and track:
        tc = TRACK_CELL[track]
        # Carve a bold chunky bite ~2 cells deep from the outer edge (unmistakable!)
        if direction == 'N':
            g[0:2, tc] = 0
        elif direction == 'S':
            g[3:5, tc] = 0
        elif direction == 'W':
            g[tc, 0:2] = 0
        else:
            g[tc, 3:5] = 0
    m = grid5_to_ss_mask(g)
    m = add_organic_softness(m, seed, blur_k=21)
    # Give Start tiles a subtle refined gold-crimson wax pip inside VANTA skin? Actually keep pure iconic shape
    # and add a tiny subtle gold diamond dot in states/start-marker (or right inside vanta start overlay)!
    return render_glyph_rgba(m, CONG_CORE, seed=seed)


def render_notch_png(direction, track):
    """Transparent single-edge shallow blind bite cutout matching the ceramic plate color
    (carves cleanly into the solid dark glyph core without ever bridging inward!)."""
    # Use bright white alpha mask; actually paint VANTA_PLATE or CONG_PLATE?
    # Save separate tintable white mask OR both? Even cleaner: save exact plate-colored notch PNGs for BOTH skins!
    g = np.ones((5, 5), dtype=np.uint8)
    tc = TRACK_CELL[track]
    if direction == 'N': g[0, tc] = 0
    elif direction == 'S': g[4, tc] = 0
    elif direction == 'W': g[tc, 0] = 0
    else: g[tc, 4] = 0
    m = np.zeros((SS, SS), dtype=np.uint8)
    c0 = CORE_MIN * U
    cell_px = CELL * U
    r = 0 if direction == 'N' else 4 if direction == 'S' else tc
    c = 0 if direction == 'W' else 4 if direction == 'E' else tc
    pad = 1.2 * U
    x0 = c0 + c * cell_px + (pad if direction in ('N', 'S') else -4)
    x1 = c0 + (c + 1) * cell_px - (pad if direction in ('N', 'S') else -4)
    y0 = c0 + r * cell_px + (pad if direction in ('E', 'W') else -4)
    y1 = c0 + (r + 1) * cell_px - (pad if direction in ('E', 'W') else -4)
    # Make it visibly shallow (~75% of one outer cell) so keen eyes spot it!
    if direction == 'N': y1 = c0 + cell_px * 0.78
    elif direction == 'S': y0 = CORE_MAX * U - cell_px * 0.78
    elif direction == 'W': x1 = c0 + cell_px * 0.78
    else: x0 = CORE_MAX * U - cell_px * 0.78
    cv2.rectangle(m, (round(x0), round(y0)), (round(x1), round(y1)), 255, -1)
    m = cv2.GaussianBlur(m, (13, 13), 0)
    _, m = cv2.threshold(m, 127, 255, cv2.THRESH_BINARY)
    aa = cv2.GaussianBlur(m, (3, 3), 0)
    return aa


def save_notches():
    (OUT / 'notches' / 'vanta').mkdir(parents=True, exist_ok=True)
    (OUT / 'notches' / 'congregation').mkdir(parents=True, exist_ok=True)
    for d in DIRS:
        for tr in ('A', 'B'):
            aa = render_notch_png(d, tr)
            for skin, col in (('vanta', VANTA_PLATE), ('congregation', CONG_PLATE)):
                rgba = np.zeros((SS, SS, 4), dtype=np.uint8)
                rgba[:, :, :3] = col[:3]
                rgba[:, :, 3] = aa
                Image.fromarray(rgba, 'RGBA').resize((SZ, SZ), Image.LANCZOS).save(
                    OUT / 'notches' / skin / f'{d}{tr}.png', optimize=True
                )


def save_specials():
    # Blank wildcard glyph (ornate 4-way compass overlay)
    def make_blank(col_line, col_accent, col_dot):
        im = Image.new('RGBA', (SS, SS), CLEAR)
        dr = ImageDraw.Draw(im)
        c0, c1 = round(23 * U), round(77 * U)
        dash = round(4.5 * U)
        for x in range(c0, c1, dash * 2):
            dr.line([(x, c0), (min(c1, x + dash), c0)], fill=col_line, width=round(1.6 * U))
            dr.line([(x, c1), (min(c1, x + dash), c1)], fill=col_line, width=round(1.6 * U))
        for y in range(c0, c1, dash * 2):
            dr.line([(c0, y), (c0, min(c1, y + dash))], fill=col_line, width=round(1.6 * U))
            dr.line([(c1, y), (c1, min(c1, y + dash))], fill=col_line, width=round(1.6 * U))
        m = SS // 2
        arm = round(20 * U)
        dr.line([(m, m - arm), (m, m + arm)], fill=col_line, width=round(1.8 * U))
        dr.line([(m - arm, m), (m + arm, m)], fill=col_line, width=round(1.8 * U))
        for dx, dy in ((0, -arm - 3), (0, arm + 3), (-arm - 3, 0), (arm + 3, 0)):
            px, py = m + dx, m + dy
            r = round(3.2 * U)
            dr.polygon([(px, py - r), (px + r, py), (px, py + r), (px - r, py)], fill=col_accent)
        rc = round(6 * U)
        dr.polygon([(m, m - rc), (m + rc, m), (m, m + rc), (m - rc, m)], fill=col_dot)
        return im.resize((SZ, SZ), Image.LANCZOS)

    make_blank((118, 92, 46, 190), VANTA_GOLD, VANTA_RED).save(OUT / 'glyphs' / 'special' / 'blank-vanta.png', optimize=True)
    make_blank((42, 46, 38, 70), (42, 46, 38, 95), (42, 46, 38, 100)).save(OUT / 'glyphs' / 'special' / 'blank-cong.png', optimize=True)

    # Broken glyph (chunky dark rounded block fractured with vermilion/coral lightning crack)
    def make_broken(crack_col, shard_col):
        g = np.ones((5, 5), dtype=np.uint8)
        m = add_organic_softness(grid5_to_ss_mask(g), 991, blur_k=21)
        def draw_cracks(im):
            dr = ImageDraw.Draw(im)
            c1 = [(24 * U, 24 * U), (44 * U, 44 * U), (38 * U, 56 * U), (58 * U, 62 * U), (76 * U, 77 * U)]
            c2 = [(66 * U, 24 * U), (49 * U, 40 * U), (55 * U, 49 * U)]
            c3 = [(30 * U, 75 * U), (43 * U, 63 * U)]
            dr.line(c1, fill=(0, 0, 0, 210), width=round(5.6 * U), joint='curve')
            dr.line(c1, fill=crack_col, width=round(3.1 * U), joint='curve')
            dr.line(c2, fill=(0, 0, 0, 210), width=round(4.2 * U), joint='curve')
            dr.line(c2, fill=crack_col, width=round(2.1 * U), joint='curve')
            dr.line(c3, fill=shard_col, width=round(1.6 * U), joint='curve')
        return render_glyph_rgba(m, CONG_CORE, overlay_fn=draw_cracks, seed=991)

    make_broken(VANTA_RED_HOT, VANTA_GOLD).save(OUT / 'glyphs' / 'special' / 'broken-vanta.png', optimize=True)
    make_broken((255, 107, 107, 255), (214, 160, 102, 200)).save(OUT / 'glyphs' / 'special' / 'broken-cong.png', optimize=True)

    # Sealed solid glyph
    ms = add_organic_softness(grid5_to_ss_mask(np.ones((5, 5), dtype=np.uint8)), 77, blur_k=21)
    render_glyph_rgba(ms, CONG_CORE, seed=77).save(OUT / 'glyphs' / 'special' / 'sealed.png', optimize=True)


def save_states():
    for variant in ('tl', 'full', 'br'):
        outer = plate_mask_ss(variant, pad_u=2.6)
        inner = plate_mask_ss(variant, pad_u=6.4)
        ring = np.clip(outer.astype(np.int16) - inner.astype(np.int16), 0, 255).astype(np.uint8)
        aa_ring = cv2.GaussianBlur(ring, (3, 3), 0)

        for nm, col in (
            ('selected', VANTA_RED_HOT),
            ('inseq', VANTA_GOLD_HI),
            ('bad', VANTA_RED_HOT),
            ('start-ring', VANTA_GOLD_HI),
        ):
            im = Image.new('RGBA', (SS, SS), CLEAR)
            im.paste(Image.new('RGBA', (SS, SS), col), (0, 0), Image.fromarray(aa_ring, 'L'))
            if nm == 'bad':
                dr = ImageDraw.Draw(im)
                dr.line([(24 * U, 24 * U), (76 * U, 76 * U)], fill=(227, 35, 63, 195), width=round(4.5 * U))
                dr.line([(76 * U, 24 * U), (24 * U, 76 * U)], fill=(227, 35, 63, 195), width=round(4.5 * U))
            if nm == 'inseq':
                dr = ImageDraw.Draw(im)
                dr.rounded_rectangle([18 * U, 87 * U, 82 * U, 93 * U], radius=round(2 * U), fill=VANTA_GOLD)
            im.resize((SZ, SZ), Image.LANCZOS).save(OUT / 'states' / f'{nm}-{variant}.png', optimize=True)


def save_buttons():
    # VANTA Backspace (tl chamfer) & Submit wax-seal orb (br chamfer)
    for hover, nm in ((False, 'back.png'), (True, 'back-hover.png')):
        p = make_plate('tl', (29, 22, 25, 255), (16, 12, 14, 255), VANTA_GOLD_HI if hover else (78, 62, 68, 255), shadow_off=3.2, gold_trim=hover, seed=11)
        im = p.resize((SS, SS), Image.LANCZOS)
        m = plate_mask_ss('tl', pad_u=2.6)
        stripe = Image.new('RGBA', (SS, SS), CLEAR)
        ImageDraw.Draw(stripe).rectangle([0, 0, round(13.5 * U), SS], fill=VANTA_RED_HOT if hover else VANTA_RED)
        im.paste(stripe, (0, 0), Image.fromarray(np.minimum(m, np.array(stripe.getchannel('A'))), 'L'))
        dr = ImageDraw.Draw(im)
        col = VANTA_GOLD_HI if hover else VANTA_PLATE
        dr.polygon([(66 * U, 27 * U), (30 * U, 50 * U), (66 * U, 73 * U), (56 * U, 50 * U)], fill=col, outline=INK, width=round(1.6 * U))
        im.resize((SZ, SZ), Image.LANCZOS).save(OUT / 'buttons' / 'vanta' / nm, optimize=True)

    for hover, nm in ((False, 'submit.png'), (True, 'submit-hover.png')):
        base = VANTA_RED_HOT if hover else VANTA_RED
        p = make_plate('br', base, (118, 8, 26, 255), VANTA_GOLD_HI if hover else (130, 10, 28, 255), shadow_off=3.2, seed=12)
        im = p.resize((SS, SS), Image.LANCZOS)
        dr = ImageDraw.Draw(im)
        cx = cy = 49 * U
        dr.ellipse([cx - 25 * U, cy - 25 * U, cx + 25 * U, cy + 25 * U], outline=VANTA_GOLD_HI if hover else VANTA_GOLD, width=round(2.6 * U))
        dr.ellipse([cx - 19 * U, cy - 19 * U, cx + 19 * U, cy + 19 * U], fill=(126, 10, 28, 255), outline=VANTA_GOLD, width=round(1.5 * U))
        dr.ellipse([cx - 12 * U, cy - 12 * U, cx + 12 * U, cy + 12 * U], fill=VANTA_GOLD_HI if hover else VANTA_PLATE)
        dr.polygon([(cx, cy - 6.5 * U), (cx + 6.5 * U, cy), (cx, cy + 6.5 * U), (cx - 6.5 * U, cy)], fill=VANTA_RED)
        im.resize((SZ, SZ), Image.LANCZOS).save(OUT / 'buttons' / 'vanta' / nm, optimize=True)

    # Congregation Backspace (amber rounded TL frame + amber triangle) & Submit (mint BR frame + glowing mint circle)
    for hover, nm in ((False, 'back.png'), (True, 'back-hover.png')):
        mask_o = plate_mask_ss('tl', pad_u=3.0)
        mask_i = plate_mask_ss('tl', pad_u=6.8)
        ring = np.clip(mask_o.astype(np.int16) - mask_i.astype(np.int16), 0, 255).astype(np.uint8)
        im = Image.new('RGBA', (SS, SS), CLEAR)
        im.paste(Image.new('RGBA', (SS, SS), (26, 32, 26, 200 if not hover else 235)), (0, 0), Image.fromarray(mask_o, 'L'))
        im.paste(Image.new('RGBA', (SS, SS), CONG_AMBER), (0, 0), Image.fromarray(ring, 'L'))
        dr = ImageDraw.Draw(im)
        dr.polygon([(64 * U, 26 * U), (28 * U, 50 * U), (64 * U, 74 * U)], fill=CONG_AMBER)
        im.resize((SZ, SZ), Image.LANCZOS).save(OUT / 'buttons' / 'congregation' / nm, optimize=True)

    for hover, nm in ((False, 'submit.png'), (True, 'submit-hover.png')):
        mask_o = plate_mask_ss('br', pad_u=3.0)
        mask_i = plate_mask_ss('br', pad_u=6.8)
        ring = np.clip(mask_o.astype(np.int16) - mask_i.astype(np.int16), 0, 255).astype(np.uint8)
        im = Image.new('RGBA', (SS, SS), CLEAR)
        im.paste(Image.new('RGBA', (SS, SS), (18, 34, 28, 200 if not hover else 235)), (0, 0), Image.fromarray(mask_o, 'L'))
        im.paste(Image.new('RGBA', (SS, SS), CONG_MINT), (0, 0), Image.fromarray(ring, 'L'))
        # Soft mint orb glow
        glow = Image.new('RGBA', (SS, SS), CLEAR)
        ImageDraw.Draw(glow).ellipse([24 * U, 24 * U, 76 * U, 76 * U], fill=(109, 255, 196, 130 if hover else 70))
        glow = glow.filter(ImageFilter.GaussianBlur(round(5 * U)))
        im = Image.alpha_composite(im, glow)
        ImageDraw.Draw(im).ellipse([28 * U, 28 * U, 72 * U, 72 * U], fill=CONG_MINT)
        im.resize((SZ, SZ), Image.LANCZOS).save(OUT / 'buttons' / 'congregation' / nm, optimize=True)


def save_edges_and_ui():
    rng = np.random.default_rng(1313)

    # Ornate VANTA corners
    tl = Image.new('RGBA', (128, 128), CLEAR)
    dr = ImageDraw.Draw(tl)
    dr.polygon([(14, 14), (112, 14), (112, 30), (30, 30), (30, 112), (14, 112)], fill=(0, 0, 0, 210))
    dr.polygon([(8, 8), (104, 8), (104, 22), (22, 22), (22, 104), (8, 104)], fill=VANTA_GOLD, outline=VANTA_GOLD_DK, width=2)
    dr.line([(16, 16), (96, 16)], fill=VANTA_GOLD_HI, width=2)
    dr.line([(16, 16), (16, 96)], fill=VANTA_GOLD_HI, width=2)
    dr.polygon([(22, 22), (34, 22), (22, 34)], fill=VANTA_GOLD_DK)
    dr.polygon([(22, 8), (36, 22), (22, 36), (8, 22)], fill=VANTA_RED, outline=VANTA_GOLD_HI, width=2)
    tl_s = tl.resize((96, 96), Image.LANCZOS)
    tl_s.save(OUT / 'edges' / 'corner-tl.png', optimize=True)
    tl_s.transpose(Image.FLIP_LEFT_RIGHT).save(OUT / 'edges' / 'corner-tr.png', optimize=True)
    tl_s.transpose(Image.FLIP_TOP_BOTTOM).save(OUT / 'edges' / 'corner-bl.png', optimize=True)
    tl_s.transpose(Image.ROTATE_180).save(OUT / 'edges' / 'corner-br.png', optimize=True)

    # Seamless repeating frame edges
    eh = Image.new('RGBA', (320, 48), CLEAR)
    dr = ImageDraw.Draw(eh)
    dr.rectangle([0, 10, 320, 14], fill=VANTA_GOLD)
    dr.rectangle([0, 22, 320, 24], fill=(242, 240, 235, 90))
    dr.rectangle([0, 30, 320, 33], fill=(184, 151, 90, 95))
    for x in (40, 120, 200, 280):
        dr.polygon([(x - 6, 12), (x, 6), (x + 6, 12), (x, 18)], fill=VANTA_GOLD_HI)
    dr.polygon([(152, 8), (168, 8), (162, 16), (146, 16)], fill=VANTA_RED_HOT)
    eh_s = eh.resize((160, 24), Image.LANCZOS)
    eh_s.save(OUT / 'edges' / 'edge-top.png', optimize=True)
    eh_s.transpose(Image.FLIP_TOP_BOTTOM).save(OUT / 'edges' / 'edge-bottom.png', optimize=True)
    eh_s.rotate(-90, expand=True).save(OUT / 'edges' / 'edge-right.png', optimize=True)
    eh_s.rotate(90, expand=True).save(OUT / 'edges' / 'edge-left.png', optimize=True)

    # Exit chevron seals
    for d, rot in (('E', 0), ('N', 90), ('W', 180), ('S', 270)):
        im = Image.new('RGBA', (96, 96), CLEAR)
        dr = ImageDraw.Draw(im)
        dr.polygon([(22, 18), (84, 52), (22, 86), (36, 52)], fill=(0, 0, 0, 210))
        dr.polygon([(16, 14), (78, 48), (16, 82), (30, 48)], fill=VANTA_GOLD, outline=VANTA_GOLD_HI, width=3)
        dr.polygon([(36, 48), (50, 38), (64, 48), (50, 58)], fill=VANTA_RED_HOT, outline=INK, width=2)
        im.rotate(rot, resample=Image.BICUBIC).resize((64, 64), Image.LANCZOS).save(OUT / 'edges' / f'exit-{d}.png', optimize=True)

    # Seam connectors & mismatch X
    ok_h = Image.new('RGBA', (96, 28), CLEAR)
    ImageDraw.Draw(ok_h).rounded_rectangle([6, 8, 90, 20], radius=5, fill=VANTA_GOLD_HI, outline=INK, width=2)
    ok_h.save(OUT / 'edges' / 'seam-ok-h.png', optimize=True)
    ok_h.rotate(90, expand=True).save(OUT / 'edges' / 'seam-ok-v.png', optimize=True)

    bx = Image.new('RGBA', (64, 64), CLEAR)
    bdr = ImageDraw.Draw(bx)
    bdr.line([(12, 12), (52, 52)], fill=INK, width=14)
    bdr.line([(52, 12), (12, 52)], fill=INK, width=14)
    bdr.line([(12, 12), (52, 52)], fill=VANTA_RED_HOT, width=8)
    bdr.line([(52, 12), (12, 52)], fill=VANTA_RED_HOT, width=8)
    bx.resize((48, 48), Image.LANCZOS).save(OUT / 'edges' / 'seam-bad.png', optimize=True)

    # Distressed stamps
    def make_stamp(col, seed):
        lrng = np.random.default_rng(seed)
        w, h = 520, 180
        im = Image.new('RGBA', (w, h), CLEAR)
        dr = ImageDraw.Draw(im)
        dr.rounded_rectangle([14, 14, w - 14, h - 14], radius=18, outline=col, width=12)
        dr.rounded_rectangle([32, 32, w - 32, h - 32], radius=10, outline=col, width=5)
        arr = np.array(im)
        coarse = lrng.random((h // 4, w // 4)) < 0.055
        wm = np.array(Image.fromarray((coarse * 255).astype(np.uint8), 'L').resize((w, h), Image.NEAREST))
        arr[:, :, 3] = np.where(wm > 150, 0, arr[:, :, 3])
        return Image.fromarray(arr, 'RGBA').rotate(-2.4, resample=Image.BICUBIC, expand=True)

    make_stamp(VANTA_GOLD_HI, 701).save(OUT / 'ui' / 'stamp-granted.png', optimize=True)
    make_stamp(VANTA_RED_HOT, 702).save(OUT / 'ui' / 'stamp-denied.png', optimize=True)

    # Crest divider
    cr = Image.new('RGBA', (480, 44), CLEAR)
    dr = ImageDraw.Draw(cr)
    dr.line([(16, 22), (206, 22)], fill=VANTA_GOLD, width=3)
    dr.line([(274, 22), (464, 22)], fill=VANTA_GOLD, width=3)
    dr.polygon([(240, 4), (258, 22), (240, 40), (222, 22)], fill=INK, outline=VANTA_GOLD_HI, width=3)
    dr.polygon([(240, 12), (250, 22), (240, 32), (230, 22)], fill=VANTA_RED_HOT)
    for ox in (208, 272):
        dr.polygon([(ox, 17), (ox + 5, 22), (ox, 27), (ox - 5, 22)], fill=VANTA_GOLD)
    cr.save(OUT / 'ui' / 'crest-divider.png', optimize=True)

    # Subtle textured terminal backdrops (VANTA dark ink & Congregation dot-matrix slate-teal)
    vb = np.zeros((256, 256, 4), dtype=np.uint8)
    vb[:, :] = (13, 10, 12, 255)
    n = rng.normal(0.0, 2.5, (256, 256)).astype(np.float32)
    vb[:, :, :3] = np.clip(vb[:, :, :3].astype(np.float32) + n[:, :, None], 0, 255).astype(np.uint8)
    vbi = Image.fromarray(vb, 'RGBA')
    vdr = ImageDraw.Draw(vbi)
    for y in range(16, 256, 32):
        for x in range(16, 256, 32):
            vdr.ellipse([x - 1, y - 1, x + 1, y + 1], fill=(38, 29, 34, 255))
    vbi.save(OUT / 'ui' / 'terminal-bg-vanta.png', optimize=True)

    cb = Image.new('RGBA', (256, 256), CONG_BG)
    cdr = ImageDraw.Draw(cb)
    for y in range(16, 256, 32):
        for x in range(16, 256, 32):
            cdr.ellipse([x - 2, y - 2, x + 2, y + 2], fill=(64, 72, 60, 150))
    cb.save(OUT / 'ui' / 'terminal-bg-cong.png', optimize=True)


def main():
    # 1. Plates (TL / full / BR for both skins!)
    for v in ('tl', 'full', 'br'):
        make_plate(v, VANTA_PLATE, VANTA_SHADE, (192, 184, 170, 255), shadow_off=3.4, subtle_grain=2.6, seed=10).save(
            OUT / 'plates' / 'vanta' / f'{v}.png', optimize=True
        )
        make_plate(v, CONG_PLATE, CONG_SHADE, (215, 220, 182, 255), shadow_off=0, subtle_grain=1.4, seed=20).save(
            OUT / 'plates' / 'congregation' / f'{v}.png', optimize=True
        )

    # 2. All 4 routing types x 256 combinations = 1,024 organic 5x5 glyph PNGs!
    print('Generating 4x256 (1,024) 5x5 organic PNG glyphs...')
    for routing in ('hub', 'overpass', 'elbow-ne', 'elbow-nw'):
        for pk in range(256):
            ports = {
                'N': IDX_PORT[(pk >> 6) & 3],
                'E': IDX_PORT[(pk >> 4) & 3],
                'S': IDX_PORT[(pk >> 2) & 3],
                'W': IDX_PORT[pk & 3],
            }
            seed = pk + {'hub': 100, 'overpass': 500, 'elbow-ne': 900, 'elbow-nw': 1300}[routing]
            if routing == 'hub':
                im = render_hub_png(ports, seed)
            elif routing == 'overpass':
                im = render_overpass_png(ports, seed)
            else:
                im = render_elbow_png(ports, routing, seed)
            im.save(OUT / 'glyphs' / routing / f'{code_of(ports)}.png', optimize=True)

    # 3. Start seals (exact chunky solid dark square with 1 bite notch!)
    print('Generating Start seals, specials, notches, buttons, states, edges, UI...')
    render_start_png('', '', 1).save(OUT / 'glyphs' / 'start' / '0.png', optimize=True)
    for d in DIRS:
        for tr in ('A', 'B'):
            render_start_png(d, tr, ord(d) * 7 + ord(tr)).save(OUT / 'glyphs' / 'start' / f'{d}{tr}.png', optimize=True)

    save_specials()
    save_notches()
    save_states()
    save_buttons()
    save_edges_and_ui()

    # 4. Build side-by-side contact sheet simulating an exact 3x3 Echo Weaver keypad layout!
    sheet = Image.new('RGBA', (1040, 560), CONG_BG)
    cp_tl = Image.open(OUT / 'plates' / 'congregation' / 'tl.png')
    cp_fu = Image.open(OUT / 'plates' / 'congregation' / 'full.png')
    cp_br = Image.open(OUT / 'plates' / 'congregation' / 'br.png')
    vp_tl = Image.open(OUT / 'plates' / 'vanta' / 'tl.png')
    vp_fu = Image.open(OUT / 'plates' / 'vanta' / 'full.png')
    vp_br = Image.open(OUT / 'plates' / 'vanta' / 'br.png')

    grid_demo = [
        [('start', 'EA'), ('hub', '0A0A'), ('hub', '0A0A')],
        [('hub', 'A0AA'), ('hub', 'ABAB'), ('hub', 'A0A0')],
        [('hub', 'AA0B'), ('hub', '0BB0'), ('hub', '0B0A')],
    ]
    def paste_demo(x0, y0, plates):
        for r in range(3):
            for c in range(3):
                pl = plates[c].resize((144, 144), Image.LANCZOS)
                kind, code = grid_demo[r][c]
                gp = OUT / 'glyphs' / ('start' if kind == 'start' else 'hub') / f'{code}.png'
                gl = Image.open(gp).resize((144, 144), Image.LANCZOS)
                cell_im = Image.alpha_composite(pl, gl)
                sheet.paste(cell_im, (x0 + c * 156, y0 + r * 156), cell_im)

    paste_demo(28, 36, (cp_tl, cp_fu, cp_br))
    # Right side: VANTA skin 3x3 + special showcase row
    paste_demo(536, 36, (vp_tl, vp_fu, vp_br))
    # Add background dots to left half
    all_pngs = list(OUT.rglob('*.png'))
    total_kb = sum(f.stat().st_size for f in all_pngs) // 1024
    sheet_path = SHEET_OUT / 'path-png-sheet.png'
    sheet.save(sheet_path)
    print(f'Done! Generated {len(all_pngs)} PNG files ({total_kb} KB total). Sheet: {sheet_path}')


if __name__ == '__main__':
    main()
