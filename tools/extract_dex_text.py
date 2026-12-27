"""원작 도감 글(프로필 설명·기술 설명)을 웹판 도감이 읽는 파일로 뽑는다 (형규 지정 2026-12-28 — 원작 문장판 검토용).

사용법 (Windows PowerShell):
    python tools/extract_dex_text.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root" web/assets/dex-text.js

원본 root/ui/txt/db_txt_list_txt.dat 구성(2026-12-28 확인):
    0~215 종 이름(도감 순서) · 216~431 종 프로필 설명 · 432~792 기술 이름 · 793~1153 기술 설명(기술 이름 번호 + 361)
결과: window.DEX_TEXT = { profile: { 종 이름: 글 }, skill: { 기술 이름 번호: 글 } }
원작 문장이라 저장소에 올릴지는 형규 결정을 따른다(메일 글과 같은 방식).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract_text import read_dat  # noqa: E402

NAMES, PROFILES, SKILL_NAMES, SKILL_DESCS = 0, 216, 432, 793
SPECIES = 216
SKILLS = SKILL_DESCS - SKILL_NAMES  # 361


def clean(s: str) -> str:
    return s.replace('\\n', '\n').replace('⎋', '').strip()


def main():
    root, out = Path(sys.argv[1]), Path(sys.argv[2])
    lines = read_dat(root / 'ui' / 'txt' / 'db_txt_list_txt.dat')
    # 이름이 같은 종(가루몬·가루몬(흑) 등)이 있어 이름이 아니라 순서로 짝짓는다: db 0~215 순서 = 원본 디지몬 표 순서 = src/data/species.txt 순서(2026-12-28 확인)
    species = Path(__file__).resolve().parent.parent / 'src' / 'data' / 'species.txt'
    names = [l.split('|')[0] for l in species.read_text(encoding='utf-8').splitlines() if l.strip() and not l.startswith('#')][:SPECIES]
    assert len(names) == SPECIES, len(names)
    profile = {names[i]: clean(lines[PROFILES + i]) for i in range(SPECIES)}
    skill = {str(SKILL_NAMES + i): clean(lines[SKILL_DESCS + i]) for i in range(SKILLS)}
    body = json.dumps({'profile': profile, 'skill': skill}, ensure_ascii=False, separators=(',', ':'))
    out.write_text('// 원작 도감 글 (tools/extract_dex_text.py가 원본 db_txt_list에서 뽑음 — 손으로 고치지 않는다)\nwindow.DEX_TEXT=' + body + ';\n', encoding='utf-8')
    print(f'프로필 {len(profile)}종, 기술 설명 {len(skill)}개 → {out}')


if __name__ == '__main__':
    main()
