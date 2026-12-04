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


def feeding_pose(ready, punch, *, biting):
    # Work at HD cell coordinates. The supporting hand comes up to the muzzle;
    # the spine, shoulder, near arm, wings, tail and legs stay on model.
    image = ready.copy()
    pen = ImageDraw.Draw(image)
    hand_mask = Image.new("L", CELL)
    ImageDraw.Draw(hand_mask).polygon([
        (90, 66), (105, 66), (111, 71), (110, 78), (107, 82),
        (104, 85), (102, 87), (92, 87), (90, 82),
    ], fill=255)
    hand = Image.new("RGBA", CELL)
    hand.paste(ready, mask=hand_mask)
    # Clear the old far arm up to the contour of the breastplate.
    pen.polygon([(88, 66), (112, 66), (112, 69), (115, 71),
                 (117, 74), (120, 77), (113, 82), (110, 85),
                 (104, 87), (88, 87)], fill=(0, 0, 0, 0))
    wrist = 69 if biting else 73
    # Bent elbow under the palm. Paint the overlap and the inside elbow
    # crease explicitly so that raising the hand never scales the forearm.
    pen.polygon([(96, wrist), (103, wrist-4), (110, wrist+1),
                 (113, 70), (118, 74), (120, 78), (115, 82),
                 (109, 84), (103, 83), (99, 79)], fill="#10152e")
    pen.polygon([(100, wrist+1), (105, wrist-2), (110, wrist+3),
                 (114, 73), (118, 76), (115, 79), (110, 82),
                 (105, 81), (102, 78)], fill="#103776")
    pen.polygon([(104, wrist+1), (108, wrist+2), (111, 76),
                 (114, 74), (116, 75), (112, 79), (108, 80)], fill="#2056a1")
    image.alpha_composite(hand, (2, wrist-79))
    # Uncurl the two upper claws toward the lip. Preserve the curled last
    # finger and the shading across the back of the original hand.
    finger_y = wrist - 12
    pen.polygon([(98, finger_y+6), (99, finger_y+2), (102, finger_y),
                 (105, finger_y), (104, finger_y+3), (101, finger_y+6)],
                fill="#1e2546")
    pen.polygon([(100, finger_y+4), (101, finger_y+2), (104, finger_y+1),
                 (102, finger_y+4)], fill="#dae5f7")
    pen.point((103, finger_y+1), fill="#f7f8fb")
    pen.line([(105, finger_y+7), (107, finger_y+4), (108, finger_y+3)],
             fill="#b8cbe8", width=2)
    if biting:
        # The inside of the muzzle and its teeth come from the approved
        # open-mouth pose. Trace its free edge to exclude the striking arm.
        jaw_mask = Image.new("L", CELL)
        ImageDraw.Draw(jaw_mask).polygon([
            (87, 55), (100, 54), (111, 53), (120, 53), (124, 56),
            (124, 59), (120, 62), (117, 65), (114, 67), (110, 71),
            (103, 72), (101, 71), (101, 67), (103, 62),
            (100, 62), (99, 64), (96, 64), (92, 61), (89, 59),
        ], fill=255)
        jaw = Image.new("RGBA", CELL)
        jaw.paste(punch, mask=jaw_mask)
        jaw = jaw.crop((86, 53, 126, 74)).resize((40, 16), Image.Resampling.BOX)
        # Under the upper lip this pocket is open air or the raised hand.
        pen.polygon([(96, 53), (115, 53), (115, 58), (112, 61),
                     (103, 61), (98, 56)], fill=(0, 0, 0, 0))
        image.alpha_composite(jaw, (93, 49))
    else:
        # A full cheek and a short lip crease read as a closed bite at 1x.
        pen.polygon([(101, 54), (109, 54), (114, 52), (119, 52),
                     (119, 55), (114, 58), (106, 59), (102, 57)], fill="#dde0f0")
        pen.line([(101, 54), (105, 56), (109, 56), (114, 54)],
                 fill="#7d819d", width=2)
        pen.line([(106, 58), (111, 58), (116, 56)], fill="#a5acc8", width=1)
    return image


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
    cells[22] = feeding_pose(ready, punch, biting=True)
    cells[23] = feeding_pose(ready, punch, biting=False)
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
