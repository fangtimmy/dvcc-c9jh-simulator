#!/usr/bin/env python3
"""Convert doc88 ebt (decompressed SWF-like page stream) to a true vector PDF."""
import sys, os, zlib, struct
sys.path.insert(0, '/tmp/doc88')
import swfparse as S
from swfexplore import parse_tags
Bits = S.Bits

EBT_DIR = '/tmp/doc88/ebt'
PAGES = 118

class PageBits(S.Bits):
    pass

def get_page_tags(pg):
    d = open(f'{EBT_DIR}/{pg:03d}.ebt', 'rb').read()
    dec = zlib.decompress(d[32:])
    hdr = struct.unpack('<H', dec[:2])[0]
    ln = hdr & 0x3f
    pos = 2
    if ln == 0x3f:
        ln = struct.unpack('<I', dec[2:6])[0]
        pos = 6
    end = pos + ln
    return dec, parse_tags(dec, pos + 4, end), end

# ---------------- header fonts ----------------

def parse_header_fonts():
    d = open(f'{EBT_DIR}/000.ebt', 'rb').read()
    dec = zlib.decompress(d[40:])
    assert dec[:3] == b'FWS'
    b = Bits(dec, 8)
    S.read_rect(b)
    pos = b.bytepos() + 4
    fonts = {}
    for code, p, l in parse_tags(dec, pos, len(dec)):
        if code != 48:
            continue
        data = dec[p:p+l]
        bb = Bits(data)
        fid = bb.le16(); flags = bb.u(8); lang = bb.u(8); nlen = bb.u(8)
        name = bb.bytes(nlen).split(b'\0')[0].decode('latin1')
        ng = bb.le16()
        offs = [bb.le32() for _ in range(ng)]
        cto = bb.le32()
        table_start = bb.bytepos() - ng * 4 - 4
        glyphs = []
        for gi in range(ng):
            off = table_start + offs[gi]
            try:
                edges, endb = S.parse_glyph(data, off)
            except Exception as e:
                edges = []
            glyphs.append(edges)
        fonts[fid] = {'id': fid, 'name': name, 'flags': flags, 'glyphs': glyphs}
    return fonts

# ---------------- text parsing ----------------

def parse_text2(data):
    b = Bits(data)
    cid = b.le16()
    bounds = S.read_rect(b)
    mat = S.read_matrix(b)
    gb = b.u(8)
    ab = b.u(8)
    recs = []
    cur = {'font': 0, 'h': 10, 'color': (0, 0, 0, 255), 'x': 0, 'y': 0}
    while True:
        flags = b.u(8)
        if flags == 0:
            break
        rec = dict(cur)
        if flags & 8:
            rec['font'] = b.le16()
        if flags & 4:
            rec['color'] = (b.u(8), b.u(8), b.u(8), b.u(8))
        if flags & 1:
            rec['x'] = b.sle16()
        if flags & 2:
            rec['y'] = b.sle16()
        if flags & 8:
            rec['h'] = b.le16()
        n = b.u(8)
        gl = []
        for _ in range(n):
            gi = b.u(gb)
            adv = b.s(ab)
            gl.append((gi, adv))
        rec['glyphs'] = gl
        recs.append(rec)
        cur = rec
        b.align()
    return {'id': cid, 'bounds': bounds, 'matrix': mat, 'records': recs, 'gb': gb, 'ab': ab}

# ---------------- place object ----------------

def parse_place(data):
    b = Bits(data)
    flags = b.u(8)
    depth = b.le16()
    out = {'flags': flags, 'depth': depth, 'char': None, 'matrix': None, 'cxform': None,
           'clipDepth': None, 'name': None, 'move': bool(flags & 1)}
    if flags & 2:
        out['char'] = b.le16()
    if flags & 4:
        out['matrix'] = S.read_matrix(b)
    if flags & 8:
        # CXFORMWITHALPHA
        has_add = b.u(1); has_mult = b.u(1); n = b.u(4)
        mult = [256, 256, 256, 256]; add = [0, 0, 0, 0]
        if has_mult:
            for i in range(4): mult[i] = b.s(n)
        if has_add:
            for i in range(4): add[i] = b.s(n)
        b.align()
        out['cxform'] = (mult, add)
    if flags & 16:
        out['ratio'] = b.le16()
    if flags & 32:
        # null-terminated string
        b.align(); p = b.bytepos(); e = data.index(0, p)
        out['name'] = data[p:e].decode('latin1')
        b.bitpos = (e + 1) * 8
    if flags & 64:
        out['clipDepth'] = b.le16()
    return out

# ---------------- images ----------------

def decode_lossless(data, tag):
    cid = struct.unpack('<H', data[:2])[0]
    fmt = data[2]
    w, h = struct.unpack('<HH', data[3:7])
    payload = data[7:]
    alpha = tag == 36
    palette = []
    if fmt == 3:
        n = data[7] + 1
        esz = 4 if alpha else 3
        raw = zlib.decompress(data[8:])
        p = 0
        for i in range(n):
            c = raw[p + i*esz:p + (i+1)*esz]
            if alpha:
                r, g, b, a = c
            else:
                r, g, b = c; a = 255
            palette.append((r, g, b, a))
        raw = raw[n*esz:]
        rowpad = (-w) % 4
        idx = 0
        out = bytearray()
        for y in range(h):
            row = raw[idx:idx+w]; idx += w + rowpad
            for v in row:
                c = palette[v] if v < len(palette) else (0,0,0,255)
                out.extend(c)
        return w, h, bytes(out)
    if fmt == 4:
        raw = zlib.decompress(payload)
        rowbytes = w * 2
        rowpad = (-rowbytes) % 4
        idx = 0
        out = bytearray()
        for y in range(h):
            row = raw[idx:idx+rowbytes]; idx += rowbytes + rowpad
            for x in range(w):
                v = row[x*2] | (row[x*2+1] << 8)
                r = ((v >> 10) & 31) * 255 // 31
                g = ((v >> 5) & 31) * 255 // 31
                b = (v & 31) * 255 // 31
                out.extend((r, g, b, 255))
        return w, h, bytes(out)
    if fmt == 5:
        raw = zlib.decompress(payload)
        out = bytearray()
        if alpha:
            rowbytes = w * 4
            rowpad = (-rowbytes) % 4
            idx = 0
            for y in range(h):
                row = raw[idx:idx+rowbytes]; idx += rowbytes + rowpad
                for x in range(w):
                    a, r, g, b = row[x*4:x*4+4]
                    out.extend((r, g, b, a))
        else:
            # tag 20 format 5 stores 32-bit pixels: 0xFF, R, G, B
            rowbytes = w * 4
            idx = 0
            for y in range(h):
                row = raw[idx:idx+rowbytes]; idx += rowbytes
                for x in range(w):
                    _x, r, g, b = row[x*4:x*4+4]
                    out.extend((r, g, b, 255))
        return w, h, bytes(out)
    raise ValueError(f'unsupported lossless fmt {fmt}')

def jpeg_size(j):
    i = 2
    while i < len(j):
        if j[i] != 0xFF:
            i += 1; continue
        m = j[i+1]
        if m in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack('>HH', j[i+5:i+9])
            return w, h
        if m in (0xD8, 0xD9) or 0xD0 <= m <= 0xD7:
            i += 2; continue
        seg = struct.unpack('>H', j[i+2:i+4])[0]
        i += 2 + seg
    raise ValueError('no SOF')

# ---------------- PDF writer ----------------

def fmt(x):
    if abs(x - round(x)) < 1e-7:
        return str(int(round(x)))
    return ('%.5f' % x).rstrip('0').rstrip('.')

class PDF:
    def __init__(self):
        self.objs = []
    def reserve(self):
        self.objs.append(None)
        return len(self.objs)
    def set(self, oid, data):
        self.objs[oid-1] = data
    def add(self, data):
        self.objs.append(data)
        return len(self.objs)
    def add_stream(self, data, extra=''):
        comp = zlib.compress(data, 9)
        hdr = f'<< /Length {len(comp)} /Filter /FlateDecode {extra} >>\nstream\n'.encode('latin1')
        return self.add(hdr + comp + b'\nendstream')
    def add_raw_stream(self, data, extra=''):
        hdr = f'<< /Length {len(data)} {extra} >>\nstream\n'.encode('latin1')
        return self.add(hdr + data + b'\nendstream')
    def build(self, root_id, info_id=None):
        out = bytearray(b'%PDF-1.5\n%\xe2\xe3\xcf\xd3\n')
        offsets = [0]
        for i, obj in enumerate(self.objs):
            offsets.append(len(out))
            out += f'{i+1} 0 obj\n'.encode('latin1')
            out += obj if isinstance(obj, bytes) else obj.encode('latin1')
            out += b'\nendobj\n'
        xref = len(out)
        out += f'xref\n0 {len(self.objs)+1}\n'.encode('latin1')
        out += b'0000000000 65535 f \n'
        for off in offsets[1:]:
            out += f'{off:010d} 00000 n \n'.encode('latin1')
        trailer = f'<< /Size {len(self.objs)+1} /Root {root_id} 0 R'
        if info_id:
            trailer += f' /Info {info_id} 0 R'
        trailer += ' >>\n'
        out += f'trailer\n{trailer}startxref\n{xref}\n%%EOF\n'.encode('latin1')
        return bytes(out)

# ---------------- page rendering ----------------

class PageRenderer:
    def __init__(self, fonts):
        self.fonts = fonts
        self.glyph_cache = {}
        self.alpha_states = {}
        self.images = {}
    def gs_name(self, alpha):
        if alpha >= 255:
            return None
        if alpha <= 0:
            return None
        if alpha not in self.alpha_states:
            self.alpha_states[alpha] = 'GS%d' % len(self.alpha_states)
        return self.alpha_states[alpha]

    def glyph_ops(self, fid, gi, sx, sy, tx, ty, gs, cmds, color):
        key = (fid, gi)
        if key in self.glyph_cache:
            edges = self.glyph_cache[key]
        else:
            f = self.fonts.get(fid)
            edges = f['glyphs'][gi] if f and gi < len(f['glyphs']) else []
            self.glyph_cache[key] = edges
        if not edges:
            return
        # build contours all edges as one path per contour
        path = []
        cur = None
        def tp(x, y):
            return (sx * x + tx, sy * y + ty)
        started = False
        for e in edges:
            if e[0] == 'move':
                if started:
                    path.append('h')
                p = tp(*e[1])
                path.append(f'{fmt(p[0])} {fmt(p[1])} m')
                started = True
                cur = e[1]
            elif e[0] == 'line':
                p = tp(*e[2])
                path.append(f'{fmt(p[0])} {fmt(p[1])} l')
            elif e[0] == 'curve':
                p0, cpt, p1 = e[1], e[2], e[3]
                # quadratic -> cubic in glyph space then transform
                c1 = (p0[0] + 2/3*(cpt[0]-p0[0]), p0[1] + 2/3*(cpt[1]-p0[1]))
                c2 = (p1[0] + 2/3*(cpt[0]-p1[0]), p1[1] + 2/3*(cpt[1]-p1[1]))
                a, b_, c = tp(*c1), tp(*c2), tp(*p1)
                path.append(f'{fmt(a[0])} {fmt(a[1])} {fmt(b_[0])} {fmt(b_[1])} {fmt(c[0])} {fmt(c[1])} c')
        if started:
            path.append('h')
        if path:
            r, g, b, alpha = color
            cmds.append('q')
            if self.gs_name(alpha):
                cmds.append(f'/{self.gs_name(alpha)} gs')
            cmds.append(f'{fmt(r/255)} {fmt(g/255)} {fmt(b/255)} rg')
            cmds.extend(path)
            cmds.append('f')
            cmds.append('Q')

    def render_text(self, text, cmds):
        sx, r0, r1, sy, tx, ty = text['matrix']
        for rec in text['records']:
            cx, cy = rec['x'], rec['y']
            h = rec['h']
            scale = h / 1024.0
            for gi, adv in rec['glyphs']:
                # glyph local coords scaled, then placed at cursor, then matrix
                # x' = sx*(gx*scale + cx) + r0*(gy*scale + cy) + tx
                # y' = r1*(gx*scale + cx) + sy*(gy*scale + cy) + ty
                # approximate as pure scale/translate (r0=r1=0 in this doc)
                nsx = sx * scale
                nsy = sy * scale
                ntx = sx * cx + r0 * cy + tx
                nty = r1 * cx + sy * cy + ty
                self.glyph_ops(rec['font'], gi, nsx, nsy, ntx, nty, None, cmds, rec['color'])
                cx += adv

    def shape_ops(self, shape, cmds, clip_only=False, bitmap_fill=None):
        edges = shape['edges']
        fills = shape['fills']
        lines = shape['lines']
        if not edges:
            return
        # build contours
        contours = []
        cur = None
        for e in edges:
            if e[0] == 'move':
                cur = {'start': e[1], 'segs': []}
                contours.append(cur)
            elif e[0] == 'line':
                if cur is not None:
                    cur['segs'].append(('L', e[1], e[2], e[3], e[4], e[5]))
            elif e[0] == 'curve':
                if cur is not None:
                    cur['segs'].append(('Q', e[1], e[2], e[3], e[4], e[5], e[6]))
        def emit_style_path(fn, style, filled):
            # style indices are 1-based for fills/lines
            path = []
            any_pt = False
            for c in contours:
                seq = []
                for seg in c['segs']:
                    if seg[0] == 'L':
                        _, p0, p1, f0, f1, ln = seg
                        if filled:
                            if f0 == style and f1 != style:
                                seq.append(('L', p0, p1))
                            elif f1 == style and f0 != style:
                                seq.append(('L', p1, p0))
                            elif f0 == style and f1 == style:
                                seq.append(('L', p0, p1))
                        else:
                            if ln == style:
                                seq.append(('L', p0, p1))
                    else:
                        _, p0, cpt, p1, f0, f1, ln = seg
                        if filled:
                            if f0 == style and f1 != style:
                                seq.append(('Q', p0, cpt, p1))
                            elif f1 == style and f0 != style:
                                seq.append(('Q', p1, cpt, p0))
                            elif f0 == style and f1 == style:
                                seq.append(('Q', p0, cpt, p1))
                        else:
                            if ln == style:
                                seq.append(('Q', p0, cpt, p1))
                # chain segments
                open_pt = None
                for seg in seq:
                    if seg[0] == 'L':
                        p0, p1 = seg[1], seg[2]
                        if open_pt != p0:
                            if open_pt is not None:
                                path.append('h')
                            path.append(f'{fmt(p0[0])} {fmt(p0[1])} m')
                        path.append(f'{fmt(p1[0])} {fmt(p1[1])} l')
                        open_pt = p1; any_pt = True
                    else:
                        p0, cpt, p1 = seg[1], seg[2], seg[3]
                        if open_pt != p0:
                            if open_pt is not None:
                                path.append('h')
                            path.append(f'{fmt(p0[0])} {fmt(p0[1])} m')
                        c1 = (p0[0] + 2/3*(cpt[0]-p0[0]), p0[1] + 2/3*(cpt[1]-p0[1]))
                        c2 = (p1[0] + 2/3*(cpt[0]-p1[0]), p1[1] + 2/3*(cpt[1]-p1[1]))
                        path.append(f'{fmt(c1[0])} {fmt(c1[1])} {fmt(c2[0])} {fmt(c2[1])} {fmt(p1[0])} {fmt(p1[1])} c')
                        open_pt = p1; any_pt = True
                if open_pt is not None:
                    path.append('h')
            if not any_pt:
                return False
            fn(path)
            return True

        # fills
        for si, st in enumerate(fills):
            style = si + 1
            if st[0] == 'solid':
                r, g, b, alpha = st[1]
                if alpha == 0:
                    continue
                def do_fill(path, r=r, g=g, b=b, alpha=alpha):
                    cmds.append('q')
                    if self.gs_name(alpha):
                        cmds.append(f'/{self.gs_name(alpha)} gs')
                    cmds.append(f'{fmt(r/255)} {fmt(g/255)} {fmt(b/255)} rg')
                    cmds.extend(path)
                    cmds.append('f' if not clip_only else 'n')
                    cmds.append('Q')
                emit_style_path(do_fill, style, True)
            elif st[0] == 'bitmap':
                if bitmap_fill is not None:
                    _, _ft, _bid, _bm = st
                    emit_style_path(lambda path, b=_bid, m=_bm: bitmap_fill(path, b, m), style, True)
        # lines
        for si, (w, (r, g, b, alpha)) in enumerate(lines):
            style = si + 1
            if alpha == 0 or w == 0:
                continue
            if clip_only:
                continue
            def do_stroke(path, r=r, g=g, b=b, alpha=alpha, w=w):
                cmds.append('q')
                if self.gs_name(alpha):
                    cmds.append(f'/{self.gs_name(alpha)} gs')
                cmds.append(f'{fmt(r/255)} {fmt(g/255)} {fmt(b/255)} RG')
                cmds.append(f'{fmt(w)} w')
                cmds.extend(path)
                cmds.append('S')
                cmds.append('Q')
            emit_style_path(do_stroke, style, False)

class Converter:
    def __init__(self):
        self.fonts = parse_header_fonts()
        self.pdf = PDF()
        self.catalog_id = self.pdf.reserve()
        self.pages_id = self.pdf.reserve()
        self.page_ids = []
        self.kids = []

    def image_object(self, char_id, img):
        kind = img['kind']
        if kind == 'jpeg':
            return self.pdf.add_stream(img['data'], f'/Type /XObject /Subtype /Image /Width {img["w"]} /Height {img["h"]} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode')
        w, h, rgba = img['w'], img['h'], img['rgba']
        # check alpha
        has_alpha = any(rgba[i] != 255 for i in range(3, len(rgba), 4))
        rgb = bytearray(w * h * 3)
        j = 0
        for i in range(0, w*h*4, 4):
            rgb[j] = rgba[i]; rgb[j+1] = rgba[i+1]; rgb[j+2] = rgba[i+2]; j += 3
        if has_alpha:
            smask = bytearray(w * h)
            for i in range(w*h):
                smask[i] = rgba[i*4 + 3]
            sm_id = self.pdf.add_stream(bytes(smask), f'/Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode')
            # our add_stream already Flate; pass extra including /Filter only once
        else:
            sm_id = None
        # rebuild RGB stream with proper header
        rgb_stream_id = self.pdf.add_stream(bytes(rgb), f'/Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode')
        # fix double Filter? add_stream always writes /Filter /FlateDecode; our extra has it too; okay but duplicate keys harmless? remove from extra below.
        return rgb_stream_id, sm_id

    def render_page(self, pg):
        dec, tags, end = get_page_tags(pg)
        shapes = {}; texts = {}; images = {}; places = []
        for code, p, l in tags:
            data = dec[p:p+l]
            if code in (2, 32):
                try:
                    sh = S.parse_shape(data, code)
                    shapes[sh['id']] = sh
                except Exception as e:
                    pass
            elif code == 33:
                try:
                    tx = parse_text2(data)
                    texts[tx['id']] = tx
                except Exception as e:
                    pass
            elif code == 26:
                try:
                    places.append(parse_place(data))
                except Exception as e:
                    pass
            elif code == 36 or code == 20:
                try:
                    w, h, rgba = decode_lossless(data, code)
                    cid = struct.unpack('<H', data[:2])[0]
                    images[cid] = {'kind': 'lossless', 'w': w, 'h': h, 'rgba': rgba}
                except Exception as e:
                    print('img err', pg, code, e)
            elif code == 21:
                cid = struct.unpack('<H', data[:2])[0]
                j = data[2:]
                # Some images embed a tables-only JPEG (SOI..EOI) before the real JPEG stream.
                eoi = j.find(b'\xff\xd9')
                if eoi >= 0:
                    nxt = j.find(b'\xff\xd8', eoi + 2)
                    if nxt >= 0:
                        tables = j[2:eoi]
                        image = j[nxt:]
                        j = b'\xff\xd8' + tables + image[2:]
                try:
                    w, h = jpeg_size(j)
                except Exception as e:
                    w, h = 1, 1
                images[cid] = {'kind': 'jpeg', 'w': w, 'h': h, 'data': j}

        # page dimensions from header pageInfo? Use 595x842 / 842x595 via bounds of bg or first shape? Use pageInfo mapping.
        return dec, shapes, texts, images, places

    def build(self, out_path, page_nums):
        # page sizes from urls.json pages
        import json
        info = json.load(open('/tmp/doc88/urls.json'))
        renderer = PageRenderer(self.fonts)
        for pg in page_nums:
            dec, shapes, texts, images, places = self.render_page(pg)
            f = info['pages'][pg-1].split('-')
            pw, ph = int(f[1]), int(f[2])
            cmds = []
            # page-scope base: twips -> points, y flip
            cmds.append('q')
            cmds.append(f'0.05 0 0 -0.05 0 {ph} cm')
            # images xobjects for this page
            img_res = {}
            for cid, img in images.items():
                oid, smid = self.image_object(cid, img)
                img_res[cid] = (oid, smid, img['w'], img['h'])
            # placements sorted by depth
            places_sorted = sorted(places, key=lambda p: p['depth'])
            masks = [p for p in places_sorted if p.get('clipDepth') is not None]
            for pl in places_sorted:
                if pl.get('clipDepth') is not None:
                    continue
                ch = pl.get('char')
                if ch is None:
                    continue
                # active clip mask: max depth mask with depth < pl.depth <= clipDepth
                active_mask = None
                for mk in masks:
                    if mk['depth'] < pl['depth'] <= mk['clipDepth']:
                        if active_mask is None or mk['depth'] > active_mask['depth']:
                            active_mask = mk
                cmds.append('q')
                if active_mask is not None and active_mask.get('char') in shapes:
                    # emit mask geometry as clip path
                    msh = shapes[active_mask['char']]
                    path = []
                    contours = []
                    cur = None
                    for e in msh['edges']:
                        if e[0] == 'move':
                            cur = {'start': e[1], 'segs': []}; contours.append(cur)
                        elif e[0] == 'line' and cur is not None:
                            cur['segs'].append(('L', e[1], e[2]))
                        elif e[0] == 'curve' and cur is not None:
                            cur['segs'].append(('Q', e[1], e[2], e[3]))
                    for c in contours:
                        open_pt = c['start']
                        path.append(f'{fmt(open_pt[0])} {fmt(open_pt[1])} m')
                        for seg in c['segs']:
                            if seg[0] == 'L':
                                p1 = seg[2]
                                path.append(f'{fmt(p1[0])} {fmt(p1[1])} l')
                                open_pt = p1
                            else:
                                p0, cpt, p1 = seg[1], seg[2], seg[3]
                                c1 = (p0[0] + 2/3*(cpt[0]-p0[0]), p0[1] + 2/3*(cpt[1]-p0[1]))
                                c2 = (p1[0] + 2/3*(cpt[0]-p1[0]), p1[1] + 2/3*(cpt[1]-p1[1]))
                                path.append(f'{fmt(c1[0])} {fmt(c1[1])} {fmt(c2[0])} {fmt(c2[1])} {fmt(p1[0])} {fmt(p1[1])} c')
                                open_pt = p1
                        path.append('h')
                    if path:
                        cmds.extend(path)
                        cmds.append('W n')
                # apply placement matrix (usually none)
                if pl.get('matrix'):
                    sx, r0, r1, sy, tx, ty = pl['matrix']
                    cmds.append(f'{fmt(sx)} {fmt(r1)} {fmt(r0)} {fmt(sy)} {fmt(tx)} {fmt(ty)} cm')
                if ch in shapes:
                    if isinstance(ch, int) and ch in shapes:
                        pass
                    def bfill(path, bid, m, _cmds=cmds, _res=img_res):
                        if bid not in _res:
                            return
                        oid, smid, iw, ih = _res[bid]
                        sx, r0, r1, sy, tx, ty = m
                        _cmds.append('q')
                        _cmds.extend(path)
                        _cmds.append('W n')
                        a = sx * iw; b_ = r1 * iw; c_ = -r0 * ih; d_ = -sy * ih
                        e_ = tx + r0 * ih; f_ = ty + sy * ih
                        _cmds.append(f'{fmt(a)} {fmt(b_)} {fmt(c_)} {fmt(d_)} {fmt(e_)} {fmt(f_)} cm')
                        _cmds.append(f'/Im{bid} Do')
                        _cmds.append('Q')
                    renderer.shape_ops(shapes[ch], cmds, bitmap_fill=bfill)
                elif ch in texts:
                    renderer.render_text(texts[ch], cmds)
                elif ch in images:
                    oid, smid, iw, ih = img_res[ch]
                    # Draw image via XObject: unit square -> pixel scale 10 twips/px, y down
                    cmds.append('q')
                    # image coordinate: unit square maps to (0..iw*10, 0..ih*10) with y down
                    cmds.append(f'{fmt(iw*10)} 0 0 {fmt(-ih*10)} 0 {fmt(ih*10)} cm')
                    cmds.append(f'/{im_name(ch)} Do')
                    cmds.append('Q')
                cmds.append('Q')
            cmds.append('Q')
            content = ('\n'.join(cmds) + '\n').encode('latin1')
            content_id = self.pdf.add_stream(content)
            # resources
            res = []
            if img_res:
                xo = ' '.join(f'/{im_name(cid)} {oid} 0 R' for cid, (oid, smid, iw, ih) in img_res.items())
                res.append(f'/XObject << {xo} >>')
            if renderer.alpha_states:
                gs = ' '.join(f'/{name} << /Type /ExtGState /ca {a/255:.3f} /CA {a/255:.3f} >>' for a, name in renderer.alpha_states.items())
                res.append(f'/ExtGState << {gs} >>')
            res_str = '<< ' + ' '.join(res) + ' >>' if res else '<< >>'
            page_id = self.pdf.add(f'<< /Type /Page /Parent {self.pages_id} 0 R /MediaBox [0 0 {pw} {ph}] /Resources {res_str} /Contents {content_id} 0 R >>')
            # add SMask references after page id known: need image object dict built with SMask - we'll patch via separate method
            self.page_ids.append(page_id)
            self.kids.append(f'{page_id} 0 R')
        # write pages tree
        self.pdf.set(self.pages_id, f'<< /Type /Pages /Count {len(self.kids)} /Kids [{" ".join(self.kids)}] >>')
        self.pdf.set(self.catalog_id, f'<< /Type /Catalog /Pages {self.pages_id} 0 R >>')
        info_id = self.pdf.add('<< /Producer (dvcc swf2pdf vector reconstruction) >>')
        open(out_path, 'wb').write(self.pdf.build(self.catalog_id, info_id))

def im_name(cid):
    return f'Im{cid}'

# patch image_object to support SMask cleanly
def _image_object(self, char_id, img):
    kind = img['kind']
    if kind == 'jpeg':
        return self.pdf.add_raw_stream(img['data'], f'/Type /XObject /Subtype /Image /Width {img["w"]} /Height {img["h"]} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode'), None
    w, h, rgba = img['w'], img['h'], img['rgba']
    has_alpha = any(rgba[i] != 255 for i in range(3, len(rgba), 4))
    rgb = bytearray(w * h * 3)
    j = 0
    for i in range(0, w*h*4, 4):
        rgb[j] = rgba[i]; rgb[j+1] = rgba[i+1]; rgb[j+2] = rgba[i+2]; j += 3
    sm_id = None
    if has_alpha:
        smask = bytes(rgba[i*4+3] for i in range(w*h))
        comp = zlib.compress(smask, 9)
        sm_id = self.pdf.add(f'<< /Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length {len(comp)} >>\nstream\n'.encode() + comp + b'\nendstream')
    comp = zlib.compress(bytes(rgb), 9)
    extra = f'/Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode'
    if sm_id:
        extra += f' /SMask {sm_id} 0 R'
    oid = self.pdf.add(f'<< {extra} /Length {len(comp)} >>\nstream\n'.encode() + comp + b'\nendstream')
    return oid, sm_id

Converter.image_object = _image_object

if __name__ == '__main__':
    pages = []
    if len(sys.argv) > 2:
        pages = [int(x) for x in sys.argv[2].split(',')]
    if not pages:
        pages = list(range(1, PAGES+1))
    out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/doc88/vector.pdf'
    conv = Converter()
    conv.build(out, pages)
    print('wrote', out, os.path.getsize(out)//1024, 'KB', len(pages), 'pages')
