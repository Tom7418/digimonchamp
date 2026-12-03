"""Build the two-cell Jogress chamber from the lab floor and custom equipment."""
from math import cos, radians, sin
from pathlib import Path

from PIL import Image, ImageDraw
from prepare_cage_art import footprint

ART = Path(__file__).resolve().parents[1] / 'web/assets/facilities/polished'
# Glass from deep shadow through specular reflection.
BLUE = ('#203d64', '#316899', '#4b9dc2', '#83dbe5', '#ddf9fa')
AMBER = ('#65422e', '#aa6436', '#e29a49', '#f7ca76', '#fff2c6')
INK = '#263540'
STEEL = '#687c89'
SILVER = '#b6c6ce'


def build():
    mask = footprint([(0, 0), (1, 0)])
    floor = Image.new('RGB', mask.size)
    # A single complete riveted plate from the existing laboratory.
    with Image.open(ART / 'C06-fence3.png') as lab:
        plate = lab.crop((400, 149, 462, 182)).convert('RGB')
    for y in range(-10, floor.height, plate.height):
        for x in range(-9, floor.width, plate.width):
            floor.paste(plate, (x, y))

    # Supersample the new fittings to match the inked edges on the lab props.
    scale = 3
    art = floor.resize((floor.width * scale, floor.height * scale), Image.Resampling.NEAREST)
    pen = ImageDraw.Draw(art, 'RGBA')

    def coords(values):
        return tuple(round(n * scale) for n in values)

    def line(points, color, width=1):
        pen.line([coords(p) for p in points], fill=color, width=round(scale * width), joint='curve')

    def poly(points, fill, edge=None):
        pen.polygon([coords(p) for p in points], fill=fill)
        if edge:
            line(points + [points[0]], edge)

    def oval(x, y, rx, ry, fill, edge=None):
        pen.ellipse(coords((x-rx, y-ry, x+rx, y+ry)), fill=fill, outline=edge, width=scale)

    def trace(points, color):
        line([(x, y+1) for x, y in points], '#9cb8b9', 5)
        line(points, '#334957', 5)
        line(points, color, 2)

    # The two flush conduits meet under the central junction; no barrier across the seam.
    for x, direction, glass in [(102, 1, BLUE), (314, -1, AMBER)]:
        trace([(x, 99), (x, 135)], glass[2])
        trace([(x+38*direction, 151), (x+57*direction, 151),
               (x+79*direction, 135), (208, 135)], glass[2])
    trace([(208, 132), (208, 103)], SILVER)

    def drum(x, y, rx, ry, h, top, face):
        # y is the upper surface. The elliptical lip projects over the front wall.
        oval(x, y+h, rx, ry, face, INK)
        pen.rectangle(coords((x-rx, y, x+rx, y+h)), fill=face)
        for side in [-1, 1]:
            line([(x+side*rx, y), (x+side*rx, y+h)], INK)
        oval(x, y, rx, ry, top, INK)

    def capacitor(x, y, glass):
        oval(x+5, y+3, 21, 8, (19, 39, 46, 75))
        drum(x, y-5, 17, 7, 5, '#899aa4', '#455665')
        drum(x, y-10, 14, 6, 4, '#b7c5ce', '#5b7180')
        # Translucent-looking coloured facets between the steel end collars.
        drum(x, y-40, 11, 5, 29, glass[3], glass[1])
        for a,b,c in [(-10,-6,glass[2]),(-6,-1,glass[3]),(-1,5,glass[2]),(7,10,glass[0])]:
            poly([(x+a,y-39),(x+b,y-38),(x+b,y-11),(x+a,y-12)], c)
        for dy in [-29,-19]:
            line([(x-10,y+dy-1),(x-4,y+dy+1),(x+5,y+dy+1),(x+10,y+dy-1)],glass[1],1)
        line([(x-6,y-35),(x-6,y-25)],glass[4],2)
        drum(x, y-45, 14, 6, 5, '#b1c0ca', STEEL)
        drum(x, y-47, 9, 3, 2, '#d6dfe1', '#697a87')
        for dx in (-13, 13):
            line([(x+dx,y-39),(x+dx,y-13)],INK,2)
            line([(x+dx-0.5,y-38),(x+dx-0.5,y-16)],'#acbbc1',1)

    def deck(x, y, glass):
        oval(x+4,y+5,53,25,(20,38,43,72))
        drum(x,y-2,54,26,5,'#9eafb5','#506371')
        oval(x,y-2,49,22,'#536a78',INK)
        oval(x,y-2,42,18,'#718795','#acbcc1')
        # Recessed grip plate with ribs only at its ends, clear under the sprite.
        poly([(x-32,y-2),(x-21,y-11),(x+21,y-11),(x+32,y-2),
              (x+21,y+8),(x-21,y+8)], '#607684', '#516773')
        for direction in [-1,1]:
            for offset in [0,4,8]:
                px = x+direction*(18-offset)
                line([(px,y-7),(px+direction*6,y-2),(px,y+3)],'#8196a1')
        for dx in [-33,-27,27,33]:
            line([(x+dx,y+19),(x+dx,y+22)],'#3f525e',1.5)
        for a in range(0,360,45):
            def rim(deg, rx, ry):
                t = radians(deg)
                return (x+rx*cos(t), y-2+ry*sin(t))
            pts = [rim(a+d,47,21) for d in range(-13,14,2)]
            line(pts,glass[0],3)
            line(pts,glass[3],1.5)
            px, py = rim(a+22,51,24)
            oval(px,py,1.2,0.85,INK)

    for x, glass in [(102, BLUE), (314, AMBER)]:
        capacitor(x, 90, glass)
        deck(x, 153, glass)

    # Rear control desk with two input lamps and a single merged waveform.
    oval(211,109,26,7,(20,38,43,75))
    poly([(186,91),(230,91),(230,106),(225,111),(189,111),(186,107)],'#506271',INK)
    poly([(188,92),(225,92),(225,106),(188,106)],'#899ba7')
    for x in range(192,209,3):
        line([(x,99),(x,104)],'#3a4d5a')
    poly([(184,91),(188,82),(226,82),(232,91),(229,96),(186,96)],SILVER,INK)
    line([(187,93),(229,93)],'#e0e7e6')
    for x,c in [(192,BLUE),(199,AMBER)]:
        oval(x,90,2.5,1.4,c[3],INK)
    poly([(190,83),(192,66),(224,66),(225,84),(222,86),(192,86)],'#8196a2',INK)
    poly([(194,69),(221,69),(221,82),(193,82)],'#1d343e',INK)
    line([(196,74),(200,74),(202,71),(206,77),(210,76)],BLUE[3])
    line([(196,79),(202,79),(206,76),(210,76)],AMBER[3])
    line([(210,76),(213,76),(215,73),(217,77),(220,77)],'#c4ebca')

    poly([(208,126),(222,135),(208,145),(194,135)],STEEL,INK)
    poly([(208,129),(217,135),(208,141),(199,135)],'#d4e5df','#435a63')
    result = art.resize(mask.size, Image.Resampling.LANCZOS).convert('RGBA')
    return Image.composite(result, Image.new('RGBA', mask.size), mask)


if __name__ == '__main__':
    image = build()
    image.save(ART / 'jogress.png', optimize=True)
    image.save(ART / 'jogress.webp', lossless=True, method=6, exact=True)
