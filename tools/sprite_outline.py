"""Suppress pale matte pixels on the exposed rim of an RGBA sprite cell."""
import numpy as np
from PIL import Image, ImageFilter


def clean_outline(cell):
    rgba = np.array(cell.convert("RGBA"))
    alpha = cell.getchannel("A")
    # A low-alpha fringe from resampling still borders the transparent matte.
    adjacent_alpha = np.asarray(alpha.filter(ImageFilter.MinFilter(3)))
    color = rgba[:, :, :3]
    brightest = color.max(axis=2).astype(int)
    palest = color.min(axis=2).astype(int)
    rim = ((rgba[:, :, 3] > 0) & (adjacent_alpha < 64)
           & (palest >= 135) & (brightest - palest < 85))
    color[rim] = (color[rim].astype(int) * 35 // 100).astype("uint8")
    return Image.fromarray(rgba)
