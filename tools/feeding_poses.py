"""Pose the approved idle art for the two beats of the NDS feeding cycle.

Coordinates are in the logical 1x cell. The lower body stays planted. Beaks
and jaws part along a species-specific seam; masked heads use a bow instead.
"""
from math import cos, radians, sin
from pathlib import Path

from PIL import Image, ImageDraw


# Spine pivot, head pitch in degrees, vertical dip in logical pixels.
BOW = {
    'x004_wormmon': ((25, 27), 21, 1),
    'x005_stingmon': ((33, 21), 29, 3),
    'x006_jewelbeemon': ((37, 28), 21, 3),
    'x007_paildramon': ((38, 31), 24, 3),
    'x008_pururumon': ((25, 28), 18, 1),
    'x009_poromon': ((25, 27), 21, 1),
    'x010_hawkmon': ((25, 26), 26, 2),
    'x011_aquilamon': ((34, 37), 19, 2),
    'x012_silphymon': ((37, 31), 25, 3),
    'x013_omegamon': ((50, 42), 24, 4),
    'x014_examon': ((47, 47), 18, 3),
}

# Left tip, right hinge, depth of lower lip, opening. Keep original lower
# jaw pixels and move them down around the hinge, exposing the inner colour.
JAWS = {
    'x008_pururumon': ((17.1, 26.4), (20.0, 25.6), 1.2, 1.4),
    'x009_poromon': ((20.4, 24.2), (22.8, 24.0), 1.4, 1.8),
    'x010_hawkmon': ((20.4, 19.7), (24.8, 19.2), 1.1, 2.0),
    'x011_aquilamon': ((25.1, 32.2), (27.7, 31.3), 1.1, 1.6),
    'x014_examon': ((39.6, 32.4), (43.1, 31.2), 1.0, 1.6),
}

# Tiny pursed mouths. The opening follows the colour and axis of the lips.
LIPS = {
    'x004_wormmon': ((20.8, 21.8), .8, 1.55, '#42334f'),
}


def opened_face(sprite_id, idle):
    face = idle.copy()
    if sprite_id in LIPS:
        (x, y), rx, ry, color = LIPS[sprite_id]
        ImageDraw.Draw(face).ellipse(tuple(round(v*4) for v in (x-rx, y-ry, x+rx, y+ry)), fill=color)
    if sprite_id in JAWS:
        tip, hinge, depth, opening = JAWS[sprite_id]
        x0, x1 = round(4*tip[0]), round(4*hinge[0])
        pen = ImageDraw.Draw(face)
        for x in range(x0, x1):
            t = (x-x0)/(x1-x0)
            y = round(4*(tip[1]*(1-t) + hinge[1]*t))
            gap = round(4*opening*(1-t))
            if gap and idle.getpixel((x, y))[3]:
                lip = idle.crop((x, y, x+1, y+round(4*depth)))
                pen.line((x, y, x, y+gap-1), fill='#592c40')
                face.alpha_composite(lip, (x, y+gap))
    return face


def bow(image, pivot, angle, dip):
    px, py = (v*4 for v in pivot)
    top = image.getbbox()[1]
    shoulder = py - max(8, (py-top)*.40)
    # Inverse map a mesh through the shoulders, blending to the original
    # artwork at the hips. The face moves as one rigid patch above the neck.
    def source(x, y):
        t = min(1, max(0, (py-y)/(py-shoulder)))
        weight = t*t*(3-2*t)
        a = radians(angle*weight)
        dx, dy = x-px, y-py-4*dip*weight
        return (px+cos(a)*dx-sin(a)*dy, py+sin(a)*dx+cos(a)*dy)

    w, h = image.size
    mesh = []
    for y in range(0, h, 4):
        bottom = min(y+4, h)
        corners = [source(0,y), source(0,bottom), source(w,bottom), source(w,y)]
        mesh.append(((0,y,w,bottom), tuple(v for point in corners for v in point)))
    return image.transform(image.size, Image.Transform.MESH, mesh, Image.Resampling.NEAREST)


def feeding_cells(sprite_id, idle, bind):
    if sprite_id in ('x002_leafmon', 'x003_minomon'):
        # Authored on the same HD grid as the original five poses.
        species = sprite_id.split('_', 1)[1]
        with Image.open(Path(__file__).with_name(f'{species}-hd-meal.png')) as poses:
            w, h = idle.size
            assert poses.size == (2 * w, h)
            bite = poses.crop((0, 0, w, h))
            chew = poses.crop((w, 0, 2 * w, h))
    else:
        pivot, angle, dip = BOW[sprite_id]
        bite = bow(opened_face(sprite_id, idle), pivot, angle, dip)
        chew = bow(idle, pivot, angle*.30, dip*.30)
    return [bite, chew, bind(bite), bind(chew)]
