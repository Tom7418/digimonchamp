"""진화 루트 완성 문장(web/assets/ui/route-emblem.svg)을 그린다. 이 게임용으로 새로 그린 도안이다.

사용법: python tools/build_route_emblem.py
가운데 별로 모이는 여러 갈래(진화 루트)를 월계수와 금색 훈장으로 감쌌다.
"""
from math import cos, pi, sin
from pathlib import Path

CX, CY = 60, 56
OUT = Path(__file__).resolve().parent.parent / 'web/assets/ui/route-emblem.svg'


def at(r, deg):
    a = deg * pi / 180
    return CX + r * sin(a), CY - r * cos(a)


def pts(items):
    return ' '.join(f'{x:.1f},{y:.1f}' for x, y in items)


def star(r, inner, n=5):
    return [at(r if i % 2 == 0 else inner, i * 180 / n) for i in range(n * 2)]


def leaf(deg, side):
    """월계수 잎 한 쌍: 원둘레를 따라 위쪽을 보고, 바깥 잎은 밖으로 조금 벌어진다"""
    out = []
    for r, tilt, size in ((45, 2, 7.5), (48.5, 38, 8)):
        x, y = at(r, side * deg)
        w = size * .56
        out.append(f'<path d="M0 {-size}C{w:.1f} {-size * .3:.1f} {w:.1f} {size * .5:.1f} 0 {size}C{-w:.1f} {size * .5:.1f} {-w:.1f} {-size * .3:.1f} 0 {-size}z" '
                   f'transform="translate({x:.1f} {y:.1f}) rotate({side * (deg - 90 + tilt):.0f})"/>')
    return ''.join(out)


STEM = [at(46, d) for d in range(-152, -36, 8)], [at(46, d) for d in range(152, 36, -8)]
stems = ''.join(f'<polyline points="{pts(line)}"/>' for line in STEM)
laurel = ''.join(leaf(d, s) for s in (-1, 1) for d in (146, 129, 112, 95, 78, 61, 44))
beads = ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2.9"/>' for x, y in (at(37.5, i * 360 / 36) for i in range(36)))
outer, inner = star(20, 8.6), star(20, 8.6)
facets = ''.join(f'<polygon fill="{"#fff6cf" if k % 2 == 0 else "#e59a1a"}" points="{pts([(CX, CY), outer[k], outer[(k + 1) % 10]])}"/>' for k in range(10))
# 아래 한 점에서 별로 모이는 다섯 갈래와 끝의 점
routes, nodes = '', ''
for d in (36, 108, 180, 252, 324):
    (x0, y0), (x1, y1) = at(8, d), at(27, d)
    routes += f'M{x0:.1f} {y0:.1f}L{x1:.1f} {y1:.1f}'
    nodes += f'<circle cx="{x1:.1f}" cy="{y1:.1f}" r="2.3"/>'
gem = at(40, 0)
OUT.write_text(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 128">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b8"/><stop offset=".38" stop-color="#f7c544"/><stop offset=".62" stop-color="#b87512"/><stop offset="1" stop-color="#ffe08a"/></linearGradient>
<linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe894"/><stop offset="1" stop-color="#c98a1c"/></linearGradient>
<radialGradient id="b" cx=".5" cy=".38" r=".7"><stop offset="0" stop-color="#4f9bff"/><stop offset=".55" stop-color="#1f55b5"/><stop offset="1" stop-color="#0c2459"/></radialGradient>
<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8e1f2a"/><stop offset="1" stop-color="#d8404a"/></linearGradient>
</defs>
<g stroke="#5b1018" stroke-width="1.2" stroke-linejoin="round"><path fill="url(#r)" d="M40 84L28 122l13-5 9 9 9-34z"/><path fill="url(#r)" d="M80 84l12 38-13-5-9 9-9-34z"/></g>
<path d="M43.5 86l-9 29M76.5 86l9 29" stroke="#ffd65c" stroke-width="2" fill="none"/>
<g fill="none" stroke="#7a4d08" stroke-width="2.2">{stems}</g><g fill="url(#l)" stroke="#7a4d08" stroke-width=".8" stroke-linejoin="round">{laurel}</g>
<g fill="#f7c544" stroke="#6b4106" stroke-width="1.1">{beads}</g><circle cx="{CX}" cy="{CY}" r="37.500" fill="url(#g)"/>
<circle cx="{CX}" cy="{CY}" r="33.500" fill="#7a4d08"/><circle cx="{CX}" cy="{CY}" r="32" fill="url(#g)"/><circle cx="{CX}" cy="{CY}" r="29.500" fill="url(#b)" stroke="#6b4106" stroke-width="1"/>
<path d="{routes}" stroke="#ffe08a" stroke-width="1.600" opacity=".9"/><g fill="#fff3b8">{nodes}</g>
<g stroke="#7a4d08" stroke-width=".5" stroke-linejoin="round">{facets}</g>
<path d="M36 43a27 27 0 0 1 48 0 40 40 0 0 0-48 0z" fill="#fff" opacity=".16"/>
<path d="M{gem[0]:.0f} {gem[1] - 8:.0f}l7 7-7 9-7-9z" fill="#7fe3ff" stroke="#6b4106" stroke-width="1.400" stroke-linejoin="round"/><path d="M{gem[0]:.0f} {gem[1] - 8:.0f}l7 7h-14z" fill="#e6fbff"/>
</svg>
'''.replace('.500"', '.5"').replace('.600"', '.6"').replace('.400"', '.4"'), encoding='utf-8')
print(OUT)
