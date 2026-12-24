import json
import random
from html import escape
from pathlib import Path


assets = Path(__file__).resolve().parents[1] / 'public' / 'skeuo'
panel = json.loads((assets / 'map.json').read_text())
switches = {item['id']: item['rect'] for item in panel['switches']}
leds = {item['id']: item['center'] for item in panel['leds']}
randomizer = random.Random(2012)
art = []
emit = art.append
ink = '#f6f4db'


def group(left=0, top=0, rotation=0):
    emit(f'<g transform="translate({left:g} {top:g}) rotate({rotation})">')


def end():
    emit('</g>')


def use(symbol, left, top, rotation=0):
    emit(f'<use href="#{symbol}" transform="translate({left:g} {top:g}) rotate({rotation})"/>')


def rect(left, top, width, height, fill, radius=0, stroke='none', weight=1):
    emit(f'<rect x="{left:g}" y="{top:g}" width="{width:g}" height="{height:g}" rx="{radius}" fill="{fill}" stroke="{stroke}" stroke-width="{weight}"/>')


def outline(left, top, width, height, weight=1.5):
    rect(left, top, width, height, 'none', 0, ink, weight)


def circle(left, top, radius, fill, stroke='none', weight=1):
    emit(f'<circle cx="{left:g}" cy="{top:g}" r="{radius}" fill="{fill}" stroke="{stroke}" stroke-width="{weight}"/>')


def path(data, stroke=ink, width=1.5, fill='none'):
    emit(f'<path d="{data}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>')


def label(left, top, text, size=12, align='middle', rotation=0, color=ink, style='silk'):
    emit(f'<text transform="translate({left:g} {top:g}) rotate({rotation})" class="{style}" text-anchor="{align}" font-size="{size}" fill="{color}">{escape(str(text))}</text>')


def gradient(name, colors, horizontal=False):
    axis = 'x2="1" y2="0"' if horizontal else 'x2="0" y2="1"'
    emit(f'<linearGradient id="{name}" {axis}>')
    for index, color in enumerate(colors.split()):
        emit(f'<stop offset="{index / (len(colors.split()) - 1):.3f}" stop-color="#{color}"/>')
    emit('</linearGradient>')


def definitions():
    emit('''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2200 1620" width="2200" height="1620">
<title>DVCC-2012 计算机组成原理实验箱</title>
<defs>
<style>
.silk {font-family:"Times New Roman","Songti SC","SimSun",serif;font-weight:700}
.model {font-family:"Arial Narrow",Arial,sans-serif;font-weight:500}
.legend {font-family:"Kaiti SC","STKaiti","Songti SC",serif;font-weight:700}
.mark {font-family:"Times New Roman",serif;font-weight:600;letter-spacing:.5px}
</style>
<radialGradient id="mask" cx="51%" cy="46%" r="77%">
<stop stop-color="#164373"/><stop offset=".57" stop-color="#104b77"/><stop offset=".84" stop-color="#065b83"/><stop offset="1" stop-color="#0c4666"/>
</radialGradient>
<radialGradient id="gold" cx="34%" cy="28%"><stop stop-color="#fff9d1"/><stop offset=".54" stop-color="#ffdc66"/><stop offset=".85" stop-color="#9f6129"/><stop offset="1" stop-color="#eedc9e"/></radialGradient>
<radialGradient id="solder" cx="29%" cy="30%" r="72%"><stop stop-color="#fffce2"/><stop offset=".46" stop-color="#c8c3aa"/><stop offset=".76" stop-color="#605e55"/><stop offset="1" stop-color="#e8daba"/></radialGradient>
<radialGradient id="ceramic" cx="38%" cy="25%" r="80%"><stop stop-color="#fffff1"/><stop offset=".48" stop-color="#d5eabd"/><stop offset=".82" stop-color="#90b183"/><stop offset="1" stop-color="#455143"/></radialGradient>
<pattern id="dust" width="137" height="137" patternUnits="userSpaceOnUse">
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".81" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
<rect width="137" height="137" filter="url(#grain)"/>
</pattern>''')
    gradient('metal', '49463c f9f2cc fffef4 b2ad9c 666353 aca496 302e2a')
    gradient('nickel', '504c43 878376 fff7d7 f1ede0 968d74 373730', True)
    gradient('nylon', 'ffffef f7f3d6 ece2c7 c6b798 7b7062')
    gradient('paint', '383837 54514c 44433e 393936 262522')
    gradient('ic', '454544 3e3e3b 363735 32322f 2e2e2b', True)
    gradient('ic-vertical', '2e2e2b 32322f 363735 3e3e3b 454544')
    gradient('socket-vertical', '5c5b58 282824 242424 151513 090909', True)
    gradient('socket', '5c5b58 282824 242424 151513 090909')
    gradient('blue', '465ea1 2d4991 254284 1b3170')
    gradient('resistor', '3e687c 82c3d7 e9fcff 7eacba 486875', True)
    gradient('yellow', 'fff5b3 ffe047 ffdb25 cd9f0f 885414')
    gradient('red', 'ffb98d d15b49 a43b2a 681c18')
    gradient('lacquer', 'f9f9f2 b6b6ac 797979 43423c 918c76 625f54')
    emit('''<g id="leg"><rect x="-4" y="-5" width="9" height="14" rx="1.5" fill="#090904"/>
<rect x="-3.8" y="-5" width="7.6" height="12" rx="1.3" fill="url(#nickel)"/>
<path d="M-4-3H4V4L3 6H-3L-4 4Z" fill="url(#metal)"/><path d="M-3 0H3" stroke="#fff9de" opacity=".76"/></g>
<g id="leg-side"><rect x="-4" y="-3" width="8" height="10" rx="1" fill="#100f0d"/>
<rect x="-3.6" y="-4" width="7.2" height="10" rx=".9" fill="url(#nickel)"/>
<path d="M-3 -3V5" stroke="#fff9de" stroke-width=".8"/></g>
<g id="cap"><rect x="-9" y="-20" width="18" height="39" stroke="#efe9dc" stroke-width="1.7" fill="none"/>
<circle cy="13" r="4" fill="url(#solder)"/><path d="M0 12V-8" stroke="#dad6c0" stroke-width="3"/>
<ellipse cx="2" cy="-4" rx="7" ry="12" fill="#08111a" opacity=".5"/>
<ellipse cy="-7" rx="6" ry="11" fill="url(#ceramic)"/></g>
<g id="cap-horizontal">
<rect x="-19" y="-9" width="39" height="18" stroke="#efe9dc" stroke-width="1.7" fill="none"/>
<circle cx="-12" cy="1" r="3.6" fill="url(#solder)"/><circle cx="12" cy="1" r="3.6" fill="url(#solder)"/>
<path d="M-12 1L-8 -6H8L12 1" fill="none" stroke="#dad6c0" stroke-width="2.1"/>
<ellipse cx="2" cy="-2" rx="12" ry="7" fill="#08111a" opacity=".5"/>
<ellipse cy="-6" rx="11" ry="6" fill="url(#ceramic)"/></g>
<g id="res"><path d="M0-16V16" stroke="#d9d9c0" stroke-width="2"/>
<circle cy="-17" r="3.5" fill="url(#solder)"/><circle cy="17" r="3.5" fill="url(#solder)"/>
<rect x="-4" y="-11" width="8" height="22" rx="3" fill="url(#resistor)" stroke="#22323a" stroke-width=".8"/>
<path d="M-4-7H4M-4-4H4M-4 1H4" stroke="#28313a" stroke-width="2"/><path d="M-4 7H4" stroke="#76533a" stroke-width="2"/></g>
<g id="transistor"><path d="M-18 12V6A18 18 0 0 1 18 6V12Z" fill="none" stroke="#edeada" stroke-width="1.7"/>
<circle cx="-11" cy="5" r="3" fill="url(#solder)"/><circle cx="11" cy="5" r="3" fill="url(#solder)"/>
<rect x="-10" y="-10" width="20" height="19" rx="3" fill="url(#socket)"/><path d="M-10 -7A10 9 0 0 1 10 -7Z" fill="url(#paint)" stroke="#151413"/></g>
<g id="via"><circle r="3.2" fill="#6f96a5" opacity=".68"/><circle r="2.1" fill="#0a395d"/></g>
<g id="contact"><circle cy="2" r="15" fill="#101416" opacity=".65"/><circle r="14" fill="url(#gold)" stroke="#f3f0ca" stroke-width="1.5"/>
<circle r="8.3" fill="#563615" stroke="#f6df74" stroke-width="1.4"/><circle cy="-1" r="6.7" fill="#2b1c0a"/></g>
<g id="screw"><circle cx="1" cy="2" r="16" fill="#0e1b29" opacity=".72"/><circle r="14.4" fill="url(#lacquer)" stroke="#373839"/>
<circle r="11.5" fill="url(#solder)" stroke="#fff0cd"/><path d="M-7-2H-2V-7H2V-2H7V2H2V7H-2V2H-7Z" fill="#332b24" stroke="#ede8d9" stroke-width=".6"/></g>''')
    for color in ['red', 'yellow', 'socket', 'nylon']:
        # Rows may run in either direction. All posts rise towards the same
        # edge of the board, independently of the plastic strip's orientation.
        for suffix, width, height in [('', 12, 14), ('-vertical', 14, 12)]:
            emit(f'<g id="post-{color}{suffix}">')
            rect(-width/2, 2-height/2, width, height, '#051119aa', 2)
            rect(-width/2, -1-height/2, width, height, f'url(#{color})', 1.5, '#201b1322')
            rect(-2.6, -4, 5.2, 6, '#352e24', 1)
            rise = 9 if suffix else 10
            rect(-1.7, -rise, 3.4, rise, 'url(#nickel)', .4)
            rect(-1.7, -rise, 3.4, 2.5, '#e3d9ba')
            end()
    emit('</defs>')


def substrate():
    rect(0, 0, 2200, 1620, 'url(#mask)')
    routes = []
    vias = []
    for left, right, top, bottom in [(50, 386, 102, 1514), (402, 1365, 102, 1416), (1399, 2144, 157, 1314)]:
        for start in range(top, bottom - 45, 33):
            for column in range(left, right - 164, 230):
                origin = column + randomizer.randrange(42)
                turn = randomizer.randrange(30, 115)
                rise = randomizer.choice((-1, 1)) * randomizer.randrange(13, 51)
                length = min(right - origin - abs(rise) - turn, randomizer.randrange(65, 335))
                for lane in range(randomizer.randrange(2, 8)):
                    level = start + 4 * lane
                    offset = turn + lane * 2
                    routes.append(f'M{origin} {level}h{offset}l{abs(rise)} {rise}h{length - 2*lane}')
                    if lane % 3 == 0:
                        vias.append((origin, level))
    for color, width in [('#081e4980', 4), ('#357ea07a', 2.4), ('#0c3e6a9f', 1.6)]:
        path(''.join(routes), color, width)
    for left, top in vias:
        use('via', left, top)
    outline(34, 65, 2131, 1480, 2.7)
    path('M394 65V1545M675 227V1545M803 65V227M1073 65V791M1394 65V1545M1027 791V961M1589 509V620M1790 509V708M34 522H394M34 714H394M394 227H1394M394 409H675M394 549H675M394 879H675M394 1028H675M394 1280H675M675 616H1394M675 790H1394M675 961H1394M1394 231H2165M1394 509H2165M1394 620H1589M1790 708H2165', ink, 2.55)
    for left, top in [(89,18),(1060,18),(2104,18),(19,797),(2179,797),(89,1591),(1060,1591),(2104,1591)]:
        use('screw', left, top)
    for left, top, title in [
        (150,688,'双 口 R A M'),(213,885,'8 2 5 9 中断'),(203,1037,'8 2 5 3 定时／计数器'),
        (211,1400,'0809   模数转换'),(257,1511,'0832   数模转换'),(43,1538,'外 部 扩 展 区'),
        (400,223,'外 部 总 线'),(814,223,'内 部 总 线'),(400,404,'扩 展 数 据 输 出 显 示'),(400,545,'总 线 数 据 显 示'),
        (400,875,'数 据 输 入 并 显 示'),(400,1023,'微 地 址 控 制'),(400,1275,'微 地 址 显 示'),(400,1540,'微 地 址 输 入'),
        (680,610,'低 8 位 运 算 器'),(1078,610,'高 8 位 运 算 器'),(684,784,'寄 存 器 组'),(1078,784,'PC 计 数 器'),
        (923,810,'总 线 地 址 显 示'),(684,956,'地 址 寄 存 器'),(1033,956,'RAM  程 序 存 储 器'),(682,1540,'微 程 序'),
        (1452,615,'指 令 寄 存 器'),(1798,700,'数 据 输 出 显 示'),(2054,893,'串行通信口')]:
        label(left, top, title, 14, 'start')
    group(1467, 161)
    circle(0, 0, 27, 'none', ink, 3)
    path('M-27 0L0-27L27 0L0 27ZM-8 -13V13H8V-13M-8 0H8', ink, 4)
    label(33, 24, '®', 18)
    end()
    for top, title in [(121,'焊'),(161,'调'),(201,'检')]:
        label(1583, top, title, 21)
        rect(1599, top-16, 51, 17, ink, 8)
    label(1801, 122, '计 算 机 组 成 与 系 统 结 构', 22, style='legend')
    label(1810, 163, '启 东 计 算 机 厂 有 限 公 司', 27, style='legend')
    label(1803, 207, 'www.dvcc.com.cn', 32, style='mark')


def chip(left, top, reference, model, count=20, height=32, rotation=0):
    width = count * 6
    group(left, top, rotation)
    emit(f'<title>{reference} {model}</title>')
    if rotation == 90:
        # Local +x now points down the panel. Leave both rows of leads
        # visible and project the socket's front wall below the short edge.
        rect(3, -11, width+14, height+17, '#00111e55', 5)
        rect(4, -9, width+9, height+16, '#00081563', 4)
        outline(1, -8, width+6, height+16)
        rect(0, -7, width+10, height+14, 'url(#socket-vertical)', 3, '#0d0c0b')
        rect(1, -6, width+3, height+12, '#181814', 2)
        for lead in range(count//2):
            use('leg-side', 6+12*lead, -1, 180)
            use('leg-side', 6+12*lead, height-1)
        rect(0, 0, width+4, height, '#11100d', 2.5, '#0d0e0d')
    else:
        rect(-3, -1, width+14, height+27, '#00111e33', 7)
        rect(2, 0, width+7, height+24, '#00081563', 5)
        outline(-2, 0, width+4, height+13)
        rect(0, 0, width+1, height+18, 'url(#socket)', 3, '#0d0c0b')
        rect(2, 2, width-3, height+10, '#13130f', 2)
        for lead in range(count//2):
            use('leg', 6+12*lead, 1, 180)
            use('leg', 6+12*lead, height+4)
        rect(0, -1, width, height+5, '#11100d', 2.5, '#0d0e0d')
    face = 0 if rotation else -3
    rect(0, face, width, height, 'url(#paint)', 2.1, '#161613', .8)
    rect(1, face+1, width-2, height-2.5, 'url(#ic-vertical)' if rotation else 'url(#ic)', 1.9)
    path(f'M1.5 2V{height-2}' if rotation else f'M2 -1.5H{width-3}', '#979689', .6)
    middle = height/2 + face
    path(f'M0 {middle-5}a5 5 0 0 1 0 10', '#181915', 1.1, '#242521')
    if count > 8:
        circle(width-11, middle, height*.115, '#1c1c19', '#5d5b52', .7)
    circle(8, height+face-7, 1.6, '#1a1a17')
    brand = 'TI   '+randomizer.choice(['9418N','89A7','B9D4','C218N','8129','PI4H2','716AS'])
    if '181' in model:
        brand = 'MALAYSIA   9145XS' if model.startswith('SN') else 'NS  SM247AB'
    if 'GAL' in model:
        brand = 'LATTICE'
    if model.startswith('D8'):
        brand = 'NEC   JAPAN'
    if reference.startswith('UB'):
        brand = 'NS   SB9118'
    if model.startswith('SD'):
        brand = 'S.D   507N'
    if model.startswith('K6'):
        brand = '2UTY6573J   1022H'
    if model.startswith('IDT'):
        brand = 'IDT   2091D'
    size = 10 if height < 40 else 15
    tone = '#d3d1bd' if height > 40 else randomizer.choice(['#aba897','#a39e8e','#948f81','#c1bcaa'])
    if model == 'NE555':
        label(width/2, middle+3, model, 9, color=tone, style='model')
    elif model.startswith('AT28'):
        for side in (22,width-22):
            circle(side, middle, 7, '#2b2b29', '#494944', .6)
        for index, marking in enumerate(['ATMEL','AT28C16','15PC','1808']):
            label(width/2-15+10*index, middle, marking, 10, rotation=-90, color='#b4ae99', style='model')
    else:
        size = min(size, (width - 18) / (len(model) * .62))
        label(width/2, middle-2, brand, size*.78, color=tone, style='model')
        label(width/2, middle+size, model, size, color=tone, style='model')
    if reference == 'U6':
        label(-4, height+10, reference, 10, 'end')
    elif rotation:
        label(width+22, middle, reference, 10, rotation=-90)
    elif reference not in ('U20','U21','U22','U34','U33','U36','U33′','U29','U15','U16'):
        label(3, height+29, reference, 11, 'start')
    end()


def chips():
    for data in [
        (84,574,'U4','IDT7132',48,63),(162,784,'U3','D8259AC-2',28,62),
        (171,923,'U2','D8253C-2',24,62),(99,1079,'U1','D8255AC-2',40,62),
        (260,1228,'UB42','74LS04N',14),(178,1299,'UB5','ADC0809CCN',28,62),
        (97,1447,'UB41','LM324N',14),(225,1447,'UB4','DAC0832',20),
        (429,243,'U62','SD74LS240E'),(513,412,'U61','SD74LS240E'),(519,555,'U51','SN74LS245N'),
        (401,888,'U15','SN74LS74N',14),(548,888,'U16','SN74LS74N',14),
        (401,948,'U12','SN74LS244N'),(548,948,'U14','SN74LS74N',14),
        (448,1078,'U56','SN74LS245N'),(448,1134,'U13','SN74LS244N'),
        (405,1198,'UA11','SN74LS244N'),(535,1198,'UA10','SN74LS244N'),
        (1252,89,'U49','SN74LS08N',14),(1252,155,'U35','SN74LS04N',14),
        (772,251,'UA12','SN74LS00N',14),(933,251,'UA7','SN74LS244N'),
        (741,331,'U34','DM74LS299N'),(933,331,'U33','SN74LS245N'),
        (1083,331,'U36','GAL16V8D'),(1243,331,'U33′','SN74LS245N'),
        (720,391,'U32','SN74LS181N',24,61),(906,391,'U31','DM74LS181N',24,61),
        (1079,391,'U32′','DM74LS181N',24,61),(1246,391,'U31′','SN74LS181N',24,61),
        (741,490,'U30','SN74LS273N'),(921,490,'U29','SN74LS273N'),(921,552,'UA9','SN74LS215N'),
        (1087,528,'U30′','SN74LS273N'),(1253,528,'U29′','SN74LS273N'),
        (741,633,'UA5','SN74LS245N'),(921,633,'U43','SN74LS374N'),
        (741,704,'U41','SN74LS374N'),(921,704,'U42','SN74LS374N'),
        (1253,625,'U40','SN74LS245N'),(1101,702,'U39','SN74LS161N',16),(1253,702,'U38','SN74LS161N',16),
        (705,882,'U60','SN74LS245N'),(863,882,'U37','SN74LS273N'),(1121,826,'U52','K6264CPL-70LL',28,61),
        (686,1081,'U57','SN74LS244N'),(844,1081,'U26','SN74LS138N',16),(955,1081,'U58','SN74LS244N'),
        (1119,1081,'U28','SN74LS138N',16),(1237,1081,'U59','SN74LS244N'),
        (727,1159,'U23','SN74LS273N'),(953,1159,'U24','SN74LS273N'),(1106,1159,'U27','HD74LS175P',16),(1234,1159,'U25','GAL16V8D'),
        (702,1228,'U17','AT28C16',24,61),(951,1228,'U18','AT28C16',24,61),(1187,1228,'U19','AT28C16',24,61),
        (708,1333,'U20','SN74LS244N'),(955,1333,'U21','SN74LS244N'),(1194,1333,'U22','SN74LS244N'),
        (1417,544,'U62A','SN74HC273N'),(1628,544,'U64','SN74HC245N'),(1419,626,'UA13','SN74HC244N'),
        (1419,682,'UA3','SN74LS157N',16),(1628,651,'U63','SN74LS244N'),(1650,720,'UA2','SN74LS157N',16),
        (1838,620,'U53','GAL16V8D'),(2000,620,'U54','GAL16V8D'),(1823,720,'UA4','SN74LS157N',16),(1952,720,'UA1','SN74LS157N',16),
        (1853,914,'U55','SN74HC02N',14),(1403,972,'U9','SN74LS245N'),(1575,972,'U5','SN74LS244N'),
        (1403,1079,'U7','SN74LS244N'),(1575,1079,'U11','SN74LS244N'),(1403,1149,'U4′','SN74LS245N'),
        (1575,1149,'U6','SN74HC244N'),(1403,1219,'U3′','SN74LS244N'),(1403,1294,'U2′','SN74LS244N'),
        (1940,1000,'U45','SN74LS175N',16,32,90),(1983,1024,'U49′','SN74LS139N',16),
        (1983,1081,'U47','DM74LS123N',16),(2098,1144,'U46','NE555',8,32,90),
        (2098,1242,'U10','MAX232',16,32,90),(1517,1411,'U8','74LS04N',14,32,90)]:
        chip(*data)


def socket(left, top, size, name, reference, pins):
    emit(f'<g data-kind="plcc" data-name="{reference}" transform="translate({left} {top})">')
    rect(3, 6, size+5, size+5, '#00091880', 6)
    rect(0, 0, size, size+5, '#171616', 5)
    rect(0, 0, size, size, 'url(#lacquer)', 5, '#1b1611', 2)
    rect(4, 4, size-8, size-8, '#252220', 4)
    for angle in range(0, 360, 90):
        emit(f'<g transform="rotate({angle} {size/2} {size/2})">')
        for pin in range(pins):
            position = 20 + pin * (size - 40) / (pins - 1)
            rect(position-2, 5, 4, 13, 'url(#metal)', 1)
        path('M6 5l10 10', '#12120f', 4)
        end()
    rect(16, 16, size-32, size-32, 'url(#socket)', 2, '#080806')
    rect(19, 19, size-38, size-38, '#252526')
    label(size/2, size*.56, name, 29, style='mark', color='#ece8db')
    if name == 'DVCC':
        label(size/2, size*.71, 'Cjh 2012', 19, style='mark', color='#ccc9b6')
    if reference == 'U58':
        label(size+5, 12, reference, 10, 'start')
    else:
        label(4, size+17, reference, 12, 'start')
    end()


def header(left, top, count, title, color='socket', rotation=0, *, ref='', parent_angle=0):
    emit(f'<g data-kind="header" data-name="{ref or title}" transform="translate({left} {top}) rotate({rotation})">')
    outline(-6, -8, 12*count, 16)
    angle = rotation + parent_angle
    symbol = 'post-' + color + ('-vertical' if angle else '')
    for pin in range(count):
        use(symbol, pin*12, 0, -angle)
    if title:
        label(12*count+1, 6, title, 11, 'start')
    end()


def jumper(left, top, title, rotation=0, color='nylon'):
    emit(f'<g data-kind="jumper" data-name="{title}" transform="translate({left} {top}) rotate({rotation})">')
    header(-12, 0, 3, '', color, parent_angle=rotation)
    rect(-18, -9, 24, 19, 'url(#socket)', 1, '#0d0c0a')
    rect(-16, -8, 20, 3, '#45433d')
    for offset in (-12,0):
        rect(offset-2, -3, 5, 6, '#131414', 1, '#55564f', .7)
    end()


def cpld():
    emit('<g data-kind="qfp" data-name="EPM240T100" transform="translate(211 337)">')
    for angle in (0, 90, 180, 270):
        group(0, 0, angle)
        for index in range(25):
            offset = (index - 12) * 2.8
            reach = 53 + (index % 5) * 5
            turn = round(offset*1.85)
            trace = f'M{offset:g} -40V-{reach}l{turn} -{abs(turn)}V-124'
            path(trace, '#052d58', 2.5)
            path(trace, '#397fa1', 1.1)
            rect(offset-1.05, -48, 2.1, 12, '#b7b4a5', .45)
            rect(offset-.78, -46, 1.56, 11, 'url(#metal)', .35)
        end()
    rect(-35, -34, 74, 75, '#00121c90', 4)
    rect(-36, -36, 72, 72, '#181918', 3, '#121310')
    rect(-34, -35, 68, 68, 'url(#ic)', 2)
    circle(27, 26, 3.8, '#1d1e1b', '#525149', .55)
    label(0,-10,'ALTERA',10,color='#b6b4a5',style='mark')
    label(0,2,'MAX II',11,color='#bebba9',style='mark')
    label(0,14,'EPM240T100C5',7,color='#c5bda6',style='model')
    label(0,23,'TAIWAN',6,color='#aea691',style='model')
    label(0,61,'EPM240T100',12)
    end()
    label(211,424,'CPLD  大规模可编程区',14)
    for left, top, angle, title in [(60,185,0,'CJ1'),(173,185,0,'CJ0'),(286,185,0,'CJ9'),
            (60,494,0,'CJ4'),(173,494,0,'CJ5'),(286,494,0,'CJ6'),
            (61,242,90,'CJ2'),(61,352,90,'CJ3'),(368,242,90,'CJ8'),(368,352,90,'CJ7')]:
        header(left, top, 8, '', 'socket', angle, ref=title)
        group(left, top, angle)
        direction = -1 if top == 494 or (left == 61 and angle) else 1
        label(67 if title == 'CJ9' else 43, -17*direction+3, title, 10)
        for index in range(8):
            group(index*12, direction*27)
            outline(-5,-11,10,22,1)
            for offset in (-6, 6):
                rect(-3.8,offset-3.5,7.6,7,'url(#metal)',.8)
            rect(-3.2,-6,6.4,12,'#43443d',.6,'#22241e',.4)
            path('M-3 -5H3M-3 5H3', '#d2cec0', 1.4)
            end()
        end()
    rect(48,94,94,62,'url(#socket)',3,'#10110f',2)
    rect(55,100,80,44,'#0c0c0b',2,'#33322c',2)
    for index in range(5):
        for top in (116,130):
            rect(67+index*13,top,3.8,4,'url(#metal)')
    for left in (96, 289):
        path(f'M{left} 77h11', '#0a3b63', 3)
    for left in (170,193,243,268):
        rect(left-5, 130, 11, 21, 'url(#metal)', 1)
        rect(left-5, 135, 11, 10, '#dfbd5d', 1)
        outline(left-7,128,15,25,1)
    rect(209, 129, 21, 21, 'url(#socket)', 2)
    rect(287, 127, 33, 25, 'url(#metal)', 3, '#333')
    rect(288, 128, 31, 21, 'url(#lacquer)', 4)
    label(304,165,'50 MHz',10)
    use('res',304,109,90)
    for left,top in [(377,115),(371,812)]:
        group(left,top)
        rect(-11,-18,22,60,'url(#nylon)',1,'#242623')
        rect(-7,-13,14,31,'#0b0c0a',1)
        rect(-6,-10,12,16,'url(#socket)',1)
        circle(0,33,5,'url(#solder)')
        label(-19,-4,'开',11)
        end()


def peripherals():
    for left, top, count, name in [(99,556,3,'R'),(99,675,3,'L'),(92,811,2,'INT'),(92,842,2,'IR0'),
        (81,936,2,'OUT0'),(81,967,2,'OUT1'),(81,998,2,'OUT2'),(130,967,2,'CLK'),
        (83,1246,2,'EOC'),(137,1246,2,'0809CLK'),(1429,928,2,'H24')]:
        header(left,top,count,'','nylon')
        label(left+(count-1)*6,top+21,name,11)
    header(73,1458,2,'','nylon',90)
    label(74,1491,'DAOUT',11)
    for left,top,content in [(151,568,'YA0 ───── YA7'),(291,568,'D7R ─── D0R'),(273,696,'D0L ───── D7L'),(116,1071,'PA7 ───── PA0'),
                            (245,1071,'PB7 ───── PB0'),(116,1208,'PC7 ───── PC0'),(420,91,'A7 ───── A0'),(620,91,'X7 ───── X0'),
                            (875,91,'I7 ───── I0'),(560,235,'KB7 ───── KB0'),(581,275,'KBUS0'),(581,315,'KBUS1'),(1265,322,'ALUO1')]:
        label(left,top,content,10,'start')
    for index, title in enumerate(['RD','WR','AD1','AD0','Y2']):
        label(463 + index*12,165,title,10,'end',-90)
    for left,top,name,angle in [(706,648,'JA1',90),(1131,648,'JA2',90),(725,294,'JA3',0),
                                (1576,653,'JA5',90),(642,1138,'JA8',90)]:
        jumper(left,top,name,angle,'red')
        if name=='JA3':
            label(left-20,top+4,name,10,'end')
        else:
            label(left,top+30,name,10)
    for left, top, value in [(1612,646,'接 通'),(1612,670,'高 阻'),(1612,709,'微 控'),(1612,732,'手 动'),
                             (1156,643,'接通'),(1156,666,'高阻'),(726,642,'接通'),(726,666,'高阻'),(722,315,'高阻  接通')]:
        label(left, top, value, 11)
    for index in range(3):
        left = 1270 + index*34
        jumper(left,272,['ZI2','CN4','CI0'][index],0)
        label(left,293,['ZI2','CN4','CI0'][index],10)
    for left in (1280,1335):
        use('transistor',left,234)
    for index, title in enumerate(['TS1 T1','TS2 T2','TS3 T3','TS4 T4 SD','H24 SP H23']):
        left = 1732 + index * 66
        jumper(left,796,'J'+str(20+index))
        label(left+19,799,'J'+str(20+index),10,'start')
        for pin, word in enumerate(title.split()):
            label(left-13+pin*14,806,word,10,'end',-90)
    for index, title in enumerate(['W/R OUTWR','Y2 LEDB','16BIT ZID 8BIT','16BIT CN4 8BIT','SP SD']):
        left = 1732 + index * 66
        if index<2:
            jumper(left,856,'J'+str(25+index))
        if index==4:
            header(left-6,856,2,'','nylon')
        if index not in (2,3):
            label(left+19,859,'J'+str(25+index),10,'start')
        for pin, word in enumerate(title.split()):
            label(left-11+pin*14,870,word,10,'end',-90)
    for index, values in enumerate([('TS1','TS2','TS3','TS4','LDAR'),('CE','WE','CLR','SP')]):
        for pin, word in enumerate(values):
            label(1430+pin*12,784+index*80,word,10,'start',-90)
    for top, count in [(275,4),(378,8)]:
        header(1410,top,count,'','nylon',90)
    for left,top,title in [(1413,260,'K17'),(1413,329,'K14'),(1413,360,'K13'),(1413,487,'K6')]:
        label(left,top,title,10)
    for left, top, value in [(229,1224,'WB1'),(1632,1352,'XTAL1'),(2065,980,'POWER')]:
        label(left,top,value,11)
    rect(226,1230,22,42,'url(#blue)',2,'#8bbfd3')
    circle(238,1236,6,'url(#gold)')
    path('M233 1236H243','#3d3120',2)
    label(237,1285,'10K',11)
    rect(1610,1326,50,18,'#00111e70',8)
    rect(1608,1323,49,18,'url(#metal)',8,'#3e413e')
    rect(1609,1321,47,16,'url(#nickel)',7,'#716d60',.7)
    rect(1611,1322,43,13,'#cabda1',6,'#e6deca',.9)
    path('M1617 1324H1648', '#f2e9d5', .8)
    outline(2055,921,39,49)
    for top in (933,958):
        circle(2075,top,9,'url(#solder)')
    path('M2122 916V994','#b3ad93',4)
    rect(2112,932,20,40,'url(#socket)',4,'#111')
    rect(2112,962,20,4,'#b9b7a9')
    for top in (916,994):
        circle(2122,top,8,'url(#solder)')


def passives():
    for left,top,name in [
        (382,618,'C1'),(151,826,'C2'),(332,958,'C3'),(356,1116,'C4'),(358,1248,'C5'),(363,1330,'C6'),(364,1465,'C7'),
        (413,270,'C55'),(488,438,'C54'),(500,580,'C53'),(514,907,'C15'),(644,907,'C16'),(531,970,'C52'),(644,970,'C14'),
        (420,1097,'C13'),(420,1158,'C12'),(665,1216,'C48'),(877,356,'C50'),(1375,356,'C49'),
        (875,516,'C50'),(1056,516,'C46'),(1056,578,'C64'),(1228,552,'C47'),
        (875,657,'C51'),(1056,657,'C45'),(875,728,'C59'),(1056,728,'C43'),(1210,728,'C41'),(1365,728,'C58'),
        (844,902,'C40'),(1006,902,'C57'),(1306,864,'C42'),(826,1105,'C38'),(1092,1105,'C37'),(1375,1105,'C36'),
        (871,1181,'C35'),(931,1181,'C34'),(1217,1181,'C33'),(872,1260,'C32'),(1123,1260,'C31'),(1355,1260,'C30'),
        (846,1357,'C29'),(1093,1357,'C28'),(1337,1357,'C27'),(1570,569,'C39'),(1770,569,'C61'),(1770,674,'C60'),(1770,743,'C62'),
        (1980,641,'C44'),(1715,993,'C22'),(1751,1050,'C25'),(1715,1102,'C21'),(1542,1171,'C20'),(1542,1241,'C19'),
        (1542,1316,'C18'),(1570,1261,'C8'),(2095,1045,'C24'),(2095,1103,'C23')]:
        use('cap',left,top)
        label(left,top+30,name,10)
    for left,top,name in [(1139,308,'C56'),(1600,951,'C26'),(1579,1330,'C1'),(1684,1330,'C2'),(2022,1153,'C11'),(2022,1175,'C9')]:
        use('cap-horizontal',left,top)
        if name=='C26':
            label(left+24,top+4,name,10,'start')
        elif name in ('C1','C2'):
            label(left,1352,name,10)
        else:
            label(left-24,top+4,name,10,'end')
    for left,top in [(82,1112),(1713,1274),(2125,1040),(2028,1198),(2127,1250),(2127,1274),(2127,1298),(2127,1322)]:
        circle(left+1,top+4,11,'#080808')
        circle(left,top,10,'#343839','#111',2)
        circle(left,top-2,8,'url(#metal)')
        path(f'M{left-4} {top-2}h8m-4 -4v8','#786b56',1)
    for index, title in enumerate(('RP1','RP2')):
        left = 1842+index*270
        label(left-26,530,title,12,'end')
        for row in range(8):
            use('res',left,527+row*11,90)
        outline(left-10,521,20,88)
    for left,top,count,spacing,first in [(409,646,24,10.9,80),(428,1405,18,12.4,104),(1102,265,4,24,59)]:
        for index in range(count):
            offset = left+index*spacing
            use('res',offset,top)
            if top!=646 or offset<490 or offset>541:
                label(offset+3,top-21,'R'+str(first-index),9,'start',-90)
    for left,top in [(720,733),(1104,652),(1691,816),(1691,860),(1691,905),(1828,932),(1712,1325),(1727,1325),
                     (2120,1164),(2141,1164),(1464,1421),(1464,1466),(1536,1421),(1536,1466),(1681,1430)]:
        use('res',left,top)
    for left,top in [(889,249),(1626,1049),(1626,1068),(1905,974),(1626,1403),(2122,1474),(2122,1487),(2122,1500)]:
        use('res',left,top,90)
    for left in (584,596,608):
        for top in (1102,1159):
            use('res',left,top)
    for left in (1838,1918,1997):
        for top in (1420,1465):
            use('res',left,top)
    for top in (1381,1419,1457):
        use('transistor',2120,top)


def fittings():
    socket(1509, 766, 169, 'DVCC', 'U50  PLD1', 21)
    socket(1768, 985, 108, 'Pass', 'U48', 11)
    socket(1584, 1204, 108, 'Pass', 'U58', 11)
    for left, top, tip, title in [(1766,1171,'M15 -26L6 -13','W2  22K'),(1900,1171,'M16 21L7 8','W1  10K'),(107,1334,'M6 23L2 9','W3')]:
        group(left, top)
        circle(6, 8, 38, '#000a1477')
        circle(0, 3, 36, 'url(#nylon)', '#817468')
        circle(0, 0, 32, 'url(#nylon)')
        circle(0, -3, 26, 'url(#blue)', '#fff8e7', 4)
        path(tip, '#fffcee', 5)
        label(0, 52, title, 12)
        end()
    for left, top, count, title, color in [
        (425,104,8,'EXA','red'),(460,145,5,'KZ','red'),(624,104,8,'EXJ1','yellow'),(624,146,8,'EXJ2','yellow'),(624,187,8,'EXJ3','yellow'),
        (880,104,8,'BUS2','yellow'),(880,146,8,'BUS1','yellow'),(880,187,8,'BUS3','yellow'),
        (564,249,8,'','yellow'),(564,292,8,'','yellow'),(1260,306,8,'','yellow'),
        (166,555,8,'J3','red'),(283,555,8,'J6','yellow'),(283,677,8,'','yellow'),(87,742,5,'JP1','socket'),(178,742,5,'J15','red'),(278,742,8,'J20','yellow'),
        (117,1057,8,'J1','nylon'),(245,1057,8,'J2','nylon'),(117,1189,8,'J4','nylon'),
        (806,807,8,'JR5','socket'),(804,973,8,'JM3','socket'),(975,973,8,'JM2','socket'),(1179,973,8,'JM1','socket'),(1328,973,4,'JP1','socket'),
        (1437,518,8,'','socket'),(1650,518,8,'','socket'),(1650,621,8,'','socket'),(1427,797,5,'','nylon'),(1427,877,4,'','nylon'),
        (1723,928,2,'J19','nylon'),(1969,927,2,'','nylon'),(1969,981,2,'','nylon')]:
        header(left, top, count, title, color)
    for left, top, title in [(482,381,'JR11'),(482,536,'JR7'),(482,757,'JR6'),(738,1000,'JR2'),(991,1000,'JR4'),(1220,1000,'JR3'),(713,1398,'JR10'),(961,1398,'JR9'),(1198,1398,'JR8'),(1409,1050,'JR1')]:
        outline(left-3, top-4, 109, 13)
        rect(left, top-6, 103, 12, 'url(#socket)', 3, '#090909')
        label(left+111, top+6, title, 11, 'start')
    for left, top in [(437,445),(437,582),(2015,927),(2015,981),(1882,1294),(1996,1294)]:
        use('contact', left, top)
    for left, top, title in [(410,450,'GND'),(410,587,'VCC'),(2015,957,'GND'),(2015,1012,'VCC'),(1882,1327,'示波器通道 1'),(1996,1327,'示波器通道 2'),(1453,825,'KZT1'),(1453,905,'KZT2'),(1733,954,'CLR')]:
        label(left, top, title, 13)
    outline(2069, 726, 60, 144)
    for top in (744, 854):
        circle(2099, top, 10, '#11151f', '#cbc3b6', 3)
    for index in range(9):
        circle(2091+index%2*15, 773+index*6, 4, '#192430', 'url(#solder)', 2.5)


def operator_labels():
    for identifier, (left, top, width, height) in switches.items():
        kind, _, key = identifier.partition(':')
        center = left + width/2
        bottom = top + height
        outline(left-1, top-1, width+2, height+3, 1.1)
        if kind == 'main':
            rect(left-3, top+7, width+6, height+18, 'url(#socket)', 1.5)
            rect(left+1, bottom-2, width-2, 18, 'url(#red)', 1.5)
            outline(left-5, top+5, width+10, height+23)
            label(center, bottom+36, key, 13)
            if key in ('LOAD','LDAR'):
                label(center, bottom+47, 'LEDB' if key == 'LOAD' else 'OUTW/R', 11)
        elif kind in ('ua','mk','lddr','kd'):
            bit = int(key) + (kind == 'mk')
            outline(left, bottom-1, width, 17)
            rect(left+2, bottom, width-4, 13, 'url(#socket)', 1)
            circle(center, bottom+8, 5, 'url(#solder)')
            label(center, bottom+29, f'{kind.upper()}{bit}', 9.8 if kind=='mk' else 11)
            if kind == 'ua':
                label(center, bottom+40, ['CN','M','S0','S1','S2','S3'][bit], 11)
        elif identifier in ('run:control', 'run:mode'):
            title, upper, lower = ('运行控制','运 行','停 止') if key=='control' else ('运行方式','连 续','单 步')
            label(center, top-8, upper, 16)
            label(center, bottom+17, lower, 15)
            label(center, bottom+34, title, 15)
        elif identifier == 'prog:select':
            label(center, bottom+21, '编 程', 16)
            for index, title in enumerate(['写','读','运行']):
                label(left+width+19, top+17+index*22, title, 14)
        else:
            title = {'pulse:start':'启动运行','pulse:manual':'手动脉冲','swc':'SWC','swa':'SWA','reset':'总 清','reset:button':'复 位','ja4':'JA4','ja6':'JA6','j27':'J27','j28':'J28'}.get(identifier)
            if identifier=='ja4':
                label(left-4,top+14,'JA4',11,'end')
            elif title and kind not in ('j27','j28'):
                label(center, bottom+19, title, 15 if kind!='pulse' else 13)
    for identifier, (left, top) in leds.items():
        kind, _, key = identifier.partition(':')
        label(left-13, top+3, '+', 10)
        if kind.endswith('led'):
            if kind=='mainled':
                use('transistor', left, top-29)
                for offset in (-18, 0, 18):
                    use('res', left+offset, top-66)
                label(left, top+20, 'L'+key, 11)
            continue
        if kind in ('lswa','lswc','lclr'):
            label(left, top-15, kind.upper(), 12)
        elif kind in ('cy','zi'):
            label(left+23, top+5, kind.upper(), 13)
        else:
            bit = int(key)
            if kind=='lzdh':
                bit += 8
                kind = 'lzd'
            if kind=='lmd':
                bit += 1
            delta = -15 if (kind=='lmd' or bit>=8) and bit%2 else 23
            label(left, top+delta, kind.upper()+str(bit), 10.6 if kind in ('lmd','lzd','lad') else 11.3)
            if kind in ('lk', 'ld'):
                use('transistor', left, top+(39 if kind=='lk' else -34), 90)
    for index, digit in enumerate(panel['digits'].values()):
        left, top, width, height = digit['rect']
        label(left+width/2, top+height+10, 'LED'+str(index+1), 9)
    for left, top, span in [(2156,276,70),(662,796,42),(658,1450,50),(913,1450,50),(1154,1450,50)]:
        label(left, top, '1', 15)
        label(left, top+span, '0', 15)


definitions()
substrate()
chips()
fittings()
cpld()
peripherals()
passives()
operator_labels()
emit('<rect width="2200" height="1620" fill="url(#dust)" opacity=".085"/>')
emit('</svg>')
content = '\n'.join(art)
(assets / 'vector-panel.svg').write_text(content)
print('part titles', content.count('<title>')-1, 'labels', content.count('<text '), 'bytes', len(content.encode()))
