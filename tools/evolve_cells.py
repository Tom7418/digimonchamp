"""추가 디지몬의 진화 칸(동작 39 'evolving'이 쓰는 칸)을 원작처럼 불투명한 흰색 실루엣으로 만든다.

원작 216종의 진화 칸은 대기 자세 모양을 흰색 (255,255,255) 한 색으로 칠한 불투명 그림이다
(예: 아구몬 칸 64, 진화 연출 overlay18 0x0211E08C·0x0211E194가 동작 39를 고른다 — docs/design.md '진화 애니메이션과 39번 실루엣').
형규 지정(2026-12-09): 추가 디지몬도 원작과 같게. 규칙은 docs/sprite-spec.md 3장.

- 바탕: 동작 0(대기)의 첫 칸.
- 1배 시트: 알파 128 이상을 완전 불투명 흰색, 나머지는 투명.
- HD 시트: 바탕 칸 알파 200 이상은 완전 불투명, 64~199는 가장자리로 그대로, 64 미만(흐린 테두리)은 지운다.
  (Codex HD 그림은 몸 안쪽 알파가 247~253, 바깥에 알파 1~4 흐린 픽셀이 깔려 있어 그대로 쓰면 반투명이 된다)
사용: python tools/evolve_cells.py
"""
import json
import re
import subprocess
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
WHITE = (255, 255, 255)


def banks():
    js = ("global.window=global;for(const f of ['sprites','animations','added-sprites'])require('./web/assets/'+f+'.js');"
          "const A=window.DIGIMON_ANIMATIONS;console.log(JSON.stringify(window.SPRITES.filter(s=>/^x\\d{3}_/.test(s.id))"
          ".map(s=>{const b=A.banks[A.sprites[s.id]];return {...s,base:b[0].frames[0][0],evolve:[...new Set(b[39].frames.map(f=>f[0]))]}})))")
    return json.loads(subprocess.check_output(['node', '-e', js], cwd=ROOT))


def whiten(path, w, h, base, cells, scale):
    sheet = Image.open(path).convert('RGBA')
    W, H = w * scale, h * scale
    alpha = sheet.crop((base * W, 0, base * W + W, H)).getchannel('A')
    if scale == 1:
        alpha = alpha.point(lambda a: 255 if a >= 128 else 0)
    else:
        alpha = alpha.point(lambda a: 255 if a >= 200 else a if a >= 64 else 0)
    cell = Image.new('RGBA', (W, H), WHITE + (0,))
    cell.putalpha(alpha)
    for c in cells:
        sheet.paste(Image.new('RGBA', (W, H)), (c * W, 0))
        sheet.paste(cell, (c * W, 0))
    sheet.save(path)


def main():
    hd = (ROOT / 'web/assets/hd/hd-sprites.js').read_text(encoding='utf-8')
    for s in banks():
        whiten(ROOT / f"web/assets/{s['id']}.png", s['width'], s['height'], s['base'], s['evolve'], 1)
        m = re.search(rf"HD_SPRITES(?:\.{s['id']}|\['{s['id']}'\])\s*=\s*(\d+)", hd)
        if m:
            whiten(ROOT / f"web/assets/hd/{s['id']}.png", s['width'], s['height'], s['base'], s['evolve'], int(m.group(1)))
        print(s['id'], s['name'], '진화 칸', s['evolve'], '바탕', s['base'], 'HD' if m else '')


if __name__ == '__main__':
    main()
