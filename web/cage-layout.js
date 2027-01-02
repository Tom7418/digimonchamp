'use strict';
// 육각 격자는 축 좌표(q, r)를 사용한다. 이미지 픽셀 좌표와 배치 규칙을 분리한다.
// 원본 시설 배경의 외곽과 점유 모양을 맞춘다. 정원은 원본 실행 코드 기준(동물원/양호실4), 기본케이지 제외.
window.CageLayout = {
  types: {
    // 원작 케이지 (이름·수용 수는 원작 글, 모양·그림은 root/training/field_cmNN_01에서 tools/extract_cage_fields.py로 얻은 값).
    // core: 규칙 엔진(web/core.js)의 케이지 이름. img: assets/facilities의 그림. fit: 점유 칸 상자에 꽉 맞춰 그린다.
    // polished: 원본 바닥+OPM 구조물 참고, 승인한 미니 양호실 스타일로 다듬은 그림.
    // 그림은 육각 점유 모양에 맞춘 전용 그림(<이름>-hex.png, tools/make_hex_facilities.py. clinic·field는 Codex가 만든 것).
    // 시설 크기는 개별 확인한다. 기본 케이지 4칸, 운동장 3칸 (사용자 확인).
    // free·clinic·gym은 예전 저장과 맞추려고 남긴 이름이다 (gym=미니 체육관). field=미니 운동장은 0.78.1에 뺐다(아래 retireField).
    free: {name:'기본 케이지',core:'기본 케이지',img:'polished/C00-scene5',fit:true,polished:true,webp:true,cells:[[0,0],[1,0],[0,1],[1,1]],capacity:30},
    cm01: {name:'공터',core:'공터',img:'polished/C01-fence3',fit:true,polished:true,webp:true,cells:[[0,0]],capacity:2},
    cm02: {name:'운동장',core:'운동장',img:'polished/C02-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[1,0],[0,1]],capacity:6},
    cm03: {name:'경기장',core:'경기장',img:'polished/C03-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[1,0],[2,0],[0,1],[1,1]],capacity:10},
    cm04: {name:'도장',core:'도장',img:'polished/C04-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[1,0],[2,0]],capacity:6},
    cm05: {name:'체육관',core:'체육관',img:'polished/C05-scene4',fit:true,polished:true,webp:true,cells:[[0,0],[1,0],[-1,1],[0,1]],capacity:8},
    cm06: {name:'연구소',core:'연구소',img:'polished/C06-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[1,0],[-2,1],[-1,1]],capacity:8},
    cm07: {name:'화산',core:'화산',img:'polished/C07-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[1,0],[0,1],[1,1]],capacity:8},
    cm08: {name:'초원',core:'초원',img:'polished/C08-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[0,1],[1,1]],capacity:6},
    cm09: {name:'해변',core:'해변',img:'polished/C09-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[2,0],[0,1],[1,1]],capacity:8},
    cm10: {name:'고산',core:'고산',img:'polished/C10-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[2,0],[0,1],[1,1]],capacity:8},
    cm11: {name:'숲',core:'숲',img:'polished/C11-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[-2,1],[-1,1]],capacity:6},
    cm12: {name:'정글',core:'정글',img:'polished/C12-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[1,0],[1,1]],capacity:6},
    // 내성 시설(2026-11-29 판매 시작). 그림은 tools/make_hex_facilities.py의 원본 맞춤 그림(-hex). 다듬은 그림(polished)은 GPT 작업 목록
    cm13: {name:'신전',core:'신전',img:'cm13-hex',fit:true,cells:[[0,0],[1,0],[0,1]],capacity:6},
    cm20: {name:'사막',core:'사막',img:'cm20-hex',fit:true,cells:[[0,0],[1,0],[1,1]],capacity:6},
    cm21: {name:'얼음',core:'얼음',img:'cm21-hex',fit:true,cells:[[0,0],[1,0],[-1,1],[0,1]],capacity:8},
    cm22: {name:'발전소',core:'발전소',img:'cm22-hex',fit:true,cells:[[0,0],[1,0],[0,1]],capacity:6},
    cm40: {name:'동굴',core:'동굴',img:'cm40-hex',fit:true,cells:[[0,0]],capacity:2},
    cm14: {name:'묘지',core:'묘지',img:'polished/C14-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[1,0],[1,1]],capacity:6},
    cm15: {name:'공장',core:'공장',img:'polished/C15-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[0,1],[1,1]],capacity:6},
    clinic: {name:'미니 양호실',core:'미니 양호실',img:'polished/C16-scene5',fit:true,polished:true,webp:true,cells:[[0,0]],capacity:2},
    cm17: {name:'병원',core:'병원',img:'polished/C17-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[-1,1],[0,1]],capacity:6},
    cm18: {name:'화원',core:'화원',img:'polished/C18-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[-1,1]],capacity:4},
    cm19: {name:'온천',core:'온천',img:'polished/C19-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[1,0],[2,0],[3,0]],capacity:8},
    cm23: {name:'가스실',core:'가스실',img:'polished/C23-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[0,1]],capacity:4},
    cm24: {name:'절',core:'절',img:'polished/C24-fence3',fit:true,polished:true,webp:true,cells:[[0,0]],capacity:2},
    cm25: {name:'동물원',core:'동물원',img:'polished/C25-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[1,0]],capacity:4},
    cm26: {name:'목장',core:'목장',img:'polished/C26-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[1,0],[-1,1],[0,1]],capacity:8},
    cm27: {name:'링',core:'링',img:'polished/C27-fence3',fit:true,polished:true,webp:true,cells:[[0,0],[-1,1],[0,1]],capacity:6},
    cm31: {name:'양호실',core:'양호실',img:'polished/C31-scene4',fit:true,polished:true,webp:true,cells:[[0,0],[1,0]],capacity:4},
    cm32: {name:'미니 화원',core:'미니 화원',img:'polished/C32-fence3',fit:true,polished:true,webp:true,cells:[[0,0]],capacity:2},
    gym: {name:'미니 체육관',core:'미니 체육관',img:'polished/C34-fence3',fit:true,polished:true,webp:true,cells:[[0,0]],capacity:2},
    cm35: {name:'미니 화산',core:'미니 화산',img:'polished/C35-hex2',fit:true,polished:true,webp:true,cells:[[0,0]],capacity:2},
    cm37: {name:'미니 고산',core:'미니 고산',img:'polished/C37-hex2',fit:true,polished:true,webp:true,cells:[[0,0]],capacity:2},
    cm39: {name:'미니 해변',core:'미니 해변',img:'polished/C39-hex2',fit:true,polished:true,webp:true,cells:[[0,0]],capacity:2},
    // 웹판 조그레스 케이지. 두 발판을 잇는 연구소식 바닥 위에 공통 난간을 그린다.
    jogress: {name:'조그레스 케이지',core:'조그레스 케이지',img:'polished/jogress',fit:true,polished:true,webp:true,cells:[[0,0],[1,0]],capacity:2},
  },
  // 예전 임시 시설 이름 → 원작 시설 (저장된 배치 이전용)
  aliases: {vacant:'cm01',volcano:'cm35',flower:'cm32',pool:'cm39',aviary:'cm37',grave:'cm14',labV:'cm17',labD:'cm06',labX:'cm23',stadium:'cm02'},
  rename(kind){return this.aliases[kind]||kind;},
  // 게임 화면이 채워 넣는 선택 규칙. 비워 두면 제한 없음 (테스트 기본값).
  // space: 랭크별 케이지 공간(칸), canPlace(item, items): 새 시설 설치 허용 여부(보유 확인)
  space: null,
  canPlace: null,
  // 랭크 한도는 설치 합계뿐 아니라 보이는 격자 해금에도 적용한다.
  boardCells(){const out=[];for(let r=0;r<5;r++)for(let q=-Math.floor(r/2);q<5+(r%2===0?1:0)-Math.floor(r/2);q++)out.push([q,r]);return out;},
  isBoardCell(q,r){return Number.isInteger(q)&&Number.isInteger(r)&&r>=0&&r<5&&q>=-Math.floor(r/2)&&q<5+(r%2===0?1:0)-Math.floor(r/2);},
  // 해금한 칸(형규 지정 2026-12-05): 테이머 랭크가 오를 때 늘어나는 칸 수만큼, 잠긴 칸 중에서 유저가 고른 칸을 연다.
  // open: 게임이 채워 넣는 함수 → 해금한 칸 목록 ["q,r", ...]. 비워 두면 예전처럼 왼쪽 위부터 차례로 연다(테스트 기본값)
  open: null,
  firstCells(n){return this.boardCells().slice(0,Math.max(0,n)).map(([q,r])=>`${q},${r}`);},
  spaceNow(){return this.space==null?Infinity:typeof this.space==='function'?this.space():this.space;},
  // 아직 고르지 않은 해금 칸 수 = 랭크 칸 수 − 해금한 칸 수
  unlockCredits(){if(this.space==null||!this.open)return 0;return Math.max(0,this.spaceNow()-this.open().length);},
  available(q,r){if(this.space==null)return true;if(this.open)return this.open().includes(`${q},${r}`);const n=this.spaceNow();return this.boardCells().slice(0,n).some(p=>p[0]===q&&p[1]===r);},
  // 60도 회전: 축 좌표의 세 번째 축은 -q-r이다.
  cells(item){return this.types[item.kind].cells.map(([q,r])=>{for(let n=0;n<(item.rotation||0);n++)[q,r]=[-r,q+r];return [q+item.q,r+item.r];});},
  valid(items,item){
    if(!this.types[item.kind]||!Number.isInteger(item.q)||!Number.isInteger(item.r)||!Number.isInteger(item.rotation)||item.rotation<0||item.rotation>5)return false;
    const cells=this.cells(item);
    if(cells.some(([q,r])=>!this.available(q,r)))return false;
    if(cells.some(([q,r])=>r<0||r>=5||q < -Math.floor(r/2)||q >= 5+(r%2===0?1:0)-Math.floor(r/2)))return false;
    const others=items.filter(c=>c.id!==item.id);
    if(this.space!=null&&others.reduce((n,c)=>n+this.cells(c).length,0)+cells.length>(typeof this.space==='function'?this.space():this.space))return false;
    if(this.canPlace&&!items.some(c=>c.id===item.id)&&!this.canPlace(item,items))return false;
    const used=new Set(items.filter(c=>c.id!==item.id).flatMap(c=>this.cells(c).map(p=>p.join(','))));
    return cells.every(p=>!used.has(p.join(',')));
  },
  at(items,q,r){return items.find(c=>this.cells(c).some(p=>p[0]===q&&p[1]===r));},
  // 잘못되거나 오래된 저장 배치는 안전한 항목만 복원한다.
  restore(raw){const out=[];for(const c of Array.isArray(raw)?raw:[]){if(c&&typeof c.id==='string'&&!out.some(x=>x.id===c.id)&&this.valid(out,c))out.push({...c});}return out;},
  // 구버전의 잘못된 모양을 바꿀 때 충돌한 시설은 빈자리로 이동한다.
  // 자리가 없으면 보관함으로 돌려보내며 원래 배치는 호출자가 백업한다.
  migrate(raw){const placed=[],stored=[];for(const original of Array.isArray(raw)?raw:[]){if(!original||!this.types[original.kind])continue;let c={...original};if(!this.valid(placed,c)){let found=false;for(let r=0;r<5&&!found;r++)for(let q=-Math.floor(r/2);q<5+(r%2===0?1:0)-Math.floor(r/2)&&!found;q++)for(let rotation=0;rotation<6;rotation++){const next={...c,q,r,rotation};if(this.valid(placed,next)){c=next;found=true;break;}}if(!found){stored.push(c);continue;}}placed.push(c);}return {placed,stored};},
  // 미니 운동장을 뺀 옛 저장 정리 (형규 지정 2027-01-02): 운동장을 아직 놓지 않았으면 같은 3칸 자리를 운동장으로 바꾸고, 이미 있으면 뺀다.
  // 안에 있던 디지몬은 기본 케이지로 보낸다. 기본 케이지 자리는 사육장이 만들어진 뒤 정하므로 옮긴 디지몬 번호를 돌려준다
  retireField(state){
    const kind=c=>this.rename(c?.kind),layout=Array.isArray(state.layout)?state.layout:[],stored=Array.isArray(state.storedCages)?state.storedCages:[];
    const old=layout.filter(c=>kind(c)==='field');
    if(!old.length&&!stored.some(c=>kind(c)==='field'))return null;
    let track=layout.some(c=>kind(c)==='cm02'),swapped=false;
    const gone=new Set(),from=new Set(old.map(c=>c.id));
    state.layout=layout.flatMap(c=>{
      if(kind(c)!=='field')return [c];
      if(track){gone.add(c.id);return [];}
      track=swapped=true;return [{...c,kind:'cm02'}];
    });
    state.storedCages=stored.filter(c=>kind(c)!=='field'&&!(swapped&&kind(c)==='cm02'));
    const basic=state.layout.find(c=>kind(c)==='free')??null,moved=[];
    for(const p of state.team||[])if(from.has(p.cageId)){
      moved.push(p.uid);p.cageId=basic?.id??null;p.cage='free';p.cageSeconds=0;p.cagePosition=null;delete p.training;
    }
    // 뺀 자리에 남은 똥·먹이는 바닥이 없어지므로 기본 케이지로 옮긴다(자리는 호출한 쪽에서)
    const items=[...(state.foods||[]),...(state.poops||[]),...(state.floorItems||[])].filter(o=>gone.has(o.cageId||o.cagePosition?.id));
    return {swapped,removed:gone.size>0,moved,items};
  },
  // 케이지에 정원보다 많이 들어가 있는가
  over(state,id){const cage=state.layout.find(c=>c.id===id);return !!cage&&state.team.filter(p=>p.cageId===id).length>this.types[cage.kind].capacity;},
  // 정원을 넘긴 케이지에 있는 디지몬 uid 목록
  crowded(state){return state.team.filter(p=>p.cageId&&this.over(state,p.cageId)).map(p=>p.uid);},
  assign(state,pet,id){
    const cage=state.layout.find(c=>c.id===id);
    if(!cage)return false;
    // 원작처럼 정원을 넘겨도 넣을 수 있다. 넘긴 동안 1시간마다 스트레스를 받는다 (엔진 tickFarm)
    pet.cageId=id;pet.cage=cage.kind;pet.cageSeconds=0;return true;
  }
};
