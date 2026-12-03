"""Pack the six new key poses of each Hawkmon-line species into both game banks."""
from PIL import Image

from build_wormmon_young_hd import TOOLS, bound, save_sheets, tint, variation


def passing_step(idle):
    # Lift the visible right foot on the return step. Keep its ankle attached.
    frame = idle.copy()
    region = (98, 108, 128, 124)
    foot = frame.crop(region)
    frame.paste((0, 0, 0, 0), region)
    frame.alpha_composite(foot.resize((foot.width, foot.height - 5), Image.Resampling.BOX),
                          (region[0], region[1]))
    return frame


def build(name):
    species = name.split('_')[1]
    sheet = Image.open(TOOLS / f'{species}-hd-poses.png').convert('RGBA')
    w, h = sheet.width // 6, sheet.height
    idle, move, strike, hurt, prone, skill = [
        sheet.crop((i*w, 0, (i+1)*w, h)) for i in range(6)
    ]
    rest = variation(prone, height=.96)
    ready = variation(idle, height=.91, width=1.04, shift=2)
    celebrate = variation(move, lift=6, tilt=3)
    cells = [idle, move, strike, hurt, prone, variation(idle, tilt=9, height=.93),
             rest, ready, celebrate, skill, tint(hurt, '#702f40', '#ffddba'),
             tint(hurt, '#232332', '#353548'), tint(idle, '#dddaca', '#fffff0')]
    cells.extend(bound(cells[i]) for i in (0, 1, 3, 6, 5))
    cells.append(variation(idle, height=.97, width=1.015))
    cells.append(passing_step(idle) if species == 'hawkmon'
                 else variation(idle, height=.91, width=1.04, lift=2))
    save_sheets(name, cells, portrait_file=False)


if __name__ == '__main__':
    from build_silphymon_hd import build as build_silphymon

    for species_id in ('x008_pururumon', 'x009_poromon', 'x010_hawkmon', 'x011_aquilamon'):
        build(species_id)
    build_silphymon()
