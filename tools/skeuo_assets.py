import argparse
import json
import re
from pathlib import Path
from xml.etree import ElementTree

import cv2
import numpy as np


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'public' / 'skeuo'
SIZE = (2200, 1620)
MAIN = ('LDPC', 'PCB', 'WE', 'CE', 'LOAD', 'LDAR', 'SWB', 'AR', 'LDDR2', 'LDDR1', '299B', 'ALUB')
# Original photographs are archived locally under docs/photos/. Only their
# measured coordinates are required to regenerate the panel.
REFERENCES = [
    ('IMG20261224195941.jpg', 34, 675, [(306.6, 496.7), (1702.6, 521.6), (1770, 3755.7), (139.8, 3766.6)]),
    ('IMG20261224195944.jpg', 675, 1394, [(637.9, 539.4), (2198.8, 513), (2331.5, 3746.1), (516.1, 3767.2)]),
    ('IMG20261224195946.jpg', 1394, 2165, [(895.2, 470), (2581.2, 404.8), (2810.5, 3736.1), (843, 3770.2)]),
]
MEASUREMENTS = {
    'main': (2, [[1034, 895], [1170, 890], [1305, 885], [1441, 880], [1576, 875], [1710, 871], [1847, 866], [1981, 861], [2118, 856], [2255, 851], [2388, 846], [2525, 841]]),
    'mainled': (2, [[1029, 1300], [1160, 1296], [1307, 1291], [1450, 1286], [1588, 1282], [1732, 1277], [1866, 1273], [2003, 1268], [2134, 1264], [2271, 1259], [2402, 1255], [2538, 1250]]),
    'kd': (0, [[1149, 1989], [1224, 1989], [1296, 1990], [1368, 1990], [1441, 1991], [1513, 1991], [1585, 1992], [1657, 1992]]),
    'ua': (0, [[1176, 3544], [1271, 3544], [1364, 3543], [1459, 3543], [1554, 3542], [1646, 3542]]),
    'mk24': (1, [[567, 3553], [636, 3552], [706, 3551], [779, 3551], [849, 3550], [921, 3549], [993, 3548], [1066, 3547]]),
    'mk16': (1, [[1168, 3546], [1243, 3545], [1313, 3544], [1386, 3543], [1456, 3542], [1528, 3542], [1599, 3541], [1671, 3540]]),
    'mk8': (1, [[1769, 3539], [1841, 3538], [1914, 3537], [1987, 3536], [2057, 3535], [2130, 3534], [2200, 3534], [2273, 3533]]),
    'lddr': (1, [[1569, 639], [1692, 637]]),
    'control': (2, [[1671, 3472], [1852, 3469], [2062, 3465], [2267, 3461], [2467, 3457]]),
    'digits': (2, [[2139, 1394], [2308, 1389]]),
    'lzdh': (0, [[1162, 1045], [1229, 1046], [1298, 1047], [1367, 1048], [1436, 1049], [1505, 1050], [1574, 1051], [1643, 1052]]),
    'lzd': (0, [[1154, 1351], [1221, 1352], [1294, 1353], [1362, 1354], [1434, 1355], [1502, 1355], [1569, 1356], [1641, 1357]]),
    'ld': (0, [[1145, 1833], [1215, 1834], [1289, 1834], [1359, 1835], [1430, 1836], [1502, 1836], [1576, 1837], [1643, 1837]]),
    'lad': (1, [[738, 2106], [810, 2105], [880, 2104], [953, 2103], [1028, 2102], [1098, 2101], [1170, 2100], [1243, 2098]]),
    'lua': (0, [[1203, 2541], [1289, 2541], [1373, 2541], [1463, 2542], [1561, 2542], [1645, 2542]]),
    'lk': (0, [[1178, 3135], [1271, 3135], [1362, 3134], [1453, 3134], [1551, 3134], [1642, 3134]]),
    'lmd24': (1, [[609, 2562], [676, 2561], [745, 2561], [812, 2560], [879, 2559], [948, 2558], [1008, 2557], [1085, 2556]]),
    'lmd16': (1, [[1185, 2555], [1252, 2554], [1321, 2553], [1391, 2552], [1453, 2551], [1522, 2550], [1587, 2549], [1656, 2548]]),
    'lmd8': (1, [[1764, 2547], [1834, 2546], [1901, 2545], [1970, 2544], [2037, 2543], [2104, 2542], [2172, 2541], [2239, 2540]]),
}


def fit_rows():
    homographies = []
    for _, left, right, corners in REFERENCES:
        plane = [(left, 65), (right, 65), (right, 1545), (left, 1545)]
        homographies.append(cv2.getPerspectiveTransform(np.float32(corners), np.float32(plane)))
    measured = {}
    for name, (index, samples) in MEASUREMENTS.items():
        points = np.float32(samples).reshape(-1, 1, 2)
        measured[name] = cv2.perspectiveTransform(points, homographies[index]).reshape(-1, 2)
    rows = {}
    for names in [('main', 'mainled'), ('kd', 'ld', 'lzd', 'lzdh'), ('ua', 'lk', 'lua'),
                  ('lddr',), ('control',), ('digits',), ('lad',)]:
        samples = np.concatenate([measured[name] for name in names])
        count = len(measured[names[0]])
        indices = np.tile(np.arange(count), len(names))
        pitch, offset = np.polyfit(indices, samples[:, 0], 1).round(1)
        for name in names:
            vertical = round(float(measured[name][:, 1].mean()))
            rows[name] = [(round(float(offset + pitch * bit), 1), vertical) for bit in range(count)]
    design = np.array([(1, bank, bit) for bank in range(3) for bit in range(8)])
    for prefix in ('mk', 'lmd'):
        measured[prefix] = np.concatenate([measured[prefix + suffix] for suffix in ('24', '16', '8')])
    columns = (measured['mk'][:, 0] + measured['lmd'][:, 0]) / 2
    parameters = np.linalg.lstsq(design, columns, rcond=None)[0].round(1)
    for name in ('mk', 'lmd'):
        vertical = round(float(measured[name][:, 1].mean()))
        rows[name] = [(float(horizontal), vertical) for horizontal in (design @ parameters).round(1)]
    return rows


def make_map():
    rows = fit_rows()
    switches = []
    leds = []

    def switch(name, center, width, height, photo=0):
        horizontal, vertical = center
        rect = [round(horizontal - width / 2, 1), round(vertical - height / 2, 1), width, height]
        switches.append({'id': name, 'rect': rect, 'photo': photo})

    def lamp(name, center, color, radius=10):
        leds.append({'id': name, 'center': center, 'radius': radius, 'color': color})

    for index, name in enumerate(MAIN):
        switch(f'main:{name}', rows['main'][index], 42, 110, int(name not in ('LDDR2', 'LDDR1')))
        lamp(f'mainled:{name}', rows['mainled'][index], 'green' if 4 <= index <= 7 else 'red')
    for name in ('ua', 'kd', 'mk'):
        for bit, center in enumerate(reversed(rows[name])):
            switch(f'{name}:{bit}', center, 25, 56, int(name == 'kd' and bit == 3))
    for name in ('lzdh', 'lzd', 'ld', 'lad', 'lua', 'lk', 'lmd'):
        half = min(4, len(rows[name]) // 2)
        for bit, center in enumerate(reversed(rows[name])):
            lamp(f'{name}:{bit}', center, 'red' if bit % 8 >= half else 'green')
    for index, center in enumerate(rows['lddr']):
        switch(f'lddr:{4-index}', center, 24, 56, 1 - index)
        lamp(f'lddrled:{4-index}', (center[0], 213), ('red', 'green')[index])
    for index, name in enumerate(('run:control', 'run:mode', 'swc', 'swa', 'reset')):
        center = rows['control'][index]
        switch(name, center, 42, 110)
        if index >= 2:
            lamp(('lswc', 'lswa', 'lclr')[index - 2], (center[0], 1368), 'green' if index == 3 else 'red')
    lamp('cy', (1788, 929), 'red')
    lamp('zi', (1788, 952), 'green')
    switch('pulse:start', (1432, 1443), 35, 102)
    switch('pulse:manual', (1567, 1443), 35, 102)
    switch('prog:select', (1628, 1453), 29, 75, 'read')
    switch('reset:button', (1782, 1293), 49, 49)
    switch('ja4', (725, 255), 38, 20)
    switch('ja6', (1576, 715), 20, 38, 1)
    switch('j27', (1864, 856), 38, 20)
    switch('j28', (1930, 856), 38, 20)
    segments = [
        [(22, 15), (24, 13), (51, 13), (53, 15), (49, 19), (26, 19)],
        [(54, 16), (56, 18), (53, 40), (50, 43), (47, 40), (50, 20)],
        [(50, 45), (52, 47), (49, 68), (47, 71), (43, 67), (46, 48)],
        [(12, 71), (16, 67), (41, 67), (45, 71), (43, 73), (14, 73)],
        [(12, 47), (14, 45), (18, 49), (15, 66), (11, 70), (9, 68)],
        [(17, 19), (20, 16), (24, 20), (21, 40), (16, 43), (14, 41)],
        [(16, 44), (20, 41), (46, 41), (49, 44), (45, 47), (19, 47)],
    ]
    digits = {}
    for name, (horizontal, vertical) in zip(('hi', 'lo'), rows['digits'], strict=True):
        left, top = round(horizontal) - 30, max(vertical - 44, 515)
        digits[name] = {
            'rect': [left, top, 60, 89],
            'segments': [[(left + col, top + row) for col, row in segment] for segment in segments],
        }
    return {'image': {'width': SIZE[0], 'height': SIZE[1]}, 'switches': switches, 'leds': leds, 'digits': digits}


def save_json(name, data):
    (OUTPUT / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def make_layout(mapping):
    board = {'x': 0, 'y': 0, 'w': 2200, 'h': 1620, 'frame': [34, 65, 2131, 1480]}
    zones = [
        ('CPLD', 34, 65, 360, 457), ('双端口 RAM', 34, 522, 360, 192), ('外部扩展区', 34, 714, 360, 831),
        ('外部总线', 394, 65, 409, 162), ('内部总线', 803, 65, 270, 162), ('扩展数据输出显示', 394, 227, 281, 182),
        ('总线数据输出显示', 394, 409, 281, 140), ('数据输入并显示', 394, 549, 281, 330),
        ('微地址控制', 394, 879, 281, 149), ('微地址显示', 394, 1028, 281, 252), ('微地址输入', 394, 1280, 281, 265),
        ('低 8 位运算器', 675, 227, 398, 389), ('高 8 位运算器', 1073, 65, 321, 551),
        ('寄存器组', 675, 616, 398, 174), ('PC 计数器', 1073, 616, 321, 174), ('地址寄存器', 675, 790, 352, 171),
        ('RAM 程序存储器', 1027, 790, 367, 171), ('微程序', 675, 961, 719, 584),
        ('铭牌', 1394, 65, 771, 166), ('控制开关', 1394, 231, 771, 278), ('指令寄存器', 1394, 509, 195, 111),
        ('数据输出显示', 1790, 509, 375, 199), ('串行通信口', 2069, 726, 60, 144),
    ]
    svg = ElementTree.parse(OUTPUT / 'vector-panel.svg').getroot()
    assert svg.get('viewBox') == '0 0 2200 1620'
    chips, parts, labels = [], [], []
    for group in svg:
        tag = group.tag.split('}')[-1]
        if tag == 'defs':
            continue
        left, top, rotation = locate(group)
        for element in group.findall('{*}text'):
            horizontal, vertical, angle = locate(element)
            if group is not element:
                horizontal, vertical = rotate(horizontal, vertical, rotation)
                horizontal, vertical = horizontal + left, vertical + top
                angle += rotation
            if element.get('class') != 'model':
                labels.append(dict(x=round(horizontal, 2), y=round(vertical, 2), rotation=angle,
                                   text=element.text, anchor=element.get('text-anchor'), size=float(element.get('font-size'))))
        if tag == 'text':
            labels.append(dict(x=left, y=top, rotation=rotation, text=group.text, anchor=group.get('text-anchor'),
                               size=float(group.get('font-size'))))
        elif tag == 'use':
            kind = group.get('href').lstrip('#')
            if kind == 'cap-horizontal':
                kind, rotation = 'cap', 90
            if kind in ('via', 'cap', 'res', 'transistor', 'screw', 'contact'):
                parts.append(dict(x=left, y=top, kind=kind, rotation=rotation))
        elif tag == 'g':
            title = group.find('{*}title')
            texts = [element.text for element in group.findall('{*}text')]
            kind = group.get('data-kind')
            pins = sum(child.get('href') in ('#leg', '#leg-side') for child in group)
            if title is not None and title.text and pins:
                reference, model = title.text.split(' ', 1)
                socket = next(child for child in group if child.get('fill', '').startswith('url(#socket'))
                width = float(socket.get('width'))
                height = float(socket.get('height'))
                if rotation == 90:
                    left, width, height = left - float(socket.get('y')) - height, height, width
                chips.append(dict(ref=reference, kind=model, x=left, y=top, w=width, h=height,
                                  rotation=rotation, pins=pins, package='DIP'))
            elif kind in ('plcc', 'qfp'):
                package = 'TQFP' if kind == 'qfp' else 'PLCC'
                if package == 'TQFP':
                    left, top, size = left - 36, top - 36, 72
                else:
                    body = next(element for element in group if element.get('fill') == 'url(#lacquer)')
                    size = float(body.get('width'))
                pins = 100 if package == 'TQFP' else 84 if 'DVCC' in texts else 44
                chips.append(dict(ref=group.get('data-name') or texts[-1], kind=texts[0], x=left, y=top,
                                  w=size, h=size, rotation=rotation, pins=pins, package=package))
            elif any((element.get('href') or '').startswith('#post-') for element in group) or kind:
                pins = sum((child.get('href') or '').startswith('#post-') for child in group.iter())
                reference = group.get('data-name') or (texts[0] if texts else '')
                parts.append(dict(ref=reference, kind=kind or 'header', x=left, y=top, rotation=rotation, pins=pins))
            elif any(element.get('fill') == 'url(#nylon)' for element in group):
                form = 'switch' if texts[0] == '开' else 'potentiometer'
                parts.append(dict(ref=texts[0], kind=form, x=left, y=top, rotation=rotation))
    for kind, reference, left, top, width, height in [
        ('trimmer', 'WB1', 226, 1230, 22, 42), ('crystal', 'XTAL1', 1608, 1323, 49, 18),
        ('terminal', 'POWER', 2055, 921, 39, 49), ('serial', '串行通信口', 2069, 726, 60, 144),
        ('diode', 'POWER', 2112, 932, 20, 40),
    ]:
        parts.append(dict(ref=reference, kind=kind, x=left, y=top, w=width, h=height, rotation=0))
    return {'board': board, 'zones': [dict(name=name, x=left, y=top, w=width, h=height) for name, left, top, width, height in zones],
            'ics': chips, 'parts': parts, 'silkscreen': labels, 'controls': mapping}


def locate(element):
    transform = element.get('transform', '')
    position = re.search(r'translate\(([-\d.]+)[ ,]+([-\d.]+)', transform)
    turn = re.search(r'rotate\(([-\d.]+)', transform)
    left, top = map(float, position.groups()) if position else (0, 0)
    return left, top, int(turn.group(1)) if turn else 0


def rotate(horizontal, vertical, angle):
    assert angle % 90 == 0
    for _ in range((angle % 360) // 90):
        horizontal, vertical = -vertical, horizontal
    return horizontal, vertical


def validate(mapping, layout):
    switches = {entry['id']: entry['rect'] for entry in mapping['switches']}
    leds = {entry['id']: entry['center'] for entry in mapping['leds']}
    assert len(switches) == 65 and len(leds) == 87
    assert all(0 <= left <= SIZE[0] - width and 0 <= top <= SIZE[1] - height
               for left, top, width, height in switches.values())
    for entry in mapping['leds']:
        horizontal, vertical = entry['center']
        radius = entry['radius']
        assert radius <= horizontal < SIZE[0] - radius and radius <= vertical < SIZE[1] - radius
    for group, linked, names in [('main', ('mainled',), MAIN), ('kd', ('ld', 'lzd', 'lzdh'), range(8)),
                                 ('mk', ('lmd',), range(24)), ('ua', ('lk', 'lua'), range(6)),
                                 ('lddr', ('lddrled',), (3, 4))]:
        positions = [switches[f'{group}:{name}'] for name in names]
        assert len({top for _, top, _, _ in positions}) == 1
        centers = [round(left + width / 2, 1) for left, _, width, _ in positions]
        for prefix in linked:
            assert centers == [leds[f'{prefix}:{name}'][0] for name in names]
            assert len({leds[f'{prefix}:{name}'][1] for name in names}) == 1
        steps = np.diff(centers)
        if group == 'mk':
            assert np.allclose(steps[7::8], steps[7])
            steps = np.delete(steps, [7, 15])
        assert np.allclose(steps, steps[0])
    for chip in layout['ics']:
        assert chip['rotation'] % 90 == 0
    for label in layout['silkscreen']:
        assert label['rotation'] % 90 == 0
    for digit in mapping['digits'].values():
        left, top, width, height = digit['rect']
        assert len(digit['segments']) == 7
        for polygon in digit['segments']:
            assert all(left <= horizontal < left + width and top <= vertical < top + height for horizontal, vertical in polygon)
    print({name: len(values) for name, values in (mapping | layout).items() if isinstance(values, list)})


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--map-only', action='store_true')
    args = parser.parse_args()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    mapping = make_map()
    if args.map_only:
        save_json('map.json', mapping)
        raise SystemExit(0)
    layout = make_layout(mapping)
    validate(mapping, layout)
    save_json('map.json', mapping)
    save_json('layout.json', layout)
