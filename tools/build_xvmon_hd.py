"""Build the HD review bank and matching 1x collision sheet from the approved five poses."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageOps

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / "web" / "assets"
CELL = (256, 180)
GROUND = 124


def bend_step(image):
    # Shorten the forward leg toward the hip and lift it. Keep the planted foot fixed.
    fixed = image.copy()
    silhouette = image.getchannel("A")
    leg = Image.new("L", CELL)
    ImageDraw.Draw(leg).polygon([(124, 84), (130, 94), (121, 111), (114, 126),
                                 (68, 126), (68, 98), (98, 98), (104, 92)], fill=255)
    fixed.paste((0, 0, 0, 0), mask=leg)
    limb = image.copy()
    limb.putalpha(Image.composite(silhouette, Image.new("L", CELL), leg))
    for y in range(84, 127):
        bend = min(1, (y - 84) / 16)
        left = round(68 + 21 * bend)
        top = y - round(6 * bend)
        strip = limb.crop((68, y, 131, y + 1)).resize((131 - left, 1), Image.Resampling.LANCZOS)
        fixed.alpha_composite(strip, (left, top))
    return fixed


def pose_cell(image, *, angle=0, height=1.0, dx=0, lift=0):
    # Center transformations on the character's pivot; keep the source foot line.
    if angle:
        image = image.rotate(angle, Image.Resampling.BICUBIC, center=(128, 82))
    box = image.getbbox()
    art = image.crop(box)
    if height != 1:
        art = art.resize((art.width, round(art.height * height)), Image.Resampling.LANCZOS)
    result = Image.new("RGBA", CELL)
    result.alpha_composite(art, (box[0] + dx, GROUND - art.height - lift))
    return result


# Contours meet the neck below the jaw. Keep the wings, chest and limbs on
# the stationary layer so that changing the gaze cannot swing the body.
STANDING_HEAD = [
    (100, 0), (176, 0), (176, 30), (156, 31), (154, 35),
    (153, 40), (151, 44), (143, 45), (140, 45), (136, 42), (125, 43),
    (118, 46), (106, 45), (100, 36),
]
READY_HEAD = [
    (84, 7), (158, 7), (158, 27), (152, 30), (149, 34),
    (149, 43), (147, 47), (146, 50), (143, 53), (132, 56),
    (124, 59), (116, 61), (102, 61), (89, 52),
]


def incline_head(pose, contour, joint, degrees, offset):
    mask = Image.new("L", CELL)
    ImageDraw.Draw(mask).polygon(contour, fill=255)
    head = Image.new("RGBA", CELL)
    head.paste(pose, mask=mask)
    body = pose.copy()
    body.paste((0, 0, 0, 0), mask=mask)
    head = head.rotate(degrees, Image.Resampling.BICUBIC, center=joint, translate=offset)
    body.alpha_composite(head)
    return body


def lower_iris(pose, aperture, center):
    # Paint inside the existing lid. A continuous strip of shaded white
    # above the dark pupil carries the gaze at the logical 1x resolution.
    x, y = center
    origin_x = min(px for px, _ in aperture) - 2
    origin_y = min(py for _, py in aperture) - 2
    layer = Image.new("RGBA", (80, 64))
    pen = ImageDraw.Draw(layer)

    def points(coords):
        return [(round((px - origin_x) * 4), round((py - origin_y) * 4)) for px, py in coords]

    pen.polygon(points(aperture), fill="#dee1ec")
    pen.ellipse(points([(x-2.9, y-3.1), (x+2.2, y+1.9)]), fill="#502530")
    pen.ellipse(points([(x-2.1, y-1.5), (x+1.7, y+1.7)]), fill="#b33838")
    pen.ellipse(points([(x-2.0, y-1.3), (x-0.2, y+0.9)]), fill="#4a2229")
    pen.ellipse(points([(x-1.5, y-1.8), (x-0.5, y-0.9)]), fill="#efc8c5")
    image = pose.copy()
    image.alpha_composite(layer.resize((20, 16), Image.Resampling.BOX), (origin_x, origin_y))
    return image


def open_bite(standing, open_mouth):
    image = standing.copy()
    # Relax the angle of the actual painted lid. Sample the iris, whites
    # and the blue transition above it together to keep their pixel texture.
    box = (119, 19, 142, 33)
    eye = standing.crop(box)
    w, h = eye.size
    shifted = eye.transform((w, h), Image.Transform.AFFINE,
                            (1, 0, 0, -0.16, 1.22, 0.4), Image.Resampling.BICUBIC)
    blend = Image.new("L", (w, h))
    ImageDraw.Draw(blend).ellipse((1, 0, w-2, h-1), fill=255)
    image.paste(shifted, box[:2], blend.filter(ImageFilter.GaussianBlur(1)))

    # Split along the muzzle's own lip crease. The shading and navy edge
    # of the chin travel with the jaw as it drops around the cheek joint.
    cut = Image.new("L", CELL)
    ImageDraw.Draw(cut).polygon([
        (102, 31), (108, 32), (113, 34), (117, 34), (122, 33), (127, 34),
        (131, 35), (132, 38), (129, 40), (125, 41), (122, 42),
        (117, 43), (108, 40), (102, 36),
    ], fill=255)
    jaw = Image.new("RGBA", CELL)
    jaw.paste(standing, mask=cut)
    # Only the front of the lower lip moves. The closed lip crease belongs
    # to the upper muzzle; remove it from this flap before opening the jaw.
    lip = ImageDraw.Draw(jaw)
    lip.rectangle((100, 30, 108, 43), fill=(0, 0, 0, 0))
    lip.polygon([(109, 30), (128, 30), (129, 36), (126, 36),
                 (123, 35), (115, 35), (110, 34)], fill=(0, 0, 0, 0))
    image.paste((0, 0, 0, 0), mask=cut)

    # Back the joint with the unbroken cheek before laying the oral cavity
    # under the upper lip. This prevents pinholes along the moving seam.
    lining = Image.new("RGBA", CELL)
    pen = ImageDraw.Draw(lining)
    lining.paste(standing.crop((120, 30, 135, 41)), (120, 30))
    pen.polygon([(107, 31), (114, 32), (121, 32), (126, 33),
                 (128, 35), (125, 38), (122, 40), (117, 41),
                 (112, 39), (110, 35)], fill="#252035")
    # Reuse the deep reds and the tongue highlight from the approved
    # painting. Only the interior is sampled, without the teeth or contour.
    tongue = open_mouth.crop((103, 61, 110, 67)).resize((14, 6), Image.Resampling.BILINEAR)
    aperture = Image.new("L", (14, 6))
    ImageDraw.Draw(aperture).polygon([(0, 1), (6, 0), (13, 0), (12, 2),
                                     (7, 5), (2, 5)], fill=255)
    lining.paste(tongue, (112, 34), aperture)
    image = Image.alpha_composite(lining, image)
    jaw = jaw.rotate(16, Image.Resampling.BICUBIC, center=(130, 35))
    image.alpha_composite(jaw, (1, 0))
    image = lower_iris(image, [(124, 25), (129, 23), (133, 24), (134, 26),
                               (131, 30), (124, 29)], (126.5, 28))
    return incline_head(image, STANDING_HEAD, (135, 41), 36, (-4, 6))


def chewing_pose(standing):
    # Use the relaxed standing drawing. Both hands hang below the chest while
    # the head leads the bite, as in the original V-mon meal.
    head = standing.copy()

    # Work in one facial patch. The pale muzzle, eye and lower lip share
    # their silhouette and shading across both drawings.
    box = (102, 19, 142, 47)
    patch = head.crop(box).resize((160, 112), Image.Resampling.NEAREST)
    pen = ImageDraw.Draw(patch)

    def shape(points, colour):
        pen.polygon([((x - box[0]) * 4, (y - box[1]) * 4) for x, y in points], fill=colour)

    # Remove the sloping battle brow before drawing the new expression.
    shape([(122, 21), (128, 20), (137, 20), (140, 22), (140, 27),
           (135, 30), (129, 31), (121, 28)], "#2466c3")
    shape([(122, 26), (127, 27), (132, 26), (137, 26), (137, 28),
           (134, 31), (128, 33), (120, 31)], "#dfe2ed")
    # The original frown crosses the cheek; repaint up to its lower rim.
    shape([(109, 32), (115, 31), (130, 31), (132, 34), (130, 37),
           (124, 38), (117, 37), (112, 35)], "#dfe2eb")
    # Relax the eyelid to a single arch, then lift the full cheek into it.
    shape([(122, 27), (124, 24.5), (127, 23), (130, 22.5),
           (133, 23), (135.5, 25), (136, 26.5), (132, 25),
           (129, 25), (126, 25.7), (123, 28)], "#22365a")
    shape([(107, 31), (111, 32), (114, 33.3), (118, 33.5),
           (122, 32.5), (124, 31), (125.5, 31.5), (123, 34),
           (119, 35.4), (114, 35.2), (110, 34)], "#747f9c")
    shape([(118, 36.5), (122, 36), (126, 34), (125, 36),
           (122, 37), (119, 37.5)], "#c7cede")
    head.paste(patch.resize((40, 28), Image.Resampling.BOX), box[:2])
    return incline_head(head, STANDING_HEAD, (135, 41), 28, (-3, 5))


def bind_pose(source):
    image = source.copy()
    belt = Image.new("RGBA", CELL)
    pen = ImageDraw.Draw(belt)
    pen.line((107, 86, 142, 97), fill="#483659", width=5)
    pen.line((107, 85, 142, 96), fill="#dfb976", width=2)
    image.paste(Image.composite(belt, image, belt.getchannel("A")), mask=image.getchannel("A"))
    return image


def main():
    master = Image.open(HERE / "xvmon-hd-poses.png").convert("RGBA")
    tall, ready, low, stride, punch = [
        pose_cell(master.crop((i * 256, 0, (i + 1) * 256, 180))) for i in range(5)
    ]
    ready = lower_iris(ready, [(113, 45), (118, 41), (122, 40), (124, 41),
                               (122, 47), (118, 49), (113, 48)], (116, 46.5))
    ready = incline_head(ready, READY_HEAD, (128, 55), 8, (2, 2))
    step = bend_step(stride)
    breathe = pose_cell(ready, height=.98)
    recoil = pose_cell(tall, angle=-11, dx=3)
    stagger = pose_cell(low, angle=-8)
    rest = pose_cell(low, height=.86)
    fallen = pose_cell(low, angle=73, height=.71)
    jump = pose_cell(ready, lift=7)
    # Original cell numbers and timing stay addressable by the game's 40 sequences.
    ordinary = [
        ready, breathe, rest, pose_cell(rest, height=.98), ready, step,
        tall, recoil, stagger, low, punch, low, punch, ready, punch, ready, low,
        step, recoil, step, breathe, rest, low, ready, rest,
    ]
    bound = [bind_pose(ordinary[i]) for i in [0, 1, 2, 3, 4, 5, 6, 17, 18, 19, 20, 21, 22, 23, 24]]
    flash = ImageOps.colorize(ImageOps.grayscale(recoil), "#6b2539", "#ffe4b4").convert("RGBA")
    flash.putalpha(recoil.getchannel("A"))
    shadow = Image.new("RGBA", CELL, "#202737")
    shadow.putalpha(ready.getchannel("A"))
    glow = Image.new("RGBA", CELL, "#fff7d6")
    glow.putalpha(ready.getchannel("A"))
    cells = ordinary + bound + [
        flash, recoil, shadow, tall, jump, low, punch, ready, jump, low, punch,
        tall, punch, low, punch, stagger, fallen, recoil, glow, ready, step,
    ]
    cells[22] = open_bite(tall, punch)
    cells[23] = chewing_pose(tall)
    cells[37], cells[38] = bind_pose(cells[22]), bind_pose(cells[23])
    assert len(cells) == 61
    hd = Image.new("RGBA", (len(cells) * 256, 180))
    base = Image.new("RGBA", (len(cells) * 64, 45))
    for i, image in enumerate(cells):
        hd.paste(image, (i * 256, 0))
        small = image.resize((64, 45), Image.Resampling.BOX)
        base.paste(small, (i * 64, 0))
    hd.save(ASSETS / "hd/x001_xvmon.png", optimize=True)
    base.save(ASSETS / "x001_xvmon.png", optimize=True)
    print("Portrait bounds:", base.crop((0, 0, 64, 45)).getbbox())


if __name__ == "__main__":
    main()
