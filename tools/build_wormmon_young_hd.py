"""Build the three early-stage HD banks and their matching 1x sheets (Pillow)."""
from pathlib import Path

from sprite_outline import clean_outline
from PIL import Image, ImageDraw, ImageOps

from feeding_poses import feeding_cells
from evolve_cells import whiten

TOOLS = Path(__file__).resolve().parent
ASSETS = TOOLS.parent / "web" / "assets"
CELL = (192, 168)


def variation(source, tilt=0, width=1, height=1, shift=0, lift=0):
    left, top, right, bottom = source.getbbox()
    art = source.crop((left, top, right, bottom))
    if tilt:
        art = art.rotate(tilt, Image.Resampling.BICUBIC, expand=True)
        art = art.crop(art.getbbox())
    art = art.resize((round(width * art.width), round(height * art.height)), Image.Resampling.LANCZOS)
    x, y = (left + right - art.width) // 2 + shift, bottom - lift - art.height
    assert x >= 0 and y >= 0 and x + art.width < source.width and y + art.height < source.height
    frame = Image.new("RGBA", source.size)
    frame.paste(art, (x, y))
    return frame


def bound(source):
    left, top, right, bottom = source.getbbox()
    # Draw the capture cord within the opaque body, below the face.
    y = bottom - max(5, (bottom - top) // 5)
    cord = Image.new("RGBA", source.size)
    draw = ImageDraw.Draw(cord)
    for offset, color, width in [(0, "#56415a", 4), (-1, "#dfb87b", 2)]:
        draw.line((left, y + offset, right, y + 4 + offset), fill=color, width=width)
    result = Image.alpha_composite(source, cord)
    result.putalpha(source.getchannel("A"))
    return result


def tint(source, dark, light):
    result = ImageOps.colorize(ImageOps.grayscale(source), dark, light).convert("RGBA")
    result.putalpha(source.getchannel("A"))
    return result


def build(name, species, fall_angle, scale=1):
    poses = Image.open(TOOLS / f"{species}-hd-poses.png").convert("RGBA")
    idle, walk, attack, hurt, sleep = [
        poses.crop((i * 192, 0, (i + 1) * 192, 168)) for i in range(5)
    ]
    if scale != 1:
        # 발끝 줄과 몸 가로 중심은 그대로 두고 크기만 줄인다 (같은 세대 원작 크기 비율에 맞추기)
        idle, walk, attack, hurt, sleep = [variation(p, width=scale, height=scale) for p in (idle, walk, attack, hurt, sleep)]
    cells = [
        idle, walk, attack, hurt, variation(sleep, tilt=fall_angle, height=.86),
        Image.open(TOOLS / f"{species}-hd-blink.png").convert("RGBA"), sleep,
        variation(idle, tilt=-7, height=.92, shift=3),
        Image.open(TOOLS / f"{species}-hd-cheer.png").convert("RGBA"),
        variation(attack, tilt=-5, width=1.06, shift=-4, lift=2),
        tint(hurt, "#70323d", "#ffd9ad"), tint(hurt, "#1f2432", "#323948"),
        tint(idle, "#deded0", "#fffff1"),
    ]
    cells.extend(bound(cells[i]) for i in (0, 1, 3, 6, 5))
    save_sheets(name, cells, portrait_file=species == "leafmon")
    whiten(ASSETS / f"{name}.png", 48, 42, 0, [12], 1)
    whiten(ASSETS / "hd" / f"{name}.png", 48, 42, 0, [12], 4)


def save_sheets(name, cells, portrait_file):
    cells = [*cells, *feeding_cells(name, cells[0], bound)]
    w, h = cells[0].size
    bw, bh = w // 4, h // 4
    hd = Image.new("RGBA", (w * len(cells), h))
    base = Image.new("RGBA", (bw * len(cells), bh))
    for i, cell in enumerate(cells):
        assert cell.size == (w, h) and cell.getbbox()
        cell = clean_outline(cell)
        hd.paste(cell, (w * i, 0))
        base.paste(cell.resize((bw, bh), Image.Resampling.BOX), (bw * i, 0))
    hd.save(ASSETS / "hd" / f"{name}.png", optimize=True)
    base.save(ASSETS / f"{name}.png", optimize=True)
    first = base.crop((0, 0, bw, bh))
    if portrait_file:
        art = first.crop(first.getbbox())
        portrait = Image.new("RGBA", (96, 80))
        portrait.paste(art, ((96 - art.width) // 2, 76 - art.height))
        portrait.save(ASSETS / f"{name}-portrait.png")
    print(name, "idle bounds", first.getbbox())


if __name__ == "__main__":
    build("x002_leafmon", "leafmon", 58)
    build("x003_minomon", "minomon", 66)
    # 추추몬: 처음 그림(1배 27×21.5)은 원작 성장기 38종(중간값 18×20, 최대 폭 27)보다 면적이 1.6배라 0.8배로 줄임 (형규 지정 2026-12-01)
    build("x004_wormmon", "wormmon", 18, scale=.8)
