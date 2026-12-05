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


# Contours meet the neck below the jaw. Keep the wings, chest and limbs on
# the stationary layer so that changing the gaze cannot swing the body.
STANDING_HEAD = [
    (100, 0), (176, 0), (176, 30), (156, 31), (154, 35),
    (153, 40), (151, 44), (143, 45), (140, 45), (136, 42), (128, 40), (125, 40),
    (120, 42), (117, 43), (106, 45), (100, 36),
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


def eating_arm(standing, bent_arm=None):
    # The far arm is in front of the thigh and behind the breastplate.
    arm_mask = Image.new("L", CELL)
    ImageDraw.Draw(arm_mask).polygon([
        (89, 64), (113, 65), (115, 68), (117, 75), (117, 78),
        (114, 81), (113, 84), (111, 87), (110, 91), (108, 93),
        (101, 94), (93, 91), (88, 84),
    ], fill=255)
    arm = Image.new("RGBA", CELL)
    arm.paste(standing, mask=arm_mask)
    body = standing.copy()
    body.paste((0, 0, 0, 0), mask=arm_mask)
    # Rebuild the narrow edge of the thigh normally hidden by the hand.
    thigh = Image.new("RGBA", CELL)
    pen = ImageDraw.Draw(thigh)
    pen.polygon([(117, 77), (121, 79), (117, 89), (108, 98),
                 (106, 96), (107, 91), (111, 83)], fill="#121b38")
    pen.polygon([(117, 80), (121, 80), (117, 89), (109, 96),
                 (109, 92), (113, 84)], fill="#2058ac")
    body = Image.alpha_composite(thigh, body)
    if bent_arm is None:
        arm = arm.rotate(-25, Image.Resampling.BICUBIC, center=(115, 69))
    else:
        # The approved ready pose already has a flexed elbow and curled
        # claws. Use the whole limb so the wrist never separates in motion.
        bent_mask = Image.new("L", CELL)
        ImageDraw.Draw(bent_mask).polygon([
            (86, 63), (110, 63), (112, 68), (115, 71), (118, 74),
            (121, 77), (119, 80), (115, 82), (110, 85), (104, 87),
            (86, 88),
        ], fill=255)
        arm = Image.new("RGBA", CELL)
        arm.paste(bent_arm, mask=bent_mask)
        arm = arm.rotate(-29, Image.Resampling.BICUBIC, center=(116, 74), translate=(-1, -5))
    body.alpha_composite(arm)
    return body


def feeding_pose(standing, *, biting=False):
    # Both beats share the closed eyelid and cheek from the chewing frame.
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
    # Use the same closed-jaw drawing for both beats. A small opening
    # under the upper lip is enough to read as a nibble at logical size.
    shape([(107, 31), (111, 32), (114, 33.3), (118, 33.5),
           (122, 32.5), (124, 31), (125.5, 31.5), (123, 34),
           (119, 35.4), (114, 35.2), (110, 34)], "#747f9c")
    shape([(118, 36.5), (122, 36), (126, 34), (125, 36),
           (122, 37), (119, 37.5)], "#c7cede")
    if biting:
        jaw_alpha = patch.getchannel("A")
        shape([(108.5, 31.9), (112, 32.3), (116, 32.7), (120, 32.4),
               (123.5, 32), (122, 33.8), (119, 35.2), (116, 36),
               (113.5, 35.8), (111.2, 34.4)], "#533244")
        shape([(112.6, 34.4), (115.3, 34.3), (118.5, 34),
               (120, 33.9), (118.2, 35.1), (115.6, 35.7),
               (113.6, 35.4)], "#995661")
        patch.putalpha(jaw_alpha)
    head.paste(patch.resize((40, 28), Image.Resampling.BOX), box[:2])
    return incline_head(head, STANDING_HEAD, (135, 41), 33 if biting else 28, (-3, 5))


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
    cells[22] = feeding_pose(eating_arm(tall), biting=True)
    cells[23] = feeding_pose(eating_arm(tall, ready))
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
