"""사냥 장비 원본 셀/OAM/NANR를 변환한다. 원본은 배포하지 않는다.

사용: python tools/extract_hunt_equipment.py [원본 root(기본: 저장소의 상위 폴더)]

- 설치 장비 17종(폭탄·마인·함정·미끼·라이트·고기)과 샷 3종(bullet_*)·와이어 3종(*wire)은 common/e002_hunt_<이름> 전체.
- 'hit'은 공용 사냥 효과 시트 common/e002_hunt의 시퀀스 16·17(샷 명중 큰·작은 파편)만 잘라 둔다
  (overlay9_0 0x21259F4·0x2125A3C: 맞은 디지몬 그림 넓이(+0x508 = 높이×너비)가 0x240보다 크면 16, 아니면 17).
"""
from pathlib import Path
import json,struct,hashlib,sys
import extract_sprites as sprites
from extract_animations import decode
repo=Path(__file__).resolve().parents[1];out=repo/'web/assets/hunt';out.mkdir(exist_ok=True)
if len(sys.argv)>1:sprites.ROOT=Path(sys.argv[1]).resolve()
names=['bom_nomal','bom_sleep','bom_stun','bom_flash','smallmine','hugemine','digicach','digiprison','decoy','decoy2','digilight','digilight2','niku_nomal','niku_big','niku_poison','niku_stun','niku_sleep',
 'bullet_nomal','bullet_sleep','bullet_stun','guidewire','magnetwire','sparkwire']
# 공용 시트에서 잘라 쓰는 것: 웹판 이름 → (원본 이름, 시퀀스 번호들)
SUBSETS={'hit':('e002_hunt',[16,17])}
data={};audit={}

def sheet(stem):
 cap=[];write=sprites.png;sprites.png=lambda p,w,h,b:cap.append((w,h,b))
 try:meta=sprites.extract(stem,'common','')
 finally:sprites.png=write
 return meta,cap[0]

def origin(base):
 raw=base.with_suffix('.ncer').read_bytes();count,kind,offset=struct.unpack_from('<HHI',raw,24);bank=24+offset;stride=16 if kind else 8;oams=bank+count*stride
 xy=[]
 for i in range(count):
  n,_,off=struct.unpack_from('<HHI',raw,bank+i*stride)
  for j in range(n):
   a,b,_=struct.unpack_from('<HHH',raw,oams+off+j*6)
   if a>>14==3:continue
   x=b&511;y=a&255;xy.append((x-512 if x>=256 else x,y-256 if y>=128 else y))
 return min(x for x,y in xy),min(y for x,y in xy)

def hashes(base):
 return {ext:hashlib.sha256(base.with_suffix(ext).read_bytes()).hexdigest() for ext in ['.ncer','.ncbr','.nclr','.nanr']}

for name in names:
 stem='e002_hunt_'+name;base=sprites.ROOT/'common'/stem
 meta,(w,h,rgba)=sheet(stem)
 sprites.png(out/(name+'.png'),w,h,rgba)
 left,top=origin(base)
 data[name]={'width':meta['width'],'height':meta['height'],'left':left,'top':top,'sequences':decode(base.with_suffix('.nanr'),meta['frames'])}
 audit[name]=hashes(base)

for name,(stem,keep) in SUBSETS.items():
 base=sprites.ROOT/'common'/stem
 meta,(w,h,rgba)=sheet(stem)
 seqs=decode(base.with_suffix('.nanr'),meta['frames'])
 cells=sorted({f for i in keep for f,_ in seqs[i]['frames']});cw=meta['width']
 # 고른 칸만 이어 붙인 새 시트(칸 크기·원점은 원본 시트 그대로)
 rows=[b''.join(rgba[(y*w+c*cw)*4:(y*w+(c+1)*cw)*4] for c in cells) for y in range(h)]
 sprites.png(out/(name+'.png'),cw*len(cells),h,b''.join(rows))
 left,top=origin(base)
 data[name]={'width':cw,'height':meta['height'],'left':left,'top':top,'source':f'{stem} seq {keep}',
  'sequences':[{**seqs[i],'frames':[[cells.index(f),hold] for f,hold in seqs[i]['frames']]} for i in keep]}
 audit[name]=hashes(base)

(out/'equipment.js').write_text('window.HUNT_EQUIPMENT_ART='+json.dumps(data,separators=(',',':'))+';\n',encoding='utf-8')
(repo/'docs/hunt-equipment-art-audit.json').write_text(json.dumps({'source':'common/e002_hunt_* + common/e002_hunt (hit: seq 16·17)','sha256':audit,'policy':'Floor display uses sequence0. Source pixel/sequence extraction only. Explosion dispatch/pools and decoy removal are checked separately by check_hunt_explosion_sources.py and check_hunt_decoy_sources.py. Trap layer/held dispatch is checked by check_hunt_trap_sources.py. Shots: bullet seq0 at each fired point (overlay9_0 0x212593C·0x2125AD4), hit seq 16/17 by sprite area > 0x240. Wires: post seq0 at both ends, segment seq1 stretched from each post to the middle (0x2126120~0x2126158, 0x2127258~0x2127304). Spark wire shock: seq2 at the digimon 10px up (0x2115A90).'},indent=2)+'\n',encoding='utf-8')
print(len(data),'resources')
