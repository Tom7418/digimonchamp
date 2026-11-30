"""Draw the approved added Digimon designs on the native sprite grid."""

from pathlib import Path
import struct
import zlib


ASSETS = Path(__file__).resolve().parents[1] / "web" / "assets"


class Dot:
    def __init__(self):
        self.points = {}

    def pixel(self, x, y, color):
        self.points[x, y] = color

    def line(self, points, color):
        for (x, y), (tx, ty) in zip(points, points[1:]):
            dx, dy = abs(tx - x), -abs(ty - y)
            sx, sy = (1 if x < tx else -1), (1 if y < ty else -1)
            err = dx + dy
            while True:
                self.pixel(x, y, color)
                if (x, y) == (tx, ty):
                    break
                twice = 2 * err
                if twice >= dy:
                    err += dy
                    x += sx
                if twice <= dx:
                    err += dx
                    y += sy

    def fill(self, vertices, color):
        for y in range(min(y for _, y in vertices), max(y for _, y in vertices) + 1):
            cuts = []
            for (x, y0), (xx, y1) in zip(vertices, vertices[1:] + vertices[:1]):
                if min(y0, y1) <= y < max(y0, y1):
                    cuts.append(x + (y - y0) * (xx - x) / (y1 - y0))
            cuts.sort()
            for lo, hi in zip(cuts[::2], cuts[1::2]):
                for x in range(round(lo), round(hi) + 1):
                    self.pixel(x, y, color)
        self.line(vertices + vertices[:1], color)

    def part(self, outer, main, outline, light=(), shade=()):
        self.fill(outer, main)
        if light:
            self.fill(light, main + 1)
        if shade:
            self.fill(shade, main - 1)
        self.line(outer + outer[:1], outline)


def eyes(p, x, y, closed=False, blue=False):
    if closed:
        p.line([(x, y), (x + 1, y + 1), (x + 2, y)], 1)
    else:
        p.fill([(x, y), (x + 2, y), (x + 2, y + 3), (x, y + 3)], 13)
        if blue:
            p.line([(x, y + 2), (x + 1, y + 3), (x + 2, y + 2)], 12)
        p.pixel(x, y, 14)


def leaf(p, pose):
    stretch = int(pose in {"walk", "skill", "attack"})
    low = pose in {"sleep", "down", "eat"}
    dy = 3 if low else 0
    p.part([(8, 10), (8, 5 + dy), (10, 2 + dy), (14, 0 + dy), (16, 2 + dy), (13, 5 + dy), (10, 5 + dy)],
           3, 1, [(10, 3 + dy), (14, 1 + dy), (13, 3 + dy)])
    p.part([(0, 9 + dy), (3, 6 + dy), (7 + stretch, 6 + dy), (11 + stretch, 8 + dy),
            (13 + stretch, 12), (11, 15), (2, 15), (0, 13)], 3, 1,
           [(2, 9 + dy), (5, 7 + dy), (8, 8 + dy), (5, 10 + dy)],
           [(8, 11), (12, 12), (10, 14), (5, 14)])
    if low:
        p.line([(2, 11 + int(dy > 1)), (3, 12 + int(dy > 1)), (4, 11 + int(dy > 1))], 1)
    else:
        p.pixel(2, 10, 13)
        p.line([(5, 9), (5, 11)], 13)
        p.pixel(5, 9, 14)
    p.part([(0, 12), (2, 11), (4, 12), (3, 14), (1, 14)], 6, 5)


def minomon(p, pose):
    low = pose in {"sleep", "down"}
    shift = 2 if low else (1 if pose in {"walk", "eat", "skill"} else 0)
    p.line([(9, 9 + shift), (10, 6 + shift), (12, 4 + shift), (14, 3 + shift), (15, 1 + shift), (18, 0 + shift)], 9)
    p.part([(1, 13), (5, 10), (14, 10), (17, 13), (15, 14), (18, 16), (14, 17),
            (15, 18), (12, 19), (10, 21), (7, 19), (5, 19), (4, 17), (2, 17), (3, 15), (0, 15)],
           10, 9, [(2, 13), (7, 14), (5, 16)], [(8, 16), (15, 14), (13, 18), (10, 20)])
    p.line([(4, 16), (8, 17), (10, 16), (13, 17), (15, 15)], 9)
    p.line([(6, 18), (8, 18), (9, 19)], 11)
    p.part([(4, 8 + shift), (5, 4 + shift), (8, 3 + shift), (7, 7 + shift),
            (10, 7 + shift), (17, 5 + shift), (19, 5 + shift), (16, 8 + shift), (13, 9 + shift),
            (13, 12 + shift), (10, 14 + shift), (5, 14 + shift), (2, 12 + shift), (2, 10 + shift)],
           3, 1, [(4, 9 + shift), (8, 8 + shift), (10, 9 + shift), (8, 11 + shift)])
    p.pixel(3, 10 + shift, 13)
    if low or pose == "hurt":
        p.line([(7, 10 + shift), (8, 11 + shift), (9, 10 + shift)], 1)
    else:
        p.line([(9, 10 + shift), (9, 11 + shift)], 13)
        p.pixel(9, 10 + shift, 14)
    p.part([(3, 10 + shift), (5, 10 + shift), (7, 12 + shift), (6, 14 + shift), (4, 14 + shift), (3, 13 + shift)],
           6, 5)
    p.line([(4, 11 + shift), (5, 12 + shift), (4, 13 + shift)], 7)


def wormmon(p, pose):
    low = pose in {"sleep", "down", "eat"}
    dy = 4 if low else 0
    dx = -2 if pose in {"attack", "skill"} else 0
    p.part([(8, 16), (15, 12), (20, 13), (24, 18), (23, 23), (19, 25), (9, 25), (6, 21)],
           3, 1, [(9, 17), (14, 15), (17, 16), (13, 19)], [(15, 20), (20, 19), (23, 21), (19, 24), (12, 24)])
    p.line([(16, 15), (19, 18), (20, 22)], 2)
    p.line([(20, 15), (22, 17), (23, 20)], 2)
    gait = int(pose in {"walk", "joy"})
    for x, y in [(8, 24 - gait), (13, 25), (19, 23 + gait), (23, 21)]:
        p.part([(x - 2, y - 4), (x, y - 4), (x + 1, y - 2), (x, y), (x - 2, y)], 6, 5)
        p.pixel(x - 1, y - 3, 7)
    p.part([(8+dx, 7+dy), (6+dx, 3+dy), (3+dx, 2+dy), (0+dx, 4+dy),
            (-1+dx, 8+dy), (1+dx, 6+dy), (4+dx, 4+dy), (6+dx, 8+dy)], 3, 1)
    p.part([(12+dx, 6+dy), (16+dx, 2+dy), (20+dx, 1+dy), (23+dx, 3+dy),
            (24+dx, 9+dy), (22+dx, 6+dy), (20+dx, 4+dy), (17+dx, 4+dy), (14+dx, 8+dy)], 3, 1)
    p.part([(1+dx, 11+dy), (3+dx, 8+dy), (6+dx, 6+dy), (12+dx, 6+dy), (15+dx, 9+dy),
            (16+dx, 14+dy), (14+dx, 18+dy), (10+dx, 20+dy), (4+dx, 19+dy), (1+dx, 16+dy)],
           3, 1, [(3+dx,11+dy),(5+dx,8+dy),(11+dx,8+dy),(12+dx,10+dy)],
           [(11+dx, 15+dy),(15+dx, 13+dy),(14+dx,17+dy),(11+dx,19+dy),(7+dx,19+dy)])
    p.line([(7+dx, 8+dy), (8+dx, 10+dy), (10+dx, 10+dy)], 6)
    p.pixel(9+dx, 9+dy, 6)
    p.pixel(3+dx, 12+dy, 13)
    eyes(p, 11+dx, 11+dy, low or pose == "hurt", True)
    p.part([(5+dx, 13+dy), (8+dx, 13+dy), (9+dx, 15+dy), (8+dx, 18+dy), (5+dx, 17+dy), (4+dx, 15+dy)],
           10, 9)
    p.line([(5+dx, 14+dy), (6+dx, 15+dy), (5+dx, 16+dy)], 11)


def fighter(p, pose, species):
    jewel = species == "jewel"
    blue = species == "xv"
    low = pose in {"sleep", "down", "eat"}
    forward = pose in {"skill", "attack"}
    lean = -3 if forward else (2 if pose == "hurt" else 0)
    head_y = 7 if low else (2 if pose == "guard" else 0)
    step = 3 if pose in {"walk", "skill", "joy"} else 0
    if blue:
        p.part([(17, 16), (23, 19), (27, 17), (29, 14), (29, 20), (26, 23), (20, 23)], 3, 1)
        p.part([(16, 9+head_y), (21, 1+head_y), (27, 6+head_y), (28, 14+head_y),
                (25, 12+head_y), (23, 15+head_y), (21, 12+head_y), (18, 15+head_y)], 8, 6,
               [(20, 6+head_y), (21, 3+head_y), (25, 6+head_y), (24, 9+head_y)])
    else:
        p.part([(16, 9+head_y), (22, 8+head_y), (28, 13+head_y), (30, 19+head_y),
                (25, 17+head_y), (20, 16+head_y), (16, 13+head_y)], 8, 6)
        p.line([(21, 11+head_y), (27, 16+head_y)], 7)
    hip_y = 17 + (3 if low else 0)
    p.part([(12,hip_y),(17,hip_y),(19+step,24),(23+step,26),(22+step,28),(16+step,28),(14,25)], 3, 1)
    p.part([(10,hip_y),(15,hip_y),(12-step,24),(13-step,26),(10-step,28),(5-step,28),(4-step,26),(8-step,23)], 3, 1,
           [(9,hip_y+1),(12,hip_y+1),(9-step,24),(7-step,25)])
    for foot in (6-step, 17+step):
        p.line([(foot, 27),(foot+4,27)], 4 if jewel else 8)
    p.part([(9+lean,9+head_y),(15+lean,8+head_y),(19,12+head_y),(19,17),(15,21),(11,20),(8,16)], 3, 1,
           [(10+lean,10+head_y),(14+lean,10+head_y),(16,13+head_y),(10,15)],
           [(16,14+head_y),(18,14+head_y),(18,17),(15,20),(12,19)])
    arm_x = (2 if forward else (7 if pose == "joy" else 5))
    arm_y = (10 if pose == "joy" else (13 if forward else 18))
    arm_base = 12 + head_y
    p.part([(9+lean,arm_base),(11+lean,arm_base),(10+lean,arm_base+4),(arm_x+2,arm_y+2),
            (arm_x,arm_y+2),(arm_x-1,arm_y),(7+lean,arm_base+1)], 3 if blue else 7, 1)
    p.part([(16+lean,11+head_y),(20,12+head_y),(23,17),(22,20),(18,21),(17,17)], 3 if blue or jewel else 7, 1)
    p.pixel(arm_x, arm_y+1, 8)
    p.line([(19,19),(21,19)], 8)
    if not jewel and not blue:
        p.part([(16+lean,11+head_y),(18+lean,9+head_y),(21,10+head_y),
                (22,12+head_y),(19,14+head_y),(16,13+head_y)], 7, 6)
        p.pixel(19,11+head_y,14)
        p.line([(arm_x, arm_y+2),(arm_x-2, arm_y+3)], 14)
    if jewel:
        for x, y in [(10+lean,12+head_y),(17,13+head_y),(20,16),(12,17),(11-step,23),(18+step,23)]:
            p.fill([(x-1,y),(x,y-1),(x+1,y),(x+1,y+1),(x,y+2),(x-1,y+1)], 10)
            p.pixel(x, y, 11)
        p.line([(11,19),(14,19),(16,18)], 12)
        if forward:
            p.line([(-9,17),(arm_x,16),(18,15)], 10)
            p.part([(-10,16),(-6,14),(-7,16),(-4,16),(-7,17),(-6,19)], 12, 13)
        else:
            p.line([(0,3),(arm_x,arm_y),(11,27)], 10)
            p.part([(-3,0),(1,3),(1,-1),(3,4),(0,6),(-4,4),(-1,4)], 12, 13)
    if blue:
        p.line([(9+lean,11+head_y),(14,16),(17,18)], 8)
        p.line([(16+lean,10+head_y),(13,14),(10,18)], 8)
        p.part([(1+lean,7+head_y),(4+lean,4+head_y),(7+lean,3+head_y),(9+lean,0+head_y),
                (13+lean,0+head_y),(12+lean,3+head_y),(16+lean,3+head_y),(14+lean,6+head_y),
                (15+lean,10+head_y),(11+lean,13+head_y),(5+lean,12+head_y),(2+lean,10+head_y)],
               3, 1, [(5+lean,5+head_y),(10+lean,3+head_y),(11+lean,5+head_y),(6+lean,8+head_y)])
        p.part([(2+lean,5+head_y),(1+lean,1+head_y),(5+lean,5+head_y),(5+lean,7+head_y)], 8, 6)
        p.line([(3+lean,10+head_y),(8+lean,10+head_y),(10+lean,9+head_y)], 8)
        p.line([(7+lean,5+head_y),(8+lean,6+head_y),(10+lean,4+head_y)], 10)
        p.line([(9+lean,7+head_y),(11+lean,7+head_y)], 13)
        p.pixel(10+lean,7+head_y,12)
    else:
        p.line([(9+lean,5+head_y),(7+lean,0+head_y),(10+lean,-2+head_y),(16+lean,0+head_y),(18+lean,3+head_y)], 1)
        p.line([(12+lean,5+head_y),(14+lean,0+head_y),(19+lean,-1+head_y),(23+lean,3+head_y)], 1)
        if not jewel:
            p.line([(20+lean,1+head_y),(23+lean,3+head_y),(25+lean,3+head_y)], 12)
        p.part([(5+lean,6+head_y),(8+lean,3+head_y),(12+lean,3+head_y),(15+lean,6+head_y),
                (15+lean,10+head_y),(11+lean,13+head_y),(7+lean,12+head_y),(5+lean,9+head_y)],
               3, 1, [(7+lean,6+head_y),(9+lean,4+head_y),(12+lean,5+head_y),(10+lean,7+head_y)])
        p.line([(6+lean,7+head_y),(8+lean,8+head_y)], 12)
        p.line([(10+lean,8+head_y),(13+lean,6+head_y)], 12)
        p.pixel(12+lean,7+head_y,14)


PAL = {
    "leaf": ("253a22 3d582b 68874a a4bf67 5d3848 c47b8b e8a3a8 c6d58a 643627 b16848 d48a56 709a8a 27312b e7e7c5 a5844c"),
    "mino": ("354331 69825c a1ba81 cddd9a 794757 bb6e83 e5a2a9 747b59 502d24 9c482e da8b51 6c9385 27302a ece9cd 9b7444"),
    "worm": ("2d4125 536a2d 7e9e46 b0c869 613847 a84d73 d57d9c 636849 443751 705580 af91b4 558caa 252b3b e8ecdc 9c7846"),
    "sting": ("23362f 344e36 4c6944 6b8751 733d3c 383c46 545b66 a5b6b9 51616b 8d7448 c7a566 ab4b4b 252a35 d9e3de 675241"),
    "jewel": ("2b412d 426648 729557 abc381 6d493e 415963 7796a3 b4cdd0 715746 b39759 e1cb86 ab4f42 603631 e9dfb0 65462d"),
    "xv": ("223963 2b5487 3274b6 4799cf 75bbdd 595b78 a0acc1 c9ccca e3e8ee edc75e e9d992 c84a47 172342 e8e5d9 745b38"),
}

BASE_POSES = (
    "idle", "walk", "attack", "hurt", "down", "eat", "sleep", "guard", "joy", "skill",
    "hurt", "hurt", "idle", "idle", "walk", "hurt", "sleep", "eat",
)
XV_POSES = (
    "idle idle sleep sleep walk walk hurt hurt hurt guard attack guard skill hurt skill idle "
    "attack walk hurt walk guard sleep eat idle sleep idle idle sleep sleep walk walk hurt "
    "walk hurt walk guard sleep eat idle sleep hurt hurt down idle joy hurt guard guard joy "
    "guard skill guard joy guard joy idle down hurt idle walk walk"
).split()


def draw(species, pose):
    p = Dot()
    if species == "leaf":
        leaf(p, pose)
    elif species == "mino":
        minomon(p, pose)
    elif species == "worm":
        wormmon(p, pose)
    else:
        fighter(p, pose, species)
    return p.points


def frame(species, pose, size, baseline, index):
    w, h = size
    shape = draw(species, pose)
    if pose == "down" and species in {"mino", "sting", "jewel", "xv"}:
        shape = {(y, -x): color for (x, y), color in shape.items()}
    x0 = min(x for x, _ in shape)
    x1 = max(x for x, _ in shape)
    y0 = min(y for _, y in shape)
    y1 = max(y for _, y in shape)
    x_shift = (w - (x1 - x0 + 1)) // 2 - x0
    y_shift = baseline - 1 - y1
    if pose == "joy":
        y_shift = max(-y0, y_shift - 2)
    if pose == "walk" and species in {"leaf", "mino"}:
        y_shift = max(-y0, y_shift - 1)
    if species == "xv" and index in (1, 3, 5, 26, 28, 30, 60):
        y_shift += 1
    if species == "xv" and index in (5, 30, 60):
        x_shift += 1
    status = {40: 16, 41: 16, 42: 17, 58: 18} if species == "xv" else {10: 16, 11: 17, 12: 18}
    bound = 25 <= index <= 39 if species == "xv" else 13 <= index <= 17
    points = {}
    for (x, y), color in shape.items():
        x, y = x+x_shift, y+y_shift
        if not (0 <= x < w and 0 <= y < h):
            raise ValueError((species, pose, index, x, y))
        if bound and baseline - 6 <= y <= baseline - 5:
            color = 15 if (x+y) % 4 < 2 else 10
        points[x, y] = status.get(index, color)
    return points


def chunk(tag, payload):
    return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", zlib.crc32(tag + payload))


def save_png(path, width, height, frames, palette, cell_width):
    rows = [bytearray(width) for _ in range(height)]
    for i, points in enumerate(frames):
        for (x, y), color in points.items():
            rows[y][i * cell_width + x] = color
    header = struct.pack(">IIBBBBB", width, height, 8, 3, 0, 0, 0)
    pixels = b"".join(b"\0" + row for row in rows)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) +
                     chunk(b"PLTE", palette) + chunk(b"tRNS", b"\0") +
                     chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b""))


def artwork_bounds(points):
    xs, ys = zip(*points)
    return min(xs), min(ys), max(xs) - min(xs) + 1, max(ys) - min(ys) + 1


def apply_xv_walk_study(frames):
    # Native 29 × 29 crops at (21, 2), indexed in the species palette.
    source = Path(__file__).with_name("xvmon-b-walk.pixels").read_text(encoding="ascii")
    idle, step = [
        {(21 + x, 2 + y): int(dot, 16)
         for y, row in enumerate(pose.splitlines())
         for x, dot in enumerate(row) if dot != "."}
        for pose in source.strip().split("\n\n")
    ]
    frames[0] = idle
    # Lower the upper body on the second idle beat while keeping the feet planted.
    frames[1] = {(x, y + int(y < 19)): color for (x, y), color in idle.items()}
    for cell in (4, 59):
        frames[cell] = idle
    for cell in (5, 60):
        frames[cell] = step


def main():
    for name, species, w, h, baseline, portrait_file in (
        ("x001_xvmon", "xv", 64, 45, 31, False),
        ("x002_leafmon", "leaf", 48, 42, 29, True),
        ("x003_minomon", "mino", 48, 42, 29, False),
        ("x004_wormmon", "worm", 48, 42, 30, False),
        ("x005_stingmon", "sting", 64, 45, 31, True),
        ("x006_jewelbeemon", "jewel", 72, 56, 42, True),
    ):
        palette = bytes.fromhex("000000 " + PAL[species] + " d35a50 23272f ffffff")
        poses = XV_POSES if species == "xv" else BASE_POSES
        frames = [frame(species, pose, (w, h), baseline, i) for i, pose in enumerate(poses)]
        if species == "xv":
            apply_xv_walk_study(frames)
        save_png(ASSETS / f"{name}.png", w * len(frames), h, frames, palette, w)
        x, y, bw, bh = artwork_bounds(frames[0])
        if portrait_file:
            points = {(xx-x+(96-bw)//2, yy-y+76-bh): c for (xx, yy), c in frames[0].items()}
            save_png(ASSETS / f"{name}-portrait.png", 96, 80, [points], palette, 96)
            x, y, _, _ = artwork_bounds(points)
        print(f"{name}: {len(frames)} frames, portrait ({x}, {y}, {bw}, {bh})")


if __name__ == "__main__":
    main()
