import struct, zlib

class Bits:
    def __init__(self, d, bytepos=0):
        self.d = d
        self.bitpos = bytepos * 8
    def u(self, n):
        v = 0
        d = self.d
        for _ in range(n):
            byte = d[self.bitpos >> 3]
            v = (v << 1) | ((byte >> (7 - (self.bitpos & 7))) & 1)
            self.bitpos += 1
        return v
    def s(self, n):
        if n == 0: return 0
        v = self.u(n)
        if v & (1 << (n - 1)): v -= 1 << n
        return v
    def align(self):
        self.bitpos = (self.bitpos + 7) & ~7
    def bytepos(self):
        return self.bitpos >> 3
    def fb(self, n):
        return self.s(n) / 65536.0
    def le16(self):
        self.align()
        p = self.bytepos()
        v = self.d[p] | (self.d[p+1] << 8)
        self.bitpos += 16
        return v
    def le32(self):
        self.align()
        p = self.bytepos()
        v = int.from_bytes(self.d[p:p+4], 'little')
        self.bitpos += 32
        return v
    def sle16(self):
        v = self.le16()
        return v - 65536 if v & 0x8000 else v
    def bytes(self, n):
        self.align()
        p = self.bytepos()
        self.bitpos += n * 8
        return self.d[p:p+n]

def read_rect(b):
    nb = b.u(5)
    xmin, xmax, ymin, ymax = b.s(nb), b.s(nb), b.s(nb), b.s(nb)
    b.align()
    return (xmin, xmax, ymin, ymax)

def read_matrix(b):
    sx = sy = 1.0
    r0 = r1 = 0.0
    tx = ty = 0.0
    if b.u(1):
        n = b.u(5)
        sx = b.fb(n); sy = b.fb(n)
    if b.u(1):
        n = b.u(5)
        r0 = b.fb(n); r1 = b.fb(n)
    n = b.u(5)
    tx = b.s(n); ty = b.s(n)
    b.align()
    return (sx, r0, r1, sy, tx, ty)

def read_cxform(b, with_alpha=True):
    has_add = b.u(1)
    has_mult = b.u(1)
    n = b.u(4)
    mult = [256, 256, 256, 256]
    add = [0, 0, 0, 0]
    cnt = 4 if with_alpha else 3
    if has_mult:
        for i in range(cnt): mult[i] = b.s(n)
    if has_add:
        for i in range(cnt): add[i] = b.s(n)
    b.align()
    return (mult, add)

# ---------------- shapes ----------------

def read_fill_styles(b, tag_type, count):
    styles = []
    for _ in range(count):
        t = b.u(8)
        if t == 0x00:
            if tag_type == 2:
                r, g, bl = b.u(8), b.u(8), b.u(8); a = 255
            else:
                r, g, bl, a = b.u(8), b.u(8), b.u(8), b.u(8)
            styles.append(('solid', (r, g, bl, a)))
        elif t in (0x10, 0x12, 0x13):
            m = read_matrix(b)
            g = b.u(8) if t != 0x13 else b.u(8)  # num gradients header: 1 byte spread/interp + 1 byte count for 0x10/0x12/0x13
            # Actually after matrix: GRADIENT: SpreadMode(2)InterpMode(2) in high nibble for 0x10/0x12/0x13
            # we already read 1 byte; now num gradients
            # correction handled below in wrapper
            styles.append(('grad', t, m, g))
        elif 0x40 <= t <= 0x43:
            bid = b.le16()
            m = read_matrix(b)
            styles.append(('bitmap', t, bid, m))
        else:
            raise ValueError(f'unknown fill style {t:02x}')
    return styles

def parse_fill_style_array(b, tag_type):
    cnt = b.u(8)
    if cnt == 0xff:
        cnt = b.u(16)
    styles = []
    for _ in range(cnt):
        t = b.u(8)
        if t == 0x00:
            if tag_type == 2:
                r, g, bl = b.u(8), b.u(8), b.u(8); a = 255
            else:
                r, g, bl, a = b.u(8), b.u(8), b.u(8), b.u(8)
            styles.append(('solid', (r, g, bl, a)))
        elif t in (0x10, 0x11, 0x12, 0x13):
            m = read_matrix(b)
            hdr = b.u(8)
            ng = b.u(8)
            recs = []
            for _ in range(ng):
                ratio = b.u(8)
                if tag_type == 2:
                    r, g, bl = b.u(8), b.u(8), b.u(8); a = 255
                else:
                    r, g, bl, a = b.u(8), b.u(8), b.u(8), b.u(8)
                recs.append((ratio, (r, g, bl, a)))
            styles.append(('grad', t, m, hdr, recs))
        elif 0x40 <= t <= 0x43:
            bid = b.le16()
            m = read_matrix(b)
            if t == 0x40:
                pass
            else:
                pass
            styles.append(('bitmap', t, bid, m))
        else:
            raise ValueError(f'unknown fill style {t:02x}')
    return styles

def parse_line_style_array(b, tag_type):
    cnt = b.u(8)
    if cnt == 0xff:
        cnt = b.u(16)
    styles = []
    for _ in range(cnt):
        w = b.le16()
        if tag_type == 2:
            r, g, bl = b.u(8), b.u(8), b.u(8); a = 255
        else:
            r, g, bl, a = b.u(8), b.u(8), b.u(8), b.u(8)
        styles.append((w, (r, g, bl, a)))
    return styles

def parse_shape_records(b, num_fill_bits, num_line_bits):
    edges = []
    cur = (0, 0)
    fill0 = fill1 = line = 0
    moves = 0
    while True:
        if b.u(1) == 0:
            new_styles = b.u(1)
            line_flag = b.u(1)
            f1 = b.u(1)
            f0 = b.u(1)
            moveto = b.u(1)
            if not (new_styles or line_flag or f1 or f0 or moveto):
                break
            if moveto:
                mb = b.u(5)
                dx = b.s(mb); dy = b.s(mb)
                cur = (dx, dy)
                moves += 1
                edges.append(('move', cur, fill0, fill1, line))
            if f0: fill0 = b.u(num_fill_bits)
            if f1: fill1 = b.u(num_fill_bits)
            if line_flag: line = b.u(num_line_bits)
            if new_styles:
                # not expected in this document, signal
                raise ValueError('new styles in shape record')
        else:
            straight = b.u(1)
            nb = b.u(4) + 2
            if straight:
                gen = b.u(1)
                if gen:
                    dx = b.s(nb); dy = b.s(nb)
                else:
                    vert = b.u(1)
                    if vert:
                        dx = 0; dy = b.s(nb)
                    else:
                        dx = b.s(nb); dy = 0
            else:
                cdx = b.s(nb); cdy = b.s(nb)
                adx = b.s(nb); ady = b.s(nb)
                dx = cdx + adx; dy = cdy + ady
                cur2 = cur
                edges.append(('curve', cur, (cur[0] + cdx, cur[1] + cdy), (cur[0] + dx, cur[1] + dy), fill0, fill1, line))
                cur = (cur[0] + dx, cur[1] + dy)
                continue
            edges.append(('line', cur, (cur[0] + dx, cur[1] + dy), fill0, fill1, line))
            cur = (cur[0] + dx, cur[1] + dy)
    return edges

def parse_shape(data, tag_type):
    b = Bits(data)
    cid = b.le16()
    bounds = read_rect(b)
    fills = parse_fill_style_array(b, tag_type)
    lines = parse_line_style_array(b, tag_type)
    nfill = b.u(4); nline = b.u(4)
    edges = parse_shape_records(b, nfill, nline)
    return {'id': cid, 'bounds': bounds, 'fills': fills, 'lines': lines, 'edges': edges, 'bits': b.bitpos}

def parse_glyph(data, off0):
    # Glyph shape in DefineFont2: SHAPEWITHSTYLE without style arrays? Test both.
    b = Bits(data, off0)
    nfill = b.u(4); nline = b.u(4)
    edges = parse_shape_records(b, nfill, nline)
    return edges, b.bytepos()

# ---------------- text ----------------

def parse_text(data, tag_type):
    b = Bits(data)
    cid = b.le16()
    bounds = read_rect(b)
    matrix = read_matrix(b)
    glyph_bits = b.u(8)
    adv_bits = b.u(8)
    records = []
    cur_font = None; cur_h = 0; cur_color = (0,0,0,255); cur_x = 0; cur_y = 0
    while True:
        flags = b.u(8)
        if flags == 0:
            break
        has_font = (flags >> 3) & 1
        has_color = (flags >> 2) & 1
        has_yoff = (flags >> 1) & 1
        has_xoff = flags & 1
        if has_font:
            cur_font = b.le16()
            cur_h = b.le16()
        if has_color:
            cur_color = (b.u(8), b.u(8), b.u(8), b.u(8))
        if has_xoff: cur_x = b.sle16()
        if has_yoff: cur_y = b.sle16()
        n = b.u(8)
        glyphs = []
        for _ in range(n):
            gi = b.u(glyph_bits)
            adv = b.s(adv_bits)
            glyphs.append((gi, adv))
        records.append({'font': cur_font, 'h': cur_h, 'color': cur_color, 'x': cur_x, 'y': cur_y, 'glyphs': glyphs})
    return {'id': cid, 'bounds': bounds, 'matrix': matrix, 'records': records, 'end': b.bytepos()}
