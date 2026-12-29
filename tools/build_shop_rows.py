"""상점 목록의 기존 48px 캔버스를 한 무손실 WebP로 묶는다. 상품/그림 변경 뒤 실행.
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
  const sheet = document.createElement('canvas');
  const columns = 12, cells = {};
  sheet.width = columns * 48;
  sheet.height = Math.ceil(items.length / columns) * 48;
  const ctx = sheet.getContext('2d');
  await Promise.all([...list.querySelectorAll('img')].map(img => {
    img.src = img.dataset.src;
    delete img.dataset.src;
    return img.decode();
  }));
  window.IntersectionObserver = undefined;
  fitShopRowIcons(list);
  [...all.keys()].forEach((id, i) => {
    const cell = list.querySelector('[data-shop-pick="' + i + '"] canvas');
    if (!cell) throw Error(id);
    ctx.drawImage(cell, i % columns * 48, Math.floor(i / columns) * 48);
    cells[id] = i;
  });
  return {columns, cells, data:sheet.toDataURL()};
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
    png = BytesIO(base64.b64decode(rows.pop("data").split(",")[1]))
    packed = BytesIO()
    with Image.open(png) as image:
        image.save(packed, "WEBP", lossless=True, exact=True)
        if Image.open(packed).tobytes() != image.tobytes():
            raise ValueError("목록 픽셀이 다릅니다")
    data = packed.getvalue()
    rows["src"] = f"assets/shop/rows.webp?v={zlib.crc32(data):08x}"
    js = "// tools/build_shop_rows.py 자동 생성\nwindow.SHOP_ROWS = "
    js += json.dumps(rows, ensure_ascii=False, indent=2) + ";\n"
    (DEST / "rows.webp").write_bytes(data)
    (DEST / "rows.js").write_bytes(js.encode())
    print(len(rows["cells"]), len(data))


if __name__ == "__main__":
    main()
