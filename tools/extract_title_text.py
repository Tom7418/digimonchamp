"""원작 타이틀 매치 설명 글을 웹판이 읽는 파일로 뽑는다 (형규 지정 2026-12-29 — 타이틀 스케줄에서 누르면 보이는 설명).

사용법 (Windows PowerShell):
    python tools/extract_title_text.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root" web/assets/title-text.js

원본 root/ui/txt/txt_list_txt.dat 구성(2026-12-29 확인):
    669~729 타이틀 이름 · 730 튜토리얼 매치 · 731~791 타이틀 설명(이름 줄 + 62) · 792 튜토리얼 설명
    src/data/titles.txt 번호와 이름 순서는 12·51 두 곳이 서로 바뀌어 있어(100 대 1 전쟁 ↔ 천의 영혼) 번호가 아니라 이름으로 짝짓는다
    원작 색 코드 '⎋\r'(노란 글자 시작)·'⎋\x02'(원래 색)는 '⎋ … ⎋' 한 쌍으로 줄여 둔다(한정 조건·인원 낱말)
결과: window.TITLE_TEXT = { m번호: 글 }. 원작 문장이라 도감·메일 글과 같은 방식으로 배포한다(형규 결정 2026-12-28).
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract_text import read_dat  # noqa: E402

NAMES, DESCS = 669, 731


def main():
    root, out = Path(sys.argv[1]), Path(sys.argv[2])
    lines = read_dat(root / 'ui' / 'txt' / 'txt_list_txt.dat')
    rows = [l.split('|') for l in (Path(__file__).resolve().parent.parent / 'src' / 'data' / 'titles.txt').read_text(encoding='utf-8').splitlines() if l.strip() and not l.startswith('#')]
    names = [lines[NAMES + i].strip() for i in range(61)]
    assert len(set(names)) == 61 and sorted(names) == sorted(r[1] for r in rows), '타이틀 이름 목록이 다르다'
    text = {}
    for r in rows:
        n, name = int(r[0]), r[1]
        i = names.index(name)  # 이름이 원작 이름 목록에 한 번만 있는지 아래에서 확인
        text[f'm{n}'] = re.sub(r'⎋[\x00-\x1f]', '⎋', lines[DESCS + i].replace('\\n', '\n')).strip()
    body = json.dumps(text, ensure_ascii=False, separators=(',', ':'))
    out.write_text('// 원작 타이틀 매치 설명 글 (tools/extract_title_text.py가 원본 txt_list에서 뽑음 — 손으로 고치지 않는다)\nwindow.TITLE_TEXT=' + body + ';\n', encoding='utf-8')
    print(f'타이틀 설명 {len(text)}개 → {out}')


if __name__ == '__main__':
    main()
