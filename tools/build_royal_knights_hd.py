"""Pack the eight authored actions into 1× and 4× game sheets."""
from PIL import Image

from build_wormmon_young_hd import TOOLS, bound, save_sheets, tint, variation


def build(sprite_id, species):
    strip = Image.open(TOOLS / f'{species}-hd-poses.png').convert('RGBA')
    w, h = 384, 288
    assert strip.size == (8*w, h)
    idle, step, strike, shot, hurt, down, return_step, ready = [
        strip.crop((i*w, 0, (i+1)*w, h)) for i in range(8)
    ]
    cells = [idle, step, strike, hurt, down, variation(idle, tilt=5, height=.96),
             variation(down, height=.97), ready, variation(step, lift=7), shot,
             tint(hurt, '#702f40', '#ffddba'), tint(hurt, '#232332', '#353548'),
             tint(idle, '#dddaca', '#fffff0')]
    cells.extend(bound(cells[i]) for i in (0, 1, 3, 6, 5))
    cells.extend([variation(idle, height=.98), return_step])
    save_sheets(sprite_id, cells, portrait_file=False)


if __name__ == '__main__':
    build('x013_omegamon', 'omegamon')
    build('x014_examon', 'examon')
