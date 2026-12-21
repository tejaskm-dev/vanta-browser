# Cut a transparent sheet laid out in a grid into trimmed, squared pieces.
import sys
from PIL import Image

def trim(im, thresh=24, pad=0.04, square=True):
    a = im.getchannel('A').point(lambda v: 255 if v > thresh else 0)
    box = a.getbbox()
    if not box:
        return None
    im = im.crop(box)
    w, h = im.size
    s = max(w, h) if square else None
    p = int((s or max(w, h)) * pad)
    W, H = (s + 2 * p, s + 2 * p) if square else (w + 2 * p, h + 2 * p)
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    out.paste(im, ((W - w) // 2, (H - h) // 2))
    return out

def grid(path, cols, rows, names, out_dir, size, square=True, fmt='webp'):
    sheet = Image.open(path).convert('RGBA')
    W, H = sheet.size
    for i, name in enumerate(names):
        if not name:
            continue
        c, r = i % cols, i // cols
        cell = sheet.crop((c * W // cols, r * H // rows, (c + 1) * W // cols, (r + 1) * H // rows))
        piece = trim(cell, square=square)
        if piece is None:
            print('empty', name); continue
        if square:
            piece = piece.resize((size, size), Image.LANCZOS)
        else:
            k = size / max(piece.size)
            piece = piece.resize((round(piece.width * k), round(piece.height * k)), Image.LANCZOS)
        dst = f'{out_dir}/{name}.{fmt}'
        piece.save(dst, quality=88, method=6) if fmt == 'webp' else piece.save(dst, optimize=True)
        print(dst, piece.size)

if __name__ == '__main__':
    pass

def spans(flags, min_gap=12, min_len=20):
    """Runs of True in a list, merging gaps shorter than min_gap."""
    out, start, gap = [], None, 0
    for i, f in enumerate(flags + [False] * (min_gap + 1)):
        if f:
            if start is None: start = i
            gap = 0
        elif start is not None:
            gap += 1
            if gap > min_gap:
                end = i - gap + 1
                if end - start >= min_len: out.append((start, end))
                start, gap = None, 0
    return out

def pieces(path, thresh=24):
    """Boxes of the separate pieces on a transparent sheet: rows split by empty
    bands, then each row split by empty columns."""
    im = Image.open(path).convert('RGBA')
    a = im.getchannel('A').point(lambda v: 255 if v > thresh else 0)
    W, H = a.size
    px = a.load()
    rows = spans([any(px[x, y] for x in range(0, W, 2)) for y in range(H)])
    boxes = []
    for y0, y1 in rows:
        cols = spans([any(px[x, y] for y in range(y0, y1, 2)) for x in range(W)])
        for x0, x1 in cols:
            box = a.crop((x0, y0, x1, y1)).getbbox()
            boxes.append((x0 + box[0], y0 + box[1], x0 + box[2], y0 + box[3]))
    return im, boxes
