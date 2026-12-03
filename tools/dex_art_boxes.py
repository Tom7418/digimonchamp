"""도감 그림(web/assets/dex/portraits.png)의 칸마다 실제 그림 영역을 portraits.js entries[이름].box = [x, y, w, h]로 적는다.
도감 화면이 빈 여백을 빼고 그림만 키워 보이는 데 쓴다(웹판 배치, 형규 지정 2026-12-03 '도감 디지몬을 더 크게').
tools/extract_dex_art.py로 그림을 다시 만든 뒤 이어서 실행한다.  사용: python tools/dex_art_boxes.py"""
import json
from pathlib import Path
from PIL import Image

web = Path(__file__).resolve().parents[1] / 'web/assets/dex'
src = (web / 'portraits.js').read_text(encoding='utf-8')
head = 'window.DEX_ART='
art = json.loads(src[len(head):].rstrip().rstrip(';'))
im = Image.open(web / 'portraits.png').convert('RGBA')
W, H, cols = art['cellWidth'], art['cellHeight'], art['columns']
for e in art['entries'].values():
    x, y = e['index'] % cols * W, e['index'] // cols * H
    bb = im.crop((x, y, x + W, y + H)).getchannel('A').getbbox()
    e['box'] = [bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]]
(web / 'portraits.js').write_text(head + json.dumps(art, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
print(len(art['entries']), 'boxes')
