"""상점 목록의 기존 48px 캔버스를 첫 화면·장비·케이지별 무손실 WebP로 묶는다. 상품/그림 변경 뒤 실행.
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
  await Promise.all([...list.querySelectorAll('img')].map(img => {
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
    groups[first.has(id) ? 'first' : id.startsWith('cage:') ? 'cage' : 'gear'].push({id, cell});
  });
  // PC 목록 한 화면(약 6칸)씩 분리한다. 마지막 상품을 볼 때 나머지 케이지까지 기다리지 않는다.
  const cages = groups.cage;
  delete groups.cage;
  for (let i = 0; i < cages.length; i += 6) groups['cage' + (i / 6)] = cages.slice(i, i + 6);
  const columns = 12, cells = {}, pages = [];
  for (const [key, entries] of Object.entries(groups)) {
    const sheet = document.createElement('canvas');
    sheet.width = columns * 48;
    sheet.height = Math.ceil(entries.length / columns) * 48;
    const ctx = sheet.getContext('2d');
    const start = Object.keys(cells).length;
    entries.forEach(({id, cell}, i) => {
      ctx.drawImage(cell, i % columns * 48, Math.floor(i / columns) * 48);
      cells[id] = start + i;
    });
    pages.push({key, start, data:sheet.toDataURL()});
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
            image.save(packed, "WEBP", lossless=True, exact=True)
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
    js += json.dumps(rows, ensure_ascii=False, indent=2) + ";\n"
    (DEST / "rows.js").write_bytes(js.encode())


if __name__ == "__main__":
    main()
