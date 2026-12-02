"""Build Paildramon's display, collision and portrait assets from six HD key poses."""
from PIL import Image

from build_wormmon_young_hd import TOOLS, bound, save_sheets, tint, variation


def main():
    poses = Image.open(TOOLS / "paildramon-hd-poses.png").convert("RGBA")
    w, h = 288, 224
    assert poses.size == (6 * w, h)
    idle, step, thrust, hurt, down, cannons = [
        poses.crop((i * w, 0, (i + 1) * w, h)) for i in range(6)
    ]
    cells = [
        idle, step, thrust, hurt, down, variation(idle, tilt=5, height=.94),
        variation(down, height=.91), variation(idle, height=.91, shift=4),
        variation(step, tilt=4, lift=7), cannons,
        tint(hurt, "#71353d", "#ffe6af"), tint(hurt, "#19202b", "#384358"),
        tint(idle, "#dcded2", "#fffde9"),
    ]
    cells.extend(bound(cells[i]) for i in (0, 1, 3, 6, 5))
    # Recoil above the belt. The hip mounts, gripping claws and planted feet stay aligned.
    recoil = cannons.copy()
    belt_y = 104
    for y in range(belt_y):
        displacement = min(6, round((belt_y - y) / 10))
        row = cannons.crop((0, y, w, y + 1))
        recoil.paste(row, (displacement, y))
    cells.extend([variation(idle, height=.98), recoil])
    save_sheets("x007_paildramon", cells, portrait_file=True)


if __name__ == "__main__":
    main()
