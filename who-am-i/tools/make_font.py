# -*- coding: utf-8 -*-
"""从可变字体生成静态中文字体子集（供抖音小站互动内容包内使用）。

背景：抖音小站宿主没有系统中文字体，包内必须带 .ttf 且覆盖作品实际使用的汉字。
本机只有可变字体 C:\\Windows\\Fonts\\NotoSansSC-VF.ttf（SIL OFL 1.1），它的默认实例是
wght=100（Thin），直接子集化会得到过细的字形。本脚本离线完成两件事：

  1. 解析 glyf + gvar，把 wght 轴插值到 400（Regular），得到静态轮廓；
  2. 按给定字符集子集化，输出静态 TTF（含 name / OS/2 / post / cmap / hmtx 等）。

用法：
    python make_font.py <输出.ttf> <字符集.txt>

字符集文件按行书写，每行一段文本；脚本会去重并按码点排序。
依赖：reportlab（TTFontMaker，用于组装 sfnt）。
"""
import struct
import sys

SRC = r'C:\Windows\Fonts\NotoSansSC-VF.ttf'
TARGET_WEIGHT = 400.0

ON_CURVE = 0x01
X_SHORT = 0x02
Y_SHORT = 0x04
REPEAT = 0x08
X_SAME = 0x10
Y_SAME = 0x20

ARG_1_AND_2_ARE_WORDS = 0x0001
ARGS_ARE_XY_VALUES = 0x0002
WE_HAVE_A_SCALE = 0x0008
MORE_COMPONENTS = 0x0020
WE_HAVE_AN_X_AND_Y_SCALE = 0x0040
WE_HAVE_A_TWO_BY_TWO = 0x0080


def f2d14(raw):
    return raw / 16384.0


class Font(object):
    def __init__(self, path):
        with open(path, 'rb') as fh:
            self.data = fh.read()
        self.tables = {}
        count = struct.unpack('>H', self.data[4:6])[0]
        for i in range(count):
            base = 12 + i * 16
            tag = self.data[base:base + 4].decode('latin1')
            off, length = struct.unpack('>II', self.data[base + 8:base + 16])
            self.tables[tag] = (off, length)

    def table(self, tag):
        off, length = self.tables[tag]
        return self.data[off:off + length]

    def has(self, tag):
        return tag in self.tables


def parse_head(font):
    head = font.table('head')
    return {
        'unitsPerEm': struct.unpack('>H', head[18:20])[0],
        'xMin': struct.unpack('>h', head[36:38])[0],
        'yMin': struct.unpack('>h', head[38:40])[0],
        'xMax': struct.unpack('>h', head[40:42])[0],
        'yMax': struct.unpack('>h', head[42:44])[0],
        'indexToLocFormat': struct.unpack('>h', head[50:52])[0],
        'raw': head,
    }


def parse_loca(font, num_glyphs, index_to_loc_format):
    loca = font.table('loca')
    if index_to_loc_format == 0:
        return [struct.unpack('>H', loca[i * 2:i * 2 + 2])[0] * 2 for i in range(num_glyphs + 1)]
    return [struct.unpack('>I', loca[i * 4:i * 4 + 4])[0] for i in range(num_glyphs + 1)]


def parse_fvar(font):
    fvar = font.table('fvar')
    _, _, axes_off, _, axis_count, axis_size, _, _ = struct.unpack('>HHHHHHHH', fvar[:16])
    axes = []
    for i in range(axis_count):
        base = axes_off + i * axis_size
        tag = fvar[base:base + 4].decode('latin1')
        mn, df, mx = struct.unpack('>iii', fvar[base + 4:base + 16])
        axes.append({'tag': tag, 'min': mn / 65536.0, 'default': df / 65536.0, 'max': mx / 65536.0})
    return axes


def normalize_axes(axes, target):
    """把用户坐标转成归一化坐标（只处理 wght）。"""
    out = []
    for axis in axes:
        if axis['tag'] != 'wght':
            out.append(0.0)
            continue
        lo, df, hi = axis['min'], axis['default'], axis['max']
        if target > df:
            out.append((target - df) / (hi - df) if hi > df else 0.0)
        elif target < df:
            out.append((target - df) / (df - lo) if df > lo else 0.0)
        else:
            out.append(0.0)
    return out


def parse_gvar(font, num_glyphs):
    gvar = font.table('gvar')
    (_, _, axis_count, shared_count, shared_off, glyph_count,
     flags, data_off) = struct.unpack('>HHHHIHHI', gvar[:20])
    long_offsets = bool(flags & 1)
    offs = []
    base = 20
    for i in range(glyph_count + 1):
        if long_offsets:
            offs.append(struct.unpack('>I', gvar[base + i * 4:base + i * 4 + 4])[0])
        else:
            offs.append(struct.unpack('>H', gvar[base + i * 2:base + i * 2 + 2])[0] * 2)
    shared = []
    for i in range(shared_count):
        start = shared_off + i * axis_count * 2
        shared.append([f2d14(struct.unpack('>h', gvar[start + j * 2:start + j * 2 + 2])[0])
                       for j in range(axis_count)])
    return {
        'data': gvar,
        'axisCount': axis_count,
        'shared': shared,
        'offsets': offs,
        'dataOff': data_off,
    }


def unpack_points(data, pos, total):
    first = data[pos]
    pos += 1
    if first == 0:
        return list(range(total)), pos
    if first & 0x80:
        count = ((first & 0x7F) << 8) | data[pos]
        pos += 1
    else:
        count = first
    points = []
    last = 0
    while len(points) < count:
        control = data[pos]
        pos += 1
        run = (control & 0x7F) + 1
        words = bool(control & 0x80)
        for _ in range(run):
            if words:
                value = struct.unpack('>H', data[pos:pos + 2])[0]
                pos += 2
            else:
                value = data[pos]
                pos += 1
            last += value
            points.append(last)
    return points[:count], pos


def unpack_deltas(data, pos, count):
    out = []
    while len(out) < count:
        control = data[pos]
        pos += 1
        run = (control & 0x3F) + 1
        if control & 0x80:
            out.extend([0] * run)
        elif control & 0x40:
            for _ in range(run):
                out.append(struct.unpack('>h', data[pos:pos + 2])[0])
                pos += 2
        else:
            for _ in range(run):
                value = data[pos]
                pos += 1
                out.append(value - 256 if value >= 128 else value)
    return out[:count], pos


def glyph_variations(gvar, gid, total_points):
    """返回 [(peak, intermediate, start, end, points, deltas)]。"""
    start = gvar['dataOff'] + gvar['offsets'][gid]
    end = gvar['dataOff'] + gvar['offsets'][gid + 1]
    if end <= start:
        return []
    data = gvar['data'][start:end]
    packed, data_offset = struct.unpack('>HH', data[:4])
    shared_points = bool(packed & 0x8000)
    count = packed & 0x0FFF
    axis_count = gvar['axisCount']
    headers = []
    pos = 4
    for _ in range(count):
        size, index = struct.unpack('>HH', data[pos:pos + 4])
        pos += 4
        embedded = bool(index & 0x8000)
        intermediate = bool(index & 0x4000)
        private = bool(index & 0x2000)
        slot = index & 0x0FFF
        if embedded:
            peak = [f2d14(struct.unpack('>h', data[pos + j * 2:pos + j * 2 + 2])[0])
                    for j in range(axis_count)]
            pos += axis_count * 2
        else:
            peak = gvar['shared'][slot]
        start_t = end_t = None
        if intermediate:
            start_t = [f2d14(struct.unpack('>h', data[pos + j * 2:pos + j * 2 + 2])[0])
                       for j in range(axis_count)]
            pos += axis_count * 2
            end_t = [f2d14(struct.unpack('>h', data[pos + j * 2:pos + j * 2 + 2])[0])
                     for j in range(axis_count)]
            pos += axis_count * 2
        headers.append((size, peak, intermediate, start_t, end_t, private))

    serial = data[data_offset:]
    spos = 0
    shared = None
    if shared_points:
        shared, spos = unpack_points(serial, spos, total_points)
    result = []
    for size, peak, intermediate, start_t, end_t, private in headers:
        ppos = spos
        points = shared
        if private:
            points, ppos = unpack_points(serial, ppos, total_points)
        deltas, _ = unpack_deltas(serial, ppos, len(points) * 2)
        result.append((peak, intermediate, start_t, end_t, points, deltas))
        spos += size
    return result


def axis_scalar(value, peak, start, end):
    if peak == 0:
        return 1.0 if value == 0 else 0.0
    if start is None:
        start = 0.0
        end = 1.0 if peak > 0 else -1.0
    if value <= start or value >= end:
        return 0.0
    if value < peak:
        return (value - start) / (peak - start)
    if value > peak:
        return (end - value) / (end - peak)
    return 1.0


def region_scalar(values, peak, intermediate, start_t, end_t):
    scalar = 1.0
    for i, value in enumerate(values):
        if intermediate:
            scalar *= axis_scalar(value, peak[i], start_t[i], end_t[i])
        else:
            scalar *= axis_scalar(value, peak[i], None, None)
        if scalar == 0.0:
            return 0.0
    return scalar


def read_simple_glyph(data):
    contours = struct.unpack('>h', data[0:2])[0]
    end_pts = [struct.unpack('>H', data[10 + i * 2:12 + i * 2])[0] for i in range(contours)]
    pos = 10 + contours * 2
    instr_len = struct.unpack('>H', data[pos:pos + 2])[0]
    pos += 2
    instructions = data[pos:pos + instr_len]
    pos += instr_len
    total = end_pts[-1] + 1 if end_pts else 0
    flags = []
    while len(flags) < total:
        flag = data[pos]
        pos += 1
        flags.append(flag)
        if flag & REPEAT:
            repeat = data[pos]
            pos += 1
            flags.extend([flag] * repeat)
    xs = []
    value = 0
    for flag in flags:
        if flag & X_SHORT:
            delta = data[pos]
            pos += 1
            value += delta if (flag & X_SAME) else -delta
        elif not (flag & X_SAME):
            value += struct.unpack('>h', data[pos:pos + 2])[0]
            pos += 2
        xs.append(value)
    ys = []
    value = 0
    for flag in flags:
        if flag & Y_SHORT:
            delta = data[pos]
            pos += 1
            value += delta if (flag & Y_SAME) else -delta
        elif not (flag & Y_SAME):
            value += struct.unpack('>h', data[pos:pos + 2])[0]
            pos += 2
        ys.append(value)
    on_curve = [bool(flag & ON_CURVE) for flag in flags]
    return end_pts, instructions, xs, ys, on_curve


def read_composite_glyph(data):
    pos = 10
    components = []
    flags = MORE_COMPONENTS
    while flags & MORE_COMPONENTS:
        flags = struct.unpack('>H', data[pos:pos + 2])[0]
        glyph_index = struct.unpack('>H', data[pos + 2:pos + 4])[0]
        pos += 4
        if flags & ARG_1_AND_2_ARE_WORDS:
            arg1, arg2 = struct.unpack('>hh', data[pos:pos + 4])
            arg_bytes = 4
        else:
            arg1, arg2 = struct.unpack('>bb', data[pos:pos + 2])
            arg_bytes = 2
        pos += arg_bytes
        if flags & WE_HAVE_A_SCALE:
            pos += 2
        elif flags & WE_HAVE_AN_X_AND_Y_SCALE:
            pos += 4
        elif flags & WE_HAVE_A_TWO_BY_TWO:
            pos += 8
        components.append({
            'flags': flags,
            'glyphIndex': glyph_index,
            'arg1': arg1,
            'arg2': arg2,
            'argBytes': arg_bytes,
        })
    return components


def iup(contour_points, referenced, xs, ys, dx, dy):
    """按 gvar 规范为未引用的点推断 delta。"""
    if not referenced or len(referenced) == len(contour_points):
        return
    ref = set(referenced)
    n = len(contour_points)
    for i, point in enumerate(contour_points):
        if point in ref:
            continue
        prev = None
        for step in range(1, n + 1):
            candidate = contour_points[(i - step) % n]
            if candidate in ref:
                prev = candidate
                break
        nxt = None
        for step in range(n):
            candidate = contour_points[(i + step) % n]
            if candidate in ref and candidate != prev:
                nxt = candidate
                break
        if prev is None or nxt is None:
            continue
        for axis, coords in ((0, xs), (1, ys)):
            pc = coords[prev]
            nc = coords[nxt]
            tc = coords[point]
            pd = dx[prev] if axis == 0 else dy[prev]
            nd = dx[nxt] if axis == 0 else dy[nxt]
            if pc == nc:
                value = pd if pd == nd else 0
            elif tc <= min(pc, nc):
                value = pd if pc < nc else nd
            elif tc >= max(pc, nc):
                value = nd if pc > nc else pd
            else:
                ratio = (tc - pc) / float(nc - pc)
                value = (1 - ratio) * pd + ratio * nd
            if axis == 0:
                dx[point] = value
            else:
                dy[point] = value


def apply_simple(end_pts, xs, ys, variations, values):
    total = len(xs)
    dx = [0.0] * total
    dy = [0.0] * total
    for peak, intermediate, start_t, end_t, points, deltas in variations:
        scalar = region_scalar(values, peak, intermediate, start_t, end_t)
        if scalar == 0.0:
            continue
        referenced = [p for p in points if p < total]
        if not referenced:
            continue
        tx = [0.0] * total
        ty = [0.0] * total
        for index, point in enumerate(points):
            if point >= total:
                continue
            tx[point] += deltas[index]
            ty[point] += deltas[len(points) + index]
        # 按 contour 做 IUP
        start = 0
        for end in end_pts:
            contour = list(range(start, end + 1))
            iup(contour, [p for p in referenced if start <= p <= end], xs, ys, tx, ty)
            start = end + 1
        for i in range(total):
            dx[i] += tx[i] * scalar
            dy[i] += ty[i] * scalar
    return ([int(round(xs[i] + dx[i])) for i in range(total)],
            [int(round(ys[i] + dy[i])) for i in range(total)])


def apply_composite(components, variations, values):
    out = []
    for comp in components:
        out.append(dict(comp))
    for peak, intermediate, start_t, end_t, points, deltas in variations:
        scalar = region_scalar(values, peak, intermediate, start_t, end_t)
        if scalar == 0.0:
            continue
        for index, point in enumerate(points):
            if point >= len(components):
                continue
            comp = out[point]
            if not (comp['flags'] & ARGS_ARE_XY_VALUES):
                continue
            comp['arg1'] = int(round(comp['arg1'] + deltas[index] * scalar))
            comp['arg2'] = int(round(comp['arg2'] + deltas[len(points) + index] * scalar))
    return out


def encode_simple(end_pts, instructions, xs, ys, on_curve):
    xmin = min(xs)
    ymin = min(ys)
    xmax = max(xs)
    ymax = max(ys)
    out = bytearray()
    out += struct.pack('>hhhhh', len(end_pts), xmin, ymin, xmax, ymax)
    for end in end_pts:
        out += struct.pack('>H', end)
    out += struct.pack('>H', len(instructions))
    out += instructions
    for flag in on_curve:
        out += struct.pack('>B', ON_CURVE if flag else 0)
    prev = 0
    for value in xs:
        delta = value - prev
        prev = value
        out += struct.pack('>h', max(-32768, min(32767, delta)))
    prev = 0
    for value in ys:
        delta = value - prev
        prev = value
        out += struct.pack('>h', max(-32768, min(32767, delta)))
    return bytes(out)


def encode_composite(components, remap, bbox):
    out = bytearray()
    out += struct.pack('>hhhhh', -1, bbox[0], bbox[1], bbox[2], bbox[3])
    for i, comp in enumerate(components):
        flags = comp['flags']
        if i == len(components) - 1:
            flags &= ~MORE_COMPONENTS
        else:
            flags |= MORE_COMPONENTS
        out += struct.pack('>HH', flags, remap.get(comp['glyphIndex'], 0))
        if flags & ARG_1_AND_2_ARE_WORDS:
            out += struct.pack('>hh', comp['arg1'], comp['arg2'])
        else:
            out += struct.pack('>bb', max(-128, min(127, comp['arg1'])),
                               max(-128, min(127, comp['arg2'])))
        if flags & WE_HAVE_A_SCALE:
            out += struct.pack('>h', 0x4000)
        elif flags & WE_HAVE_AN_X_AND_Y_SCALE:
            out += struct.pack('>hh', 0x4000, 0x4000)
        elif flags & WE_HAVE_A_TWO_BY_TWO:
            out += struct.pack('>hhhh', 0x4000, 0, 0, 0x4000)
    return bytes(out)


def parse_cmap4(data):
    seg_x2 = struct.unpack('>H', data[6:8])[0]
    seg = seg_x2 // 2
    ends = struct.unpack('>%dH' % seg, data[14:14 + seg_x2])
    starts = struct.unpack('>%dH' % seg, data[16 + seg_x2:16 + seg_x2 * 2])
    deltas = struct.unpack('>%dh' % seg, data[16 + seg_x2 * 2:16 + seg_x2 * 3])
    range_pos = 16 + seg_x2 * 3
    range_offs = struct.unpack('>%dH' % seg, data[range_pos:range_pos + seg_x2])
    mapping = {}
    for i in range(seg):
        if starts[i] == 0xFFFF:
            continue
        for cp in range(starts[i], ends[i] + 1):
            if range_offs[i] == 0:
                gid = (cp + deltas[i]) & 0xFFFF
            else:
                addr = range_pos + i * 2 + range_offs[i] + (cp - starts[i]) * 2
                gid = struct.unpack('>H', data[addr:addr + 2])[0]
                if gid:
                    gid = (gid + deltas[i]) & 0xFFFF
            if gid:
                mapping[cp] = gid
    return mapping


def build_cmap4(mapping):
    codes = sorted(mapping)
    segments = []
    for cp in codes:
        segments.append((cp, cp, mapping[cp]))
    segments.append((0xFFFF, 0xFFFF, 0))
    seg_count = len(segments)
    end_codes = [s[1] for s in segments]
    start_codes = [s[0] for s in segments]
    deltas = [((s[2] - s[0]) & 0xFFFF) for s in segments]
    range_offs = [0] * seg_count
    search_range = 2
    entry_selector = 0
    while search_range * 2 <= seg_count * 2:
        search_range *= 2
        entry_selector += 1
    range_shift = seg_count * 2 - search_range
    length = 16 + seg_count * 8
    out = bytearray()
    out += struct.pack('>HHHHHHH', 4, length, 0, seg_count * 2, search_range, entry_selector, range_shift)
    for value in end_codes:
        out += struct.pack('>H', value)
    out += struct.pack('>H', 0)
    for value in start_codes:
        out += struct.pack('>H', value)
    for value in deltas:
        out += struct.pack('>H', value)
    for value in range_offs:
        out += struct.pack('>H', value)
    header = struct.pack('>HHHHI', 0, 1, 3, 1, 12)
    return header + bytes(out)


def main():
    if len(sys.argv) < 3:
        print('用法: python make_font.py <输出.ttf> <字符集.txt>')
        return 1
    out_path = sys.argv[1]
    chars = set()
    with open(sys.argv[2], 'r', encoding='utf-8') as fh:
        for line in fh:
            for ch in line.strip():
                if ch.strip():
                    chars.add(ch)
    chars.add(' ')
    chars.add('\u3000')

    sys.path.insert(0, r'C:\Users\scp\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\Lib\site-packages')
    from reportlab.pdfbase.ttfonts import TTFontMaker

    font = Font(SRC)
    head = parse_head(font)
    maxp = font.table('maxp')
    num_glyphs = struct.unpack('>H', maxp[4:6])[0]
    hhea = font.table('hhea')
    num_hmetrics = struct.unpack('>H', hhea[34:36])[0]
    hmtx = font.table('hmtx')
    glyph_pos = parse_loca(font, num_glyphs, head['indexToLocFormat'])
    glyf = font.table('glyf')
    axes = parse_fvar(font)
    values = normalize_axes(axes, TARGET_WEIGHT)
    gvar = parse_gvar(font, num_glyphs)

    cmap_table = font.table('cmap')
    sub_count = struct.unpack('>H', cmap_table[2:4])[0]
    cmap4 = None
    for i in range(sub_count):
        pid, eid, off = struct.unpack('>HHI', cmap_table[4 + i * 8:12 + i * 8])
        if pid == 3 and eid == 1:
            cmap4 = parse_cmap4(cmap_table[off:])
            break
    if cmap4 is None:
        raise SystemExit('找不到 cmap (3,1)')

    # 需要的字形集合（含复合组件）
    needed = set()
    code_to_gid = {}
    for ch in chars:
        cp = ord(ch)
        gid = cmap4.get(cp)
        if gid is None:
            print('缺少字形: %s (U+%04X)' % (ch, cp))
            continue
        code_to_gid[cp] = gid
        needed.add(gid)

    queue = list(needed)
    while queue:
        gid = queue.pop()
        start = glyph_pos[gid]
        end = glyph_pos[gid + 1]
        if end <= start:
            continue
        data = glyf[start:end]
        if struct.unpack('>h', data[0:2])[0] < 0:
            for comp in read_composite_glyph(data):
                if comp['glyphIndex'] not in needed:
                    needed.add(comp['glyphIndex'])
                    queue.append(comp['glyphIndex'])

    order = sorted(needed)
    remap = {gid: i for i, gid in enumerate(order)}

    new_glyf = bytearray()
    new_pos = [0]
    bbox = [32767, 32767, -32768, -32768]
    for gid in order:
        start = glyph_pos[gid]
        end = glyph_pos[gid + 1]
        data = glyf[start:end]
        if end <= start:
            new_pos.append(len(new_glyf))
            continue
        contours = struct.unpack('>h', data[0:2])[0]
        variations = glyph_variations(gvar, gid, 0)
        if contours < 0:
            components = read_composite_glyph(data)
            components = apply_composite(components, variations, values)
            raw = struct.unpack('>hhhh', data[2:10])
            encoded = encode_composite(components, remap, raw)
        else:
            end_pts, instructions, xs, ys, on_curve = read_simple_glyph(data)
            total = len(xs)
            variations = glyph_variations(gvar, gid, total + 4)
            xs, ys = apply_simple(end_pts, xs, ys, variations, values)
            encoded = encode_simple(end_pts, instructions, xs, ys, on_curve)
            raw = (min(xs), min(ys), max(xs), max(ys))
        bbox[0] = min(bbox[0], raw[0])
        bbox[1] = min(bbox[1], raw[1])
        bbox[2] = max(bbox[2], raw[2])
        bbox[3] = max(bbox[3], raw[3])
        new_glyf += encoded
        while len(new_glyf) % 4:
            new_glyf += b'\0'
        new_pos.append(len(new_glyf))

    # hmtx
    new_hmtx = bytearray()
    for gid in order:
        if gid < num_hmetrics:
            aw, lsb = struct.unpack('>Hh', hmtx[gid * 4:gid * 4 + 4])
        else:
            aw = struct.unpack('>H', hmtx[(num_hmetrics - 1) * 4:(num_hmetrics - 1) * 4 + 2])[0]
            lsb = struct.unpack('>h', hmtx[num_hmetrics * 4 + (gid - num_hmetrics) * 2:
                                           num_hmetrics * 4 + (gid - num_hmetrics) * 2 + 2])[0]
        new_hmtx += struct.pack('>Hh', aw, lsb)

    new_mapping = {}
    for cp, gid in code_to_gid.items():
        new_mapping[cp] = remap[gid]
    new_cmap = build_cmap4(new_mapping)
    new_num_glyphs = len(order)

    # head
    new_head = bytearray(head['raw'])
    struct.pack_into('>hhhh', new_head, 36, bbox[0], bbox[1], bbox[2], bbox[3])
    struct.pack_into('>h', new_head, 50, 1)

    new_maxp = bytearray(maxp)
    struct.pack_into('>H', new_maxp, 4, new_num_glyphs)
    new_hhea = bytearray(hhea)
    struct.pack_into('>H', new_hhea, 34, new_num_glyphs)

    os2 = bytearray(font.table('OS/2'))
    struct.pack_into('>H', os2, 4, int(TARGET_WEIGHT))

    maker = TTFontMaker()
    maker.add('head', bytes(new_head))
    maker.add('hhea', bytes(new_hhea))
    maker.add('maxp', bytes(new_maxp))
    maker.add('hmtx', bytes(new_hmtx))
    maker.add('cmap', new_cmap)
    maker.add('glyf', bytes(new_glyf))
    maker.add('loca', b''.join(struct.pack('>I', p) for p in new_pos))
    maker.add('name', font.table('name'))
    maker.add('OS/2', bytes(os2))
    post = font.table('post')
    maker.add('post', b'\x00\x03\x00\x00' + post[4:16] + b'\x00' * 16)
    for tag in ('cvt ', 'fpgm', 'prep'):
        if font.has(tag):
            maker.add(tag, font.table(tag))

    data = maker.makeStream()
    with open(out_path, 'wb') as fh:
        fh.write(data)
    print('输出 %s: %d 字节, %d 字形' % (out_path, len(data), new_num_glyphs))
    return 0


if __name__ == '__main__':
    sys.exit(main())
