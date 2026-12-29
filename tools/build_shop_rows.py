"""상점 목록의 그림을 첫 화면·장비·케이지별 무손실 WebP로 묶는다. 상품/그림 변경 뒤 실행.
python tools/build_shop_rows.py  (Pillow, Python Playwright + Chromium 필요)
"""
import base64
import json
import zlib
from io import BytesIO
from PIL import Image
from pathlib import Path

from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parents[1] / "web"
DEST = WEB / "assets/shop"

# 게임에서 쓰는 자르기·축소 함수를 그대로 실행한다. 저장 데이터와 네트워크는 사용하지 않는다.
PACK = """async () => {
  const C = ChampCore, save = C.freshSave(0);
  save.champion = true;
  save.titles = C.TITLES.map(t => t.id);
  const all = new Map();
  for (const cages of [save.cages, [], C.CAGES.map(c => c.id)]) {
    for (const it of C.shopItems({...save, cages})) {
      if (it.id !== 'rotten') all.set(it.id.replace(/^cagelv:/, 'cage:'), it);
    }
  }
  const items = [...all.values()];
  document.body.innerHTML = shopViewHtml(C, save, items, -1);
  const list = document.querySelector('.shop-list');
  const inputs = [...list.querySelectorAll('img')];
  await Promise.all(inputs.map(img => {
    img.src = img.dataset.src;
    delete img.dataset.src;
    return img.decode();
  }));
  window.IntersectionObserver = undefined;
  fitShopRowIcons(list);
  // 저랭크에서는 샷 뒤에 미끼·로프가 바로 나온다. 상품 순서가 바뀌어도 ID로 찾는다.
  const first = new Set(['meat', 'bigmeat', 'pill', 'medicine', 'salve', 'wire', 'gear:hand1',
    'gear:hand2', 'gear:rapid1', 'gear:rapid2', 'gear:bait1', 'rope:digi2']);
  const groups = {first: [], gear: [], cage: []};
  [...all.keys()].forEach((id, i) => {
    const cell = list.querySelector('[data-shop-pick="' + i + '"] canvas');
    if (!cell) throw Error(id);
    groups[first.has(id) ? 'first' : id.startsWith('cage:') ? 'cage' : 'gear'].push({id, cell, img:inputs[i]});
  });
  // 중간 묶음은 함께 압축하고 PC에서 한 화면을 채우는 끝 여섯 칸은 따로 전송한다.
  const cages = groups.cage;
  delete groups.cage;
  if (cages.length > 6) groups.cages = cages.slice(0, -6);
  groups.cageEnd = cages.slice(-6);
  const columns = 12, cells = {}, pages = [];
  for (const [key, entries] of Object.entries(groups)) {
    const sheet = document.createElement('canvas');
    // 케이지를 미리 축소하면 보간된 중간색 때문에 무손실 압축 크기가 커진다.
    // 원래 팔레트를 유지한 채 묶고, 투명 여백을 제외한 위치는 빌드 때만 계산한다.
    const cage = key.startsWith('cage');
    const boxes = [];
    sheet.width = cage ? entries.length * 64 : columns * 48;
    sheet.height = cage ? 48 : Math.ceil(entries.length / columns) * 48;
    const ctx = sheet.getContext('2d');
    const start = Object.keys(cells).length;
    entries.forEach(({id, cell, img}, i) => {
      cells[id] = start + i;
      if (!cage) {
        ctx.drawImage(cell, i % columns * 48, Math.floor(i / columns) * 48);
        return;
      }
      const [x, y, w, h] = (img.dataset.crop || '').split(',').map(Number);
      const left = i * 64;
      if (w !== 64 || h !== 48) {
        // 별도 시설 그림을 쓰는 조그레스 케이지 등은 기존 목록의 48px 결과를 유지한다.
        ctx.drawImage(cell, left, 0);
        boxes.push([left, 0, 48, 48]);
        return;
      }
      ctx.drawImage(img, x, y, w, h, left, 0, w, h);
      const pixels = ctx.getImageData(left, 0, w, h).data;
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        if (pixels[(py * w + px) * 4 + 3] <= 8) continue;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px);
        y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      if (x1 < 0) throw Error(id);
      boxes.push([left + x0, y0, x1 - x0 + 1, y1 - y0 + 1]);
    });
    pages.push({key, start, boxes:cage ? boxes : undefined, data:sheet.toDataURL()});
  }
  return {columns, cells, pages};
}"""


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium")
        page = browser.new_page()
        def local(route):
            path = route.request.url.removeprefix("https://shop.local/")
            if not path:
                route.fulfill(body="<html><body></body></html>", content_type="text/html")
            elif path.startswith("assets/") and (WEB / path).resolve().is_relative_to(WEB):
                route.fulfill(path=WEB / path)
            else:
                route.abort()

        page.route("**/*", local)
        page.goto("https://shop.local/")
        for script in ("core.js", "cage-layout.js", "assets/hunt/item-ui.js",
                       "assets/shop/shop-art.js", "shop-view.js"):
            page.add_script_tag(path=WEB / script)
        rows = page.evaluate(PACK)
        browser.close()
    for group in rows["pages"]:
        png = BytesIO(base64.b64decode(group.pop("data").split(",")[1]))
        packed = BytesIO()
        with Image.open(png) as image:
            options = {"method": 6, "quality": 100} if group["key"].startswith("cage") else {}
            image.save(packed, "WEBP", lossless=True, exact=True, **options)
            if Image.open(packed).tobytes() != image.tobytes():
                raise ValueError("목록 픽셀이 다릅니다")
        data = packed.getvalue()
        print(group["key"], len(data))
        if group["key"] == "first":
            group["src"] = "data:image/webp;base64," + base64.b64encode(data).decode()
        else:
            filename = "rows-" + group["key"] + ".webp"
            group["src"] = f"assets/shop/{filename}?v={zlib.crc32(data):08x}"
            (DEST / filename).write_bytes(data)
    js = "// tools/build_shop_rows.py 자동 생성\nwindow.SHOP_ROWS = "
    js += json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (DEST / "rows.js").write_bytes(js.encode())


if __name__ == "__main__":
    main()
