"""Load authored bite and chew cells and apply the capture belt to each."""
from pathlib import Path

from PIL import Image


def feeding_cells(sprite_id, idle, bind):
    species = sprite_id.split('_', 1)[1]
    with Image.open(Path(__file__).with_name(f'{species}-hd-meal.png')) as poses:
        w, h = idle.size
        if poses.size != (2 * w, h):
            raise ValueError(f'{sprite_id}: meal sheet must contain two {w}x{h} cells')
        bite = poses.crop((0, 0, w, h))
        chew = poses.crop((w, 0, 2 * w, h))
    return [bite, chew, bind(bite), bind(chew)]
