"""Build the HD review bank and matching 1x collision sheet from the approved five poses."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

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


def feeding_pose(crouch, *, biting):
    # The full crouched pose already has the far wrist supported below the
    # chin. Lift and settle the head at the neck while both arms bear weight.
    mask = Image.new("L", CELL)
    ImageDraw.Draw(mask).polygon([
        (71, 30), (136, 30), (138, 48), (142, 52), (141, 57),
        (138, 61), (134, 64), (132, 66), (130, 68), (128, 70),
        (124, 73), (121, 76), (117, 79), (115, 81), (112, 83),
        (109, 85), (102, 87), (99, 89), (94, 89), (89, 87),
        (76, 85),
    ], fill=255)
    head = Image.new("RGBA", CELL)
    head.paste(crouch, mask=mask)
    body = crouch.copy()
    body.paste((0, 0, 0, 0), mask=mask)

    # The nape recedes behind the cheek, in front of the far shoulder.
    # Lay this under the original torso to preserve the wing and chest edges.
    neck = Image.new("RGBA", CELL)
    shade = ImageDraw.Draw(neck)
    shade.polygon([(100, 84), (107, 77), (112, 70), (125, 63), (136, 62),
                   (139, 67), (127, 80), (114, 86), (100, 89)], fill="#101830")
    shade.polygon([(105, 84), (112, 77), (118, 70), (128, 66), (135, 65),
                   (131, 70), (120, 80), (110, 85)], fill="#163667")
    shade.polygon([(116, 75), (124, 68), (132, 65), (128, 70), (119, 77)],
                  fill="#204883")
    body = Image.alpha_composite(neck, body)

    if biting:
        # Paint the opening into this muzzle. The lower rim of the cheek,
        # tongue and corner of the mouth share one continuous contour.
        pen = ImageDraw.Draw(head)
        # Short upper fang, dark oral cavity, tongue set back behind the
        # lower lip. The pale chin stays wide enough for the 1x sheet.
        pen.polygon([(86, 81), (90, 82), (96, 81), (103, 78), (107, 78),
                     (108, 79), (108, 82), (105, 85), (99, 89), (95, 91),
                     (92, 91), (89, 89), (88, 85)], fill="#14172e")
        pen.polygon([(88, 82), (93, 83), (99, 80), (105, 79), (106, 80),
                     (103, 84), (97, 87), (94, 88), (91, 87)], fill="#371e30")
        pen.polygon([(93, 85), (98, 83), (104, 81), (101, 84),
                     (96, 87), (93, 87)], fill="#8c3f4d")
        pen.polygon([(95, 86), (98, 84), (101, 83), (99, 85),
                     (96, 87)], fill="#c56771")
        pen.polygon([(90, 87), (94, 88), (99, 86), (104, 83), (107, 81),
                     (106, 84), (101, 87), (96, 90), (92, 90)], fill="#9099b8")
        pen.polygon([(91, 87), (94, 88), (98, 86), (104, 83),
                     (101, 86), (96, 89), (93, 89)], fill="#d7dbeb")
        pen.polygon([(90, 82), (94, 82), (93, 83), (92, 85)],
                    fill="#dce0f0")
    # Rotate the skull about its attachment to the shoulder. Keep the rear
    # of the neck in place while the snout dips and comes back up.
    angle = -1 if biting else -5
    head = head.rotate(angle, Image.Resampling.BICUBIC, center=(132, 67))
    body.alpha_composite(head, (-3, -1))
    return body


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
    cells[22] = feeding_pose(low, biting=True)
    cells[23] = feeding_pose(low, biting=False)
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
