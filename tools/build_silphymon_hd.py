"""Build Silphymon's banks. Pass Silphymon.png to refresh the poses from the atlas."""
import argparse
from pathlib import Path

from PIL import Image, ImageOps

from build_wormmon_young_hd import TOOLS, bound, save_sheets, tint


CELL = (288, 224)
POSE_SHEET = TOOLS / 'silphymon-hd-poses.png'
# Packed bounds, quarter-turn clockwise, horizontal pelvis anchor in the
# upright source, lift in HD pixels. Left-facing actors share the same origin.
POSES = [
    ((73, 39, 141, 119), False, 39, 0),   # idle
    ((268, 307, 347, 368), True, 34, 0),  # leading foot forward
    ((74, 121, 136, 203), False, 28, 0),  # jab
    ((2, 431, 94, 510), False, 51, 0),    # recoil
    ((2, 5, 96, 36), False, 45, 0),       # down
    ((138, 151, 191, 228), False, 32, 0), # head dipped
    ((2, 5, 96, 36), False, 45, 0),       # lying at rest
    ((96, 431, 175, 510), False, 38, 0),  # wind-up
    ((2, 278, 88, 350), False, 45, 6),    # raised knee
    ((265, 440, 348, 510), False, 40, 0), # arms extended to fire
    ((143, 73, 206, 149), False, 36, 0),  # second idle
    ((90, 243, 168, 299), True, 32, 0),   # trailing foot
    ((435, 387, 510, 443), True, 31, 0),  # passing
    ((256, 242, 333, 305), True, 34, 0),  # weight transfer
]


def import_atlas(path):
    atlas = Image.open(path).convert('RGBA')
    if atlas.size != (512, 512):
        raise ValueError('Expected the 512×512 Silphymon atlas')
    strip = Image.new('RGBA', (CELL[0] * len(POSES), CELL[1]))
    scale = 136 / 80  # 80 source pixels in the standing pose = 34 at 1x
    for i, (box, packed_sideways, pelvis, lift) in enumerate(POSES):
        pose = atlas.crop(box)
        if packed_sideways:
            pose = pose.transpose(Image.Transpose.ROTATE_270)
        pose = ImageOps.mirror(pose)
        size = round(pose.width * scale), round(pose.height * scale)
        x = 144 - round((pose.width - pelvis) * scale)
        y = 168 - size[1] - lift
        assert 0 < x < CELL[0] - size[0] and 0 < y < CELL[1] - size[1]
        strip.paste(pose.resize(size, Image.Resampling.NEAREST), (i * CELL[0] + x, y))
    strip.save(POSE_SHEET, optimize=True)


def build():
    sheet = Image.open(POSE_SHEET).convert('RGBA')
    w, h = CELL
    assert sheet.size == (w * len(POSES), h)
    poses = [sheet.crop((i*w, 0, (i+1)*w, h)) for i in range(len(POSES))]
    cells = poses[:10]
    cells.extend([tint(poses[3], '#702f40', '#ffddba'), tint(poses[3], '#232332', '#353548'),
                  tint(poses[0], '#dddaca', '#fffff0')])
    cells.extend(bound(poses[i]) for i in (0, 1, 3, 6, 5))
    cells.extend(poses[10:])
    save_sheets('x012_silphymon', cells, portrait_file=False)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('atlas', nargs='?', type=Path)
    args = parser.parse_args()
    if args.atlas:
        import_atlas(args.atlas)
    build()
