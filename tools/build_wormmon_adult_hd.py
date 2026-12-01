"""Build Stingmon and JewelBeemon from their six reviewed poses in original cell order."""
from PIL import Image, ImageDraw

from build_wormmon_young_hd import TOOLS, bound, save_sheets, tint, variation


def spiking_strike(reach):
    # The spike projects from the left-facing gauntlet; fingers stay visible in front.
    spike = Image.new("RGBA", reach.size)
    draw = ImageDraw.Draw(spike)
    draw.polygon([(14, 52), (76, 49), (88, 54), (81, 61)], fill="#752369")
    draw.polygon([(17, 52), (78, 51), (82, 55), (75, 57)], fill="#e75ec0")
    draw.polygon([(19, 52), (74, 51), (79, 53)], fill="#ffe1f4")
    return Image.alpha_composite(spike, reach)


def build(name, species):
    master = Image.open(TOOLS / f"{species}-hd-poses.png").convert("RGBA")
    w = master.width // 6
    idle, alert, step, reach, recoil, prone = [
        master.crop((i * w, 0, (i + 1) * w, master.height)) for i in range(6)
    ]
    skill = spiking_strike(reach) if species == "stingmon" else variation(reach, tilt=5, shift=-8)
    cells = [
        idle, step, reach, recoil, prone, variation(idle, tilt=4, height=.96),
        variation(prone, height=.92), variation(step, height=.93), variation(alert, height=.97, lift=3),
        skill, tint(recoil, "#70323d", "#ffd9ad"), tint(recoil, "#1f2432", "#323948"),
        tint(idle, "#deded0", "#fffff1"),
    ]
    cells.extend(bound(cells[i]) for i in (0, 1, 3, 6, 5))
    save_sheets(name, cells, portrait_file=True)


def main():
    build("x005_stingmon", "stingmon")
    build("x006_jewelbeemon", "jewelbeemon")


if __name__ == "__main__":
    main()
