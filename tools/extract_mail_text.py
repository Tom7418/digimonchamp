"""원본 메일 글(root/ui/txt/mail_text_txt.dat)에서 웹판 메일이 쓰는 줄만 뽑아 src/data/mail-text.txt로 만든다.

형규 결정(2026-12-17): 도움말·계절·어머니 소식·안내·라이벌·매입 메일은 웹판에서 새로 쓴 글 대신 원작 글을 그대로 쓴다.
뽑는 줄은 src/data/events.txt(tools/extract_events.py)의 본문 글 번호와 선물 '받을 때 글 번호'뿐이다.

원작 글 안의 표시
- '\\n' 두 글자 = 줄바꿈 (172번처럼 '\\\\n'으로 잘못 들어간 곳도 줄바꿈으로 본다 — 원작 오타)
- [5] = 디지몬 이름, [4] = 숫자(가격·비트). overlay9_18 0x2129944가 0x0207DAAC(이름 칸 디지몬+0x2C, 자리 1, 5)로
  [5] 자리에 무작위 디지몬 이름을 넣는다. (을)를·(은)는 같은 조사 표기는 원작 그대로 둔다.

사용 (Windows PowerShell): python tools/extract_mail_text.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root"
"""
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / 'tools'))
from extract_text import read_dat  # noqa: E402

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
mail = read_dat(ROOT / 'ui/txt/mail_text_txt.dat')
used = set()
for line in (REPO / 'src/data/events.txt').read_text(encoding='utf-8').splitlines():
    f = line.split('|')
    if f[0] == 'event':
        used.add(int(f[3]))
    elif f[0] == 'gift' and int(f[5]) >= 0:
        used.add(int(f[5]))
out = ['# 원작 메일 글 (tools/extract_mail_text.py, root/ui/txt/mail_text_txt.dat). 손으로 고치지 말 것.',
       '# 형규 결정 2026-12-17: 웹판 메일은 원작 글을 쓴다. 번호|본문 (\\n = 줄바꿈, [5] 디지몬 이름, [4] 숫자)']
for n in sorted(used):
    text = mail[n].strip().replace('\r', '').replace('\n', '\\n')
    out.append(f'{n}|{text}')
(REPO / 'src/data/mail-text.txt').write_text('\n'.join(out) + '\n', encoding='utf-8')
print(f'{len(used)}줄 -> src/data/mail-text.txt')
