// 튜토리얼과 가이드북 (형규 지정 2026-12-24, 플레이어 피드백 '처음 하는 사람에게 불친절하다')
// - 가이드북: '플레이 가이드' 단추로 언제든 장별로 읽는다. 글은 웹판 규칙을 새로 쓴 것(원작 안내 글을 옮기지 않음).
// - 단계별 안내: 화면 요소를 강조하고 말풍선으로 설명한다. 원작 튜토리얼 흐름(부화 → 먹이 → 훈련 → 회복 → 배틀)에
//   웹판에서 따로 알아야 할 것(케이지 편집에서 훈련 수치 보기, 타이틀 칸의 참가 체크·별, 도전 메일)을 더했다.
// - 진행 기록은 저장 데이터와 따로 localStorage 'champion-tutorial-v1'에 둔다(저장 형식은 바꾸지 않음).
(function (root) {
  'use strict';
  const STORE = 'champion-tutorial-v1';
  const read = () => { try { return JSON.parse(root.localStorage?.getItem(STORE) || '{}') || {}; } catch { return {}; } };
  let touring = false; // 화면 안내가 떠 있는 동안 (game.js가 시간을 멈춘다)
  let placed = 0; // 바닥에 놓은 먹이 수 (game.js가 notePlaced로 알린다 — '고기 주기' 단계 확인용)
  const write = (patch) => { try { root.localStorage?.setItem(STORE, JSON.stringify({ ...read(), ...patch })); } catch { /* 이번 접속만 */ } };

  // ---------- 가이드북 ----------
  const CHAPTERS = [
    { id: 'start', title: '시작하기', html: `
<p>디지몬을 알에서부터 키워 타이틀 매치에서 이기고, 테이머 랭크를 올려 챔피언십 우승을 노리는 게임입니다.</p>
<ul>
<li><b>시간</b> — 현실 4초가 게임 10분입니다. 하루는 아침 7시에 시작해 밤 22시에 끝나고, 끝나면 달력을 보여 준 뒤 다음 날로 넘어갑니다. 계절은 봄·여름·가을·겨울이 8일씩입니다.</li>
<li><b>다음 날</b> — 위쪽의 '⏭ 다음 날' 단추를 누르면 남은 시간을 한꺼번에 넘깁니다. 넘기는 동안에도 배고픔·훈련·진화는 그대로 진행됩니다.</li>
<li><b>창을 닫으면</b> 게임 시간도 멈춥니다. '일시 정지'로 멈출 수도 있습니다.</li>
<li><b>밤</b> — 하루가 끝나 다음 아침이 될 때까지는 원작처럼 시계가 멈춰 있어, 디지몬은 나이를 먹지 않고 배도 고파지지 않습니다. (아래 시간은 모두 낮 동안의 게임 시간입니다)</li>
<li><b>디지에그</b> — 처음에는 알 하나로 시작합니다. 게임 시간 2시간이 지나거나, '선택'(손) 도구로 알을 세 번 두드리면 태어납니다.</li>
<li><b>비트(฿)</b> — 돈입니다. 프리 배틀·타이틀 매치 상금, 아침 메일의 선물로 모아 상점에서 씁니다.</li>
</ul>
<p class="hint"><b>휴대폰</b> — 가로로 들면 사육장·행동 단추·정보 칸이 한 화면에 들어오고, 정보 칸은 ▶ 단추로 접어 사육장을 넓힐 수 있습니다. 세로로 들면 도구 줄이 화면 맨 아래에 붙고, 정보 칸은 사육장 아래로 내려갑니다. 도감·테이머 정보·케이지 편집·메일함·플레이 가이드는 행동 단추의 '메뉴' 안에 있습니다.</p>
<p class="hint">화면 오른쪽 패널의 탭: <b>디지몬</b>(상태·능력치) · <b>진화</b>(진화 조건표) · <b>타이틀</b>(다가오는 타이틀 매치) · <b>일지</b>(지금까지 있었던 일). 무슨 일이 있었는지 모르겠으면 일지를 먼저 보세요.</p>` },
    { id: 'care', title: '사육 기본', html: `
<p>아래 도구 줄에서 도구를 고른 뒤 사육장을 누릅니다. 숫자 키 1~7로도 고를 수 있고, Esc로 도구를 내려놓습니다. <b>[</b> · <b>]</b> 키로 오른쪽 디지몬 정보의 디지몬을 왼쪽·오른쪽으로 한 칸씩 바꿉니다.</p>
<p><b>화면 둘러보기</b> — '선택' 도구일 때 빈 바닥을 끌거나, <b>WASD·방향키</b>로 사육장을 옮겨 볼 수 있습니다. 마우스 휠로 확대·축소합니다.</p>
<p><b>휴대폰</b> — 빈 바닥을 끌어 둘러보고, 두 손가락으로 벌리거나 오므려 확대·축소합니다(도구를 든 동안은 확대되지 않으니 '선택'으로 바꾸세요). 도구는 아래 도구 줄을 눌러 고릅니다.</p>
<ul>
<li><b>고기</b> — 케이지 바닥을 누르면 놓입니다. 배가 고픈 디지몬이 걸어와 먹고, 배가 차면 남은 고기는 바닥에 둡니다. 울타리 너머 다른 케이지의 고기는 먹으러 가지 않습니다.</li>
<li><b>알약(프로틴)</b> — 바닥에 놓으면 배가 불러도 먹습니다. 먹고 배틀에 나가면 처음 10~30초 동안 분노 상태로 싸웁니다(1개 10초, 2개 20초, 3개 이상 30초). 먹을 때마다 부상 위험이 조금 오릅니다. 효과는 날이 바뀌어도 남지만, 배틀에 나가지 않고 사육장을 다녀오면(사냥·상점·도감 등) 2개(20초)까지만 남습니다. 3개 이상의 30초는 먹이고 바로 배틀에 나가야 씁니다.</li>
<li><b>빗자루</b> — 똥과 남은 먹이를 누르거나 끌어서 치웁니다. 똥이나 상한 고기를 오래 두면 <b>병</b>에 걸립니다.</li>
<li><b>약</b>은 병에 걸린 디지몬, <b>상처약</b>은 다친 디지몬을 눌러 씁니다.</li>
<li><b>쓰다듬기</b> — '선택' 도구로 디지몬을 누르고 있으면 스트레스가 줄고 유대가 오릅니다. 디지몬을 끌어 다른 케이지로 옮길 수도 있습니다.</li>
</ul>
<h4>HP 회복</h4>
<ul>
<li>훈련과 배틀로 HP가 줄어듭니다. 그냥 두면 게임 22분마다 최대 HP의 1%씩 찹니다. 먹이를 먹어도 조금 찹니다.</li>
<li>미니 양호실·양호실·온천 같은 <b>쉬는 시설</b>에 넣으면 훨씬 빨리 찹니다. 부상도 쉬는 시설에서 4시간 지내면 낫습니다.</li>
<li>하루가 끝나고 다음 날 아침이 되면 HP가 가득 찹니다.</li>
</ul>` },
    { id: 'mood', title: '스트레스·유대·계절', html: `
<ul>
<li><b>스트레스</b> — 훈련, 좁은 케이지, 병 등으로 쌓입니다. <b>100이 되면 병</b>에 걸립니다. 쉬는 시설(동물원·목장은 조금 약하게)에서 지내거나 쓰다듬으면 풀립니다. 스트레스가 90 이상이면 훈련 중 부상 위험도 오릅니다.</li>
<li><b>유대</b> — 디지몬과 얼마나 가까운지를 나타내는 값입니다(0~100). 디지몬 정보에서 이름 옆의 <b>하트</b>를 누르면 지금 유대와 50 기준선을 볼 수 있습니다. 진화해도 그대로 이어집니다.
<ul>
<li>오르는 때: 훈련을 마칠 때 +1, 약으로 병·상처를 고칠 때 +2, 시간 진화가 아닌 조건으로 진화할 때 +10, 쓰다듬는 동안 게임 6분마다 +1, 배틀에서 이길 때(타이틀 매치·예선 +3, 본선 +10, 도전장 +1, 프리 배틀은 없음), 유대를 올려 주는 시설에서 지낼 때</li>
<li>내리는 때: 훈련 중 다칠 때 -5, 스트레스가 100이 되어 병에 걸릴 때 -5, 빈사가 될 때 -1</li>
<li><b>수명 연장</b> — 수명이 다했는데 진화하지 못할 때 유대가 70 이상이고 배틀도 충분하면(성장기 11회·성숙기 20회·완전체 36회, 유년기는 유대만) 수명이 <b>한 번</b> 늘어납니다. 궁극체는 늘어나지 않습니다. 늘어난 시간 동안 조건을 채우면 진화할 수 있고, 다시 수명이 다하면 디지에그로 돌아갑니다.</li>
</ul></li>
<li><b>함께 지내기</b> — 같은 케이지에 다른 디지몬이 있으면 게임 12시간마다 유대가 오릅니다. 같은 종이나 같은 종족끼리는 잘 지내고, 성격이 안 맞거나 사이가 나쁜 종족(용↔짐승, 물↔새, 벌레풀↔기계, 성↔암흑)끼리는 덜 오릅니다.</li>
<li><b>성격</b> — 디지몬마다 성격이 있어 훈련 결과, 잠, 배틀 행동에 조금씩 차이가 납니다.</li>
<li><b>계절</b> — 여름에는 훈련 효과가 커지고, 겨울에는 훈련 중 부상 위험이 커집니다.</li>
<li><b>밤</b> — 디지몬은 밤에 잠듭니다. 잠든 동안은 배고픔이 늘지 않습니다.</li>
<li><b>낮잠 깨우기</b> — 낮잠 자는 디지몬을 누르면 성격에 따라 깨어납니다(성급한·대담·겁쟁이는 잘 깨고, 솔직·열혈·쿨은 반쯤, 게으름·제멋대로는 거의 안 깹니다). 너무 일찍 깨우면 스트레스와 부상 위험이 조금 오릅니다.</li>
<li><b>자동 돌봄</b> — 동물원·목장 시설에 넣은 디지몬은 배가 고프면 재고에서 고기를 꺼내 놓아 주고, 똥과 오래된 먹이도 치워 줍니다. 고기 재고는 그만큼 줄어듭니다.</li>
</ul>` },
    { id: 'train', title: '훈련과 케이지 편집', html: `
<p>능력치는 <b>시설(케이지)에서 훈련</b>해서 올립니다.</p>
<ul>
<li><b>케이지 편집</b> — 행동 단추의 '메뉴'에서 '케이지 편집'을 누르면 사육장 칸에 시설을 놓고 옮길 수 있습니다. 편집하는 동안에는 시간이 멈추고, 마칠 때는 사육장 아래 '✓ 편집 완료'를 누릅니다. 해금할 칸이 생기면 '메뉴' 단추에 빨간 점이 붙습니다.</li>
<li><b>훈련</b> — 디지몬을 끌어 시설 안에 넣으면 시설 동작을 세 번(운동장·경기장·초원·해변의 달리기와 연구소는 한 번) 한 뒤 결과가 한 번 나옵니다. 다시 훈련하려면 다른 시설로 옮겨야 합니다.</li>
<li><b>오르는 수치 보기</b> — 케이지 편집 화면에서 놓인 시설이나 아래 시설 목록에 포인터를 올리면, 한 번 훈련할 때 오르고 내리는 능력치의 범위가 나옵니다. 디지몬을 시설에 넣은 뒤에는 '디지몬' 탭의 <b>케이지 효과</b> 단추로 결과가 나올 확률까지 볼 수 있습니다. 휴대폰은 포인터를 올릴 수 없으니 디지몬을 시설에 넣은 뒤 케이지 효과 단추로 확인하세요.</li>
<li>훈련 결과는 확률로 갈립니다. 같은 시설이라도 능력치가 오르는 대신 다른 수치가 내려갈 때가 있습니다.</li>
<li><b>훈련 도중 화면을 옮기면 취소</b> — 훈련 동작이 끝나기 전에 배틀·사냥·상점·도감·테이머 정보·놓아주기로 가거나, 다음 날로 넘기거나, 게임을 껐다 켜면 그 훈련은 결과 없이 취소됩니다(원작과 같음). 다시 훈련하려면 디지몬을 시설에 옮겨 놓으세요.</li>
<li>훈련하면 HP·포만감이 줄고 스트레스가 쌓입니다. 쉬는 시설과 번갈아 쓰세요. 배가 비었거나 스트레스가 높을 때 훈련하면 다치기 쉽습니다.</li>
<li>시설에 따라 능력치와 함께 <b>종족·속성 수치</b>(짐승·데이터 등)가 오릅니다. 이 수치가 진화 조건이 됩니다.</li>
<li><b>케이지 레벨</b> — 랭크가 오르면 상점에서 시설 레벨을 올릴 수 있고, 훈련 효과가 2배·3배가 됩니다. 랭크가 오르면 잠긴 칸도 케이지 편집에서 골라 열 수 있습니다.</li>
<li>한 시설에 너무 많이 넣으면 좁아서 스트레스가 쌓입니다. 시설마다 정원이 있습니다(기본 케이지는 30마리).</li>
<li>배틀에 나갔던 디지몬은 끝나면 <b>기본 케이지</b>로 돌아옵니다. 훈련을 이어 하려면 시설에 다시 넣어 주세요.</li>
</ul>` },
    { id: 'potential', title: '개체값(잠재력)', html: `
<ul>
<li>같은 종이라도 디지몬마다 <b>개체값(잠재력)</b>이 다릅니다. 오른쪽 디지몬 정보에서 능력치(HP·TP·공격·방어·지능·민첩) 이름 옆의 <b>S·A·B·C·D</b> 글자가 개체값입니다.</li>
<li>개체값은 디지몬이 처음 생길 때(알에서 부화하거나 사냥으로 잡을 때) 처음 능력치가 같은 종의 범위 안에서 높게 나왔을수록 높습니다. 능력치마다 따로 정해집니다.</li>
<li>효과: 그 능력치를 훈련으로 올릴 수 있는 <b>최대치</b>가 달라집니다. 중간 개체가 종 최대치(원작 최대치)이고, 가장 높으면 +10%, 가장 낮으면 −10%입니다.</li>
</ul>
<table class="guide-table"><tr><th>S</th><td>최대치 +8~10%</td></tr><tr><th>A</th><td>+4~8%</td></tr><tr><th>B</th><td>−2~+4% (원작 최대치 근처)</td></tr><tr><th>C</th><td>−8~−2%</td></tr><tr><th>D</th><td>−10~−8%</td></tr></table>
<ul>
<li>글자를 누르면(PC는 마우스를 올려도) 그 디지몬의 실제 최대치가 나옵니다.</li>
<li>개체값은 그 디지몬에게 계속 남습니다. <b>진화해도, 디지에그화해서 다시 태어나도</b> 그대로입니다. 그래서 개체값이 좋은 디지몬은 오래 키울수록 이득입니다.</li>
<li>디지에그화 보너스(횟수마다 훈련한 능력치의 0.25%)와는 따로 더해집니다.</li>
<li>예전에 키운 능력치가 새 최대치보다 높아도 깎이지 않습니다. 그 위로 더 오르지 않을 뿐입니다.</li>
<li><b>챔피언십 본선 우승 보상</b> — 우승할 때마다 디지몬 한 마리의 개체값 하나를 한 단계 올릴 수 있습니다. 디지몬 정보의 능력치 아래 단추에서 고릅니다. 안 쓰면 쌓이고, S는 더 올릴 수 없습니다.</li>
<li><b>궁극체 이력 보상</b> — 한 디지몬이 서로 다른 궁극체를 5종, 10종 거치면 그 디지몬의 개체값 하나를 한 단계씩 올릴 수 있습니다.</li>
<li>개체값은 원작에 없는 웹판 규칙입니다.</li>
</ul>` },
    { id: 'medals', title: '타이틀 메달', html: `
<ul>
<li>타이틀 매치에서 처음 이기면 메달을 받습니다. 메뉴의 <b>타이틀 메달</b>에서 61개를 한자리에 모아 봅니다.</li>
<li>메달을 누르면 타이틀 이름과 설명이 나옵니다. 못 딴 메달은 어두운 그림자로 보이고, 누르면 열리는 날과 난이도·상금을 볼 수 있습니다.</li>
<li>랭크가 모자라 열리지 않은 타이틀은 이름이 ???로 나옵니다.</li>
</ul>` },
    { id: 'registry', title: '디지몬 등록', html: `
<ul>
<li><b>챔피언십 본선에서 우승하면</b> 아래 메뉴에 <b>디지몬 등록</b>이 생깁니다.</li>
<li>키운 디지몬을 등록하면 점수를 받습니다. 등록한 디지몬은 <b>사육장을 떠나고 되돌릴 수 없습니다.</b> 조그레스한 디지몬은 짝도 함께 떠납니다.</li>
<li><b>디지에그화를 한 번 이상 거친 디지몬만</b> 등록할 수 있습니다. 사냥으로 막 잡은 디지몬은 디지에그로 한 번 돌아간 뒤에 등록할 수 있습니다.</li>
<li>점수는 종마다 한 번만 받습니다. 유년기Ⅰ부터 등록할 수 있습니다.</li>
</ul>
<table class="guide-table"><tr><th>유년기Ⅰ·Ⅱ</th><td>1점</td></tr><tr><th>성장기</th><td>2점</td></tr><tr><th>성숙기</th><td>3점</td></tr><tr><th>완전체</th><td>4점 (조그레스 5점)</td></tr><tr><th>궁극체</th><td>5점 (조그레스 6점)</td></tr></table>
<ul>
<li><b>50점마다</b> 모든 디지몬 능력치, 사육 용량, 배틀 상금 가운데 하나가 늘어납니다.</li>
<li>디지몬 등록은 원작에 없는 웹판 규칙입니다.</li>
</ul>` },
    { id: 'evo', title: '진화', html: `
<ul>
<li>진화는 저절로 일어납니다. 오른쪽 <b>진화</b> 탭의 조건표에서 <b>위에서부터</b> 먼저 채운 조건으로 진화합니다.</li>
<li>조건에는 배틀 횟수, 종족·속성 수치(훈련으로 오름), 페널티(병·굶김 등을 겪은 횟수) 같은 것이 있습니다.</li>
<li>아무 조건도 채우지 못하면 수명이 다할 때 '시간 경과' 진화를 합니다. 수명은 '디지몬' 탭의 '이 세대에서 지난 시간' 막대로 봅니다.</li>
<li><b>랭크에 따라 진화할 수 있는 세대가 정해져 있습니다.</b> 그린·블루는 성장기까지, 레드·화이트는 성숙기, 브론즈·실버는 완전체, 골드부터 궁극체까지 진화합니다. 조건을 채워도 랭크가 모자라면 기다립니다.</li>
<li>사육 용량(G)이 모자라도 진화가 막힙니다. 용량은 랭크가 오르면 늘어나고, '놓아주기'로 비울 수 있습니다. 디지몬마다 차지하는 용량이 다르고(도감·디지몬 정보에 표시), 알도 12G를 차지합니다. 조그레스 디지몬은 두 재료 용량을 합친 값이고, 합이 그 세대 원작 최대(32G)를 넘으면 넘는 부분만 절반으로 셉니다(짝수로 맞춤).</li>
<li><b>조그레스</b>(웹판 기능) — 챔피언십 예선에서 처음 우승하면 조그레스 케이지를 50만 비트에 살 수 있습니다. 정해진 짝 두 마리가 <b>둘 다 유대 90 이상</b>일 때 함께 넣으면 한 마리로 합쳐 진화합니다(예: 엑스브이몬 + 스팅몬 → 파일드라몬). 진화 탭에 조합과 조건이 나옵니다.</li>
</ul>` },
    { id: 'egg', title: '디지에그화와 기억', html: `
<ul>
<li>수명이 다하거나 빈사로 오래 두었을 때, <b>완전체 이상</b>이거나 <b>배틀을 10번 이상</b> 한 디지몬은 사라지지 않고 디지에그로 돌아갑니다. 이것이 디지에그화입니다.</li>
<li><b>궁극체</b>는 수명의 80%가 지나면 디지몬 정보의 수명 막대 아래에서 직접 디지에그로 돌아갈 수 있습니다. 계속 키워도 되며, 조그레스 상태라면 두 마리가 각각 알로 돌아갑니다.</li>
<li>디지에그화한 알에서 다시 태어나면 능력치 일부를 이어받습니다. 디지에그화를 거듭할수록 알 색이 바뀝니다.</li>
<li><b>디지에그화 보너스</b>(웹판 기능) — 디지에그화 1번마다 능력치가 0.25%씩 늘어납니다(100번이면 25%). 배틀과 상태 화면에 늘 더해집니다.</li>
<li><b>궁극체 이력</b>(웹판 기능) — 한 디지몬을 디지에그로 되돌려 <b>다른 궁극체</b>로 키울 때마다 이력이 쌓입니다. 2종마다 그 디지몬의 능력치가 1%씩 늘고(10종에 5%), 5종과 10종에는 개체값 올리기를 한 번씩 받습니다. 능력치 아래의 '궁극체 이력'을 누르면 거친 궁극체를 볼 수 있습니다. 디지몬 모습의 테두리 색도 이력에 따라 회색 → 브론즈(2종) → 실버(4종) → 골드(6종) → 플래티넘(8종) → 다이아(10종)로 바뀝니다.</li>
<li><b>기억</b> — 디지몬은 세대마다 거쳐 간 모습을 기억합니다. 다시 태어나 그 세대의 수명이 다하면, 기억한 모습으로 진화할 때가 있습니다. 진화 조건을 하나도 못 채웠어도 기억한 모습이 있으면 그 모습으로 진화합니다.</li>
<li>디지에그화 횟수가 조건인 타이틀 매치도 있습니다.</li>
</ul>` },
    { id: 'title', title: '타이틀 매치와 랭크', html: `
<ul>
<li>타이틀 매치는 <b>매년 같은 계절, 같은 날</b>에 열리고 상대 팀도 정해져 있습니다. 그날 <b>7시~15시</b>에 '배틀 → 타이틀 매치'로 나갑니다.</li>
<li>프리 배틀에 붙은 <b>RANK ★</b>는 <b>그 상대 팀의 강함</b>을 레벨로 나타낸 것입니다. ★ 1개가 Lv1이고, 프리 배틀 이름 앞에 붙은 Lv 숫자와 같습니다. 타이틀의 ★는 원작 타이틀 표에 적힌 별(1~8개)로, 많을수록 어려운 타이틀입니다.</li>
<li>별은 <b>내 팀보다 얼마나 센지</b>를 뜻하지 않습니다. 내 디지몬이 강해지거나 약해져도 같은 상대의 별 수는 그대로이고, 별이 많을수록 그 팀 자체가 셉니다. 같은 별 수의 프리 배틀을 이길 수 있다면 그 타이틀에 도전할 만합니다.</li>
<li>오른쪽 <b>타이틀</b> 탭에 다가오는 타이틀이 날짜 순서로 나옵니다. <b>참가</b>에 체크해 두면 그 경기 날 아침에 엔트리 안내 메일이 오고, 하루 결과 달력에도 체크로 표시됩니다. 타이틀을 따면 체크는 지워집니다.</li>
<li>타이틀마다 <b>참가 조건</b>(성숙기 한정, 종족·속성 한정, 디지에그화 횟수 등)과 <b>참가비</b>가 있을 수 있습니다. 타이틀 탭과 배틀 화면에 조건이 나옵니다.</li>
<li><b>랭크</b>는 딴 타이틀 수로 오릅니다. 랭크가 오르면 나갈 수 있는 타이틀이 늘고, 사육 용량·케이지 칸·진화 세대도 늘어납니다.</li>
<li>타이틀은 <b>등급</b>(목록 칸 색)에 따라 열립니다. 초록은 그린, 파랑은 레드, 보라는 브론즈, 빨강은 골드 테이머부터이고, 금색(가장 높은 등급)은 챔피언십에서 우승해 <b>챔프</b>가 된 뒤부터 나갈 수 있습니다.</li>
<li>놓친 타이틀은 <b>다음 해 같은 날</b>에 다시 열립니다. 초반 봄 타이틀(봄 3·5·7·8일)을 놓치면 랭크가 늦게 오르니 미리 디지몬을 준비해 두세요. 이미 딴 타이틀에 다시 나가 방어할 수도 있습니다.</li>
<li><b>챔피언십</b>은 가을 5일에 열립니다. 브론즈 테이머부터 예선(3대3 세 경기 연속)에 나갈 수 있고, 예선에서 우승하면 4년마다 열리는 본선(다섯 경기 연속)에 나갑니다.</li>
</ul>
<h4>별(난이도)</h4>
<p>프리 배틀 옆의 별은 상대 팀이 얼마나 센지를 보여 줍니다. 같은 별 개수면 비슷한 세기입니다. 대략 다음과 같습니다(1대1 경기는 같은 상대라도 별이 하나 더 붙음). 타이틀의 별은 원작 타이틀 표의 값이라 이 표와 눈금이 조금 다릅니다.</p>
<table class="guide-table"><tr><th>별 1~2</th><td>유년기 상대</td></tr><tr><th>별 3~4</th><td>성장기 상대</td></tr><tr><th>별 5~6</th><td>성숙기 상대</td></tr><tr><th>별 7~8</th><td>완전체 상대</td></tr><tr><th>별 9~10</th><td>궁극체 상대</td></tr></table>` },
    { id: 'battle', title: '배틀', html: `
<ul>
<li><b>프리 배틀</b> — 매일 8시~21시에 할 수 있고 상대는 날마다 바뀝니다. 1대1과 3대3이 있습니다. 배틀 횟수는 진화 조건이 되고, 이기면 상금을 받습니다.</li>
<li><b>배틀은 자동</b>으로 진행됩니다. 출전 전 배틀 로비에서 디지몬마다 <b>작전</b>을 고를 수 있습니다. 배틀 화면 위쪽 남은 시간 밑의 '1.5배속' 단추로 빠르게 볼 수 있습니다(배틀 동안 흐르는 게임 시간도 1.5배라 시간상 이득은 없습니다). 프리 배틀은 배틀 로비에서 경기장을 고를 수 있습니다(무작위도 가능). 시작할 때는 원작처럼 디지몬을 한 마리씩 소환하며 위쪽 글상자에 팀 소개·경기장 중계가 나오고, 중계가 끝나면 READY!·FIGHT!로 시작합니다. 끝나면 FINISH!·WIN! 전광판과 중계가 이어집니다. 화면이나 '건너뛰기' 단추를 누르면 바로 넘어가고, 옵션의 '배틀 시작 연출: 짧게'로 READY!·FIGHT!만 볼 수도 있습니다. 배틀 로비의 '팀 이름' 단추로 중계에 나오는 내 팀 이름을 정할 수 있습니다.</li>
<li><b>타이틀 매치</b>는 그날 몇 번이든 다시 도전할 수 있습니다. 처음 땄을 때 상금을 받고, 딴 뒤에 다시 이기면 반복 상금은 <b>하루 5번까지</b>만 받습니다.</li>
<li>병·부상·빈사이거나 HP가 모자란 디지몬은 나갈 수 없습니다. 배틀 화면에 이유가 나옵니다.</li>
<li>지거나 쓰러지면 <b>부상 위험</b>이 오릅니다. 배틀에서 바로 다치지는 않지만, 위험이 쌓인 채 훈련하면 다치기 쉽습니다.</li>
<li><b>도전 메일</b> — 13시~18시에 라이벌에게서 배틀 신청 메일이 올 때가 있습니다(키우는 디지몬이 랭크의 진화 한도 세대에 이르면). '받는다'를 고르면 바로 그 배틀 준비로 넘어갑니다. 배틀을 시작하지 않고 창을 닫으면 도전은 사라집니다.</li>
<li><b>매입 제안</b> — 프리 배틀에서 활약한 디지몬을 비트로 사겠다는 메일이 올 때가 있습니다. 건네면 돌아오지 않으니 신중하게 고르세요.</li>
<li><b>친구와 배틀</b> — 메뉴의 '친구'에서 <b>테이머 코드</b>를 받고, 친구의 코드를 넣어 신청합니다. 상대가 수락하면 친구가 되고(10명까지), 친구의 대표 팀과 언제든 친선 배틀을 할 수 있습니다. 친구가 접속해 있지 않아도 됩니다. 상대에게는 테이머 이름·코드·대표 팀만 보입니다. 배틀 수·상금은 바뀌지 않고 친구 사이 전적만 남습니다. 로그인해야 쓸 수 있습니다.</li>
<li><b>통신 대전</b> — 친구로 추가하지 않고 팀 코드만 주고받아 친선 경기를 할 수도 있습니다(배틀 수·상금 변화 없음).</li>
<li><b>연습 배틀</b> — 내 디지몬을 블루팀과 레드팀으로 나누어 싸워 봅니다. 한 팀에 3마리까지, 경기장과 작전도 고를 수 있습니다. 배틀 횟수·승률·HP·상금은 바뀌지 않습니다.</li>
</ul>` },
    { id: 'resist', title: '내성', html: `
<ul>
<li>디지몬에게는 <b>열·추위·천둥·빛·어둠</b> 다섯 가지 내성이 있습니다. '디지몬' 탭에서 볼 수 있습니다.</li>
<li>배틀 맵에는 속성이 있습니다. 화산·사막은 열, 설원은 추위, 섬·사이버 공간은 천둥, 묘지는 어둠입니다.</li>
<li>맵 지형이 불리한 디지몬은 받는 피해가 1.2배가 됩니다. 그 맵 속성 내성을 훈련해 두면 이 피해가 최대 1.1배까지 줄어듭니다. 배틀 로비에서 디지몬마다 지형이 유리한지 불리한지 보여 줍니다.</li>
<li>내성은 신전(빛)·사막(열)·얼음(추위)·발전소(천둥)·동굴(어둠) 같은 <b>내성 시설</b>에서 훈련해 올립니다. 이 시설들은 해금 조건을 채우면 상점에 나옵니다. 종마다 올릴 수 있는 범위가 정해져 있습니다.</li>
<li>사냥에서 쓰는 수면·마비 샷 같은 도구가 잘 듣는지는 야생 디지몬 종마다 정해진 '아이템 내성'으로 정해집니다. 키우는 디지몬의 내성과는 다릅니다.</li>
</ul>` },
    { id: 'hunt', title: '사냥', html: `
<ul>
<li>'사냥' 단추로 사냥터를 고르고 입장료를 내면 들어갑니다. 랭크가 오르거나 타이틀을 따면 갈 수 있는 사냥터가 늘어납니다. 사냥터에 따라 시각에 맞춰 밤이 되기도 합니다.</li>
<li><b>로프</b>로 야생 디지몬을 빙 둘러 감으면 체력이 깎이고, 체력을 다 깎으면 잡습니다. 세대가 높은 디지몬은 그에 맞는 로프가 있어야 하고, 궁극체는 잡을 수 없습니다.</li>
<li><b>와이어</b>를 그어 도망가는 길을 막을 수 있습니다. 폭탄·미끼·샷 같은 장비는 상점에서 사서 씁니다(숫자 키 1~5).</li>
<li>잡은 디지몬은 <b>메모리카드</b> 용량(G)만큼 데려올 수 있습니다. 메모리카드는 상점에서 더 큰 것으로 바꿀 수 있습니다. M 키로 카드에 담긴 디지몬을 봅니다.</li>
<li><b>플러그인</b> — 사냥 준비 화면에서 끼웁니다. 야생 디지몬 정보를 보여 주는 애널라이저, 장비 수를 보여 주는 체커, 디지몬 위치를 알려 주는 레이더 등이 있습니다. 끼울 수 있는 칸은 랭크에 따라 2~4칸입니다.</li>
<li>놓아준 디지몬은 가끔 사냥터에서 다시 만날 수 있습니다.</li>
<li>사냥 화면은 끌거나 방향키·WASD로 움직이고, 휠로 확대합니다.</li>
</ul>` },
    { id: 'lost', title: '빈사·로스트', html: `
<ul>
<li><b>빈사</b>가 되는 경우: HP가 최대의 1/10 이하일 때, 병이나 부상을 게임 시간 40시간 동안 그대로 둘 때, 깨어 있는 동안 40시간 넘게 굶을 때입니다. 빈사인 디지몬은 움직이지 못합니다.</li>
<li><b>빈사에서 벗어나기</b> — 원인을 모두 고치면 됩니다. 병은 약, 부상은 상처약, 굶주림은 먹이, HP는 쉬는 시설에서 채우세요. 원인이 다 풀리면 바로 깨어납니다.</li>
<li>빈사를 <b>48시간 넘게</b> 두면 디지몬을 잃습니다(<b>로스트</b>). 24시간이 넘으면 머리 위 빈사 표시가 빨라지니 서두르세요.</li>
<li>다만 <b>완전체 이상</b>이거나 <b>배틀을 10번 이상</b> 한 디지몬은 로스트 대신 디지에그로 다시 태어납니다.</li>
<li>수명이 다했는데 진화하지 못할 때도 같은 규칙으로 디지에그가 되거나 로스트됩니다. 단, <b>테이머 랭크가 낮아 진화하지 못해 수명이 한 번 늘어난 디지몬</b>은 그 수명이 다하면 배틀 수와 상관없이 디지에그로 돌아갑니다. 랭크는 타이틀로 올립니다(성숙기는 레드 테이머부터).</li>
<li>수명이 90% 넘게 지났는데 이대로면 사라질 디지몬은 <b>디지몬 상태창에 경고</b>가 뜨고, 배틀을 몇 번 더 하면 디지에그가 되는지 알려 줍니다.</li>
<li>원작처럼 <b>마지막 한 마리</b>도 같은 규칙으로 로스트될 수 있습니다. 모두 잃으면 사냥터에서 디지몬을 잡아 다시 시작하세요.</li>
</ul>` },
    { id: 'more', title: '그 밖의 기능', html: `
<ul>
<li><b>메일함</b> (아래 '메뉴' 안) — 읽은 메일을 다시 볼 수 있습니다. 베테랑 테이머 도움말과 계절 소식은 원작 차례대로 모아 볼 수 있습니다.</li>
<li><b>도감</b> (아래 '메뉴' 안) — 진화시키거나 잡은 디지몬이 등록됩니다. 원작 216종을 모두 채우는 것이 목표 중 하나입니다. 한 디지몬에서 갈 수 있는 진화를 모두 직접 해 보면 금색 <b>루트 완성</b> 문장이 붙습니다.</li>
<li><b>테이머 정보</b> (아래 '메뉴' 안) — 랭크, 배틀 전적, 갈 수 있는 사냥터 수 같은 진행 상황을 봅니다.</li>
<li><b>놓아주기</b> (디지몬 정보의 이름 줄 오른쪽 단추) — 디지몬을 보내 사육 용량을 비웁니다. 누르면 경고 창이 뜨고 '놓아준다'를 눌러야 놓아줍니다. 되돌릴 수 없고, 조그레스한 디지몬은 둘 다 떠납니다.</li>
<li><b>이름 붙이기</b> — 오른쪽 디지몬 정보에서 이름 옆 ✎ 단추를 눌러 8글자까지 이름을 붙입니다. 진화해도 이름은 그대로이고, 비우면 종 이름으로 돌아갑니다.</li>
<li><b>상점</b> — 고기·알약·약·상처약, 시설과 시설 레벨, 로프·와이어·사냥 장비·메모리카드·플러그인을 삽니다. 랭크가 오르면 파는 물건이 늘어납니다.</li>
<li><b>테이머 이름</b> — 게임을 시작할 때 정합니다. 옵션의 '테이머 정보'에서 변경권으로 <b>한 번</b> 바꿀 수 있습니다. 배틀 화면과 테이머 정보에 나옵니다.</li>
<li><b>진화 조건 가림</b> — 옵션에서 켜면 진화 조건이 ???로 가려집니다. 조건마다 <b>절반을 채우면 노란색</b>, <b>다 채우면 녹색</b>으로 바뀌며 내용이 열립니다. 시간 진화는 처음부터 보이고 페널티 진화는 횟수만 가려집니다. 직접 진화해 본 길은 다음에 키울 때도 계속 보입니다. 또 수명이 끝나 갈 때 훈련을 마친 디지몬을 쓰다듬으면 다음 진화를 알려 줄 때가 있고, 유대로 수명이 늘어난 완전체는 베테랑 테이머가 궁극체로 가는 길을 편지로 알려 줍니다.</li>
<li><b>옵션</b> — 소리 종류별 음량, 발소리, 화면 효과를 바꿉니다. 배틀 속도는 배틀 화면의 '1.5배속' 단추로 바꿉니다. '게임'에서 배틀 시작 연출을 전체/짧게 고를 수 있습니다.</li>
<li><b>패치 내역</b> — 위쪽 '패치' 단추에서 게임이 어떻게 바뀌었는지 봅니다.</li>
</ul>` },
    { id: 'faq', title: '막혔을 때', html: `
<h4>디지몬이 고기를 안 먹어요</h4><p>배가 부르면 먹지 않습니다(포만감 확인). 잠든 디지몬, 다른 케이지(울타리 너머)의 고기도 먹지 않습니다. 고기는 케이지 안에만, 테두리에서 조금 떨어진 곳에 놓을 수 있습니다.</p>
<h4>진화를 안 해요</h4><p>진화 탭에서 조건을 확인하세요. 조건을 채워도 랭크가 진화 세대에 못 미치거나 사육 용량(G)이 모자라면 기다립니다. 조건을 못 채우면 수명이 다할 때 진화합니다.</p>
<h4>타이틀 매치에 못 나가요</h4><p>그날 7시~15시에만 나갈 수 있습니다. 랭크, 참가 조건(세대·종족 한정 등), 참가비를 확인하세요. 다음 타이틀은 오른쪽 타이틀 탭에서 볼 수 있습니다.</p>
<h4>디지몬을 배틀에 낼 수 없어요</h4><p>병·부상·빈사이거나 HP가 모자라면 나갈 수 없습니다. 약·상처약을 쓰고 쉬는 시설에서 HP를 채우세요. 프리 배틀은 8시~21시입니다.</p>
<h4>HP가 잘 안 차요</h4><p>저절로 차는 양은 적습니다(22분마다 1%). 미니 양호실·양호실·온천에 넣거나 다음 날 아침을 기다리세요.</p>
<h4>디지몬이 사라졌어요</h4><p>일지 탭에서 무슨 일이 있었는지 볼 수 있습니다. 빈사를 오래 두었거나 수명이 다했을 수 있습니다. '빈사·로스트' 장을 참고하세요.</p>
<h4>다른 기기에서 이어 하고 싶어요</h4><p>두 기기에서 같은 계정으로 로그인하세요. '계정과 저장' 장을 참고하세요.</p>` },
    { id: 'account', title: '계정과 저장', html: `
<ul>
<li>진행은 이 브라우저에 자동으로 저장됩니다.</li>
<li>타이틀 화면에서 <b>구글</b>이나 <b>이메일</b>로 로그인하면 계정에도 저장됩니다. 15분마다, 그리고 창을 닫을 때 저장되고, 다른 기기에서 로그인하면 이어서 할 수 있습니다.</li>
<li>이메일로 가입하면 인증 메일의 링크를 눌러야 합니다. 링크에서 '만료되었거나 이미 사용됨'이 떠도 이미 인증됐을 수 있으니 게임으로 돌아와 '인증했어요'를 눌러 보세요.</li>
<li>타이틀 화면의 '기록 백업'으로 진행을 파일로 저장하고 되돌릴 수 있습니다.</li>
</ul>` },
    { id: 'app', title: '휴대폰 홈 화면에 설치', html: `
<ul>
<li>게임을 홈 화면에 앱처럼 설치할 수 있습니다. 아이콘을 누르면 주소창 없이 전체 화면으로 열리고, 한 번 연 뒤에는 인터넷이 끊겨도 열립니다.</li>
<li><b>안드로이드(크롬)</b> — 오른쪽 위 ⋮ 메뉴에서 '앱 설치' 또는 '홈 화면에 추가'를 누릅니다.</li>
<li><b>아이폰·아이패드(사파리)</b> — 아래 공유 단추(□↑)에서 '홈 화면에 추가'를 누릅니다.</li>
<li><b>아이폰 주의</b> — 홈 화면 앱은 사파리와 저장 공간이 따로라서, 사파리에서 하던 진행이 보이지 않습니다. 설치하기 전에 사파리에서 <b>계정으로 로그인</b>해 저장하거나 '기록 백업'으로 파일을 받아 두고, 홈 화면 앱에서 로그인하거나 백업을 불러오세요. 안드로이드는 크롬과 같은 저장 공간을 써서 그대로 이어집니다.</li>
<li>새 판이 올라오면 앱도 웹과 같이 다음에 열 때 새것으로 바뀝니다.</li>
</ul>` },
  ];

  // ---------- 단계별 안내 ----------
  // target: 강조할 요소(없거나 안 보이면 alt, 그것도 없으면 화면 가운데 말풍선) · pane: 먼저 열 오른쪽 탭 · wait: 직접 해 보면 다음으로 넘어가는 조건
  // 화면별 글(형규 지정 2026-12-27, 휴대폰 세로·가로도 안내): portrait·landscape(그 화면) > touch(손가락 기기) > phone(휴대폰 둘 다) > text 순서로 고른다.
  // only: 그 화면에서만 보이는 단계
  const STEPS = [
    { title: '어서 오세요, 테이머!', text: '디지몬을 알에서부터 키워 타이틀 매치에 나가는 게임입니다. 화면을 하나씩 짚어 가며 안내할게요. 언제든 \'건너뛰기\'로 끝낼 수 있고, 오른쪽 위 \'플레이 가이드\'에서 다시 볼 수 있습니다.',
      portrait: '디지몬을 알에서부터 키워 타이틀 매치에 나가는 게임입니다. 화면을 하나씩 짚어 가며 안내할게요. 언제든 \'건너뛰기\'로 끝낼 수 있고, 행동 단추 아래 \'? 가이드\'에서 다시 볼 수 있습니다. 가로로 돌리면 사육장을 더 크게 볼 수 있어요.',
      landscape: '디지몬을 알에서부터 키워 타이틀 매치에 나가는 게임입니다. 화면을 하나씩 짚어 가며 안내할게요. 언제든 \'건너뛰기\'로 끝낼 수 있고, 사육장 오른쪽 칸 아래 \'? 가이드\'에서 다시 볼 수 있습니다.' },
    { target: '#band', title: '시간', text: '여기에 계절·날짜·시각이 나옵니다. 현실 4초가 게임 10분이고, 하루는 7시부터 22시까지입니다. 창을 닫으면 시간도 멈춥니다.' },
    { target: '.canvas-wrap', title: '사육장', text: '디지몬이 사는 곳입니다. 처음에는 디지에그 하나가 있어요. 게임 시간 2시간이 지나거나, \'선택\'(손) 도구로 알을 세 번 두드리면 태어납니다.',
      touch: '디지몬이 사는 곳입니다. 처음에는 디지에그 하나가 있어요. 게임 시간 2시간이 지나거나, \'선택\'(손) 도구로 알을 세 번 두드리면 태어납니다. 빈 바닥을 끌면 둘러볼 수 있고, 두 손가락으로 벌리거나 오므리면 확대·축소돼요.' },
    { target: '[data-item="meat"]', title: '고기 주기', text: '고기를 고른 뒤 사육장 바닥을 눌러 놓아 보세요. 배가 고픈 디지몬이 걸어와 먹습니다. (디지몬이 태어나기 전에도 놓을 수 있어요)', wait: (h, base) => h.placedCount() > base,
      portrait: '화면 맨 아래 도구 줄에서 고기를 고른 뒤 사육장 바닥을 눌러 놓아 보세요. 배가 고픈 디지몬이 걸어와 먹습니다. (디지몬이 태어나기 전에도 놓을 수 있어요)' },
    { target: '[data-item="broom"]', title: '청소와 병', text: '똥이나 남은 먹이는 빗자루로 치웁니다. 오래 두면 병에 걸려요. 병은 \'약\', 부상은 \'상처약\'을 골라 디지몬을 눌러 고칩니다.' },
    { target: '.pane-digimon', pane: 'digimon', title: '디지몬 상태', text: 'HP·포만감·스트레스와 능력치가 여기에 나옵니다. HP는 훈련·배틀로 줄고, 쉬는 시설(미니 양호실 등)에서 빨리 찹니다. 스트레스가 100이 되면 병에 걸리니 쉬게 해 주세요.' },
    { target: '#side-fold', alt: '#side-open', only: ['landscape'], title: '정보 칸 접기', text: '오른쪽 정보 칸은 ▶ 단추로 접어 사육장을 넓게 볼 수 있어요. 다시 펼칠 때는 \'◀ 정보\'를 누르세요.' },
    { target: '#more-btn', title: '훈련은 케이지에서',
      text: '아래 \'메뉴\'에서 \'케이지 편집\'을 누르면 케이지 편집 화면이 됩니다. 시설을 칸에 놓고, 디지몬을 끌어 시설에 넣으면 동작을 세 번 한 뒤 능력치가 오릅니다. 그 전에 배틀·상점 등으로 가면 훈련이 취소돼요. 다시 훈련하려면 다른 시설로 옮겨 주세요. 편집을 마치면 사육장 아래 \'✓ 편집 완료\'를 누릅니다.' },
    { target: '#training-info', pane: 'digimon', title: '오르는 수치 확인', text: '케이지 편집 화면에서 시설에 포인터를 올리면 한 번 훈련할 때 오르고 내리는 능력치 범위가 보입니다. 시설에 넣은 뒤에는 이 \'케이지 효과\' 단추로 결과 확률까지 볼 수 있어요.',
      touch: '디지몬을 시설에 넣은 뒤 이 \'케이지 효과\' 단추를 누르면 그 시설에서 오르고 내리는 능력치와 결과 확률을 볼 수 있어요.' },
    { target: '#evo', pane: 'evo', title: '진화 조건', text: '진화는 저절로 일어납니다. 이 표에서 위에서부터 먼저 채운 조건으로 진화해요. 진화할 수 있는 세대는 테이머 랭크로 정해집니다(그린·블루는 성장기까지).' },
    { target: '#schedule', pane: 'title', title: '타이틀 매치', text: '다가오는 타이틀이 날짜 순서로 나옵니다. 타이틀은 매년 같은 날 7~15시에 열리고, 따면 랭크가 오릅니다. \'참가\'에 체크하면 그날 아침 안내 메일이 와요. 별이 많을수록 어려운 타이틀이고, 칸 색(등급)이 높은 타이틀은 랭크가 올라야 열려요.' },
    { target: '[data-action="battle"]', title: '배틀', text: '타이틀 매치와 프리 배틀(8~21시)에 나갑니다. 배틀 횟수는 진화 조건이 되고, 이기면 상금을 받아요. 13~18시에는 라이벌의 도전 메일이 올 때도 있습니다.' },
    { target: '[data-action="hunt"]', title: '사냥', text: '야생 디지몬을 로프로 둘러 잡습니다. 와이어로 도망가는 길을 막고, 상점에서 산 장비를 쓸 수 있어요.' },
    { target: '[data-action="shop"]', title: '상점', text: '고기·알약·약·상처약·시설·사냥 장비를 삽니다. 랭크가 오르면 파는 물건이 늘어납니다.' },
    { target: '#next-day', title: '다음 날', text: '할 일이 없으면 남은 시간을 한꺼번에 넘길 수 있습니다. 넘기는 동안에도 배고픔과 훈련은 그대로 진행돼요.' },
    { target: '#more-btn', title: '메일함', text: '아침마다 베테랑 테이머의 도움말 같은 메일이 옵니다. 읽은 메일은 \'메뉴\'의 \'메일함\'에 남아서 언제든 다시 볼 수 있어요. 도감·테이머 정보·케이지 편집도 이 \'메뉴\'에 있습니다.' },
    { target: '#help', alt: '[data-open-guide].phone-only', title: '안내 끝!', text: '빈사·로스트 조건, 내성, 계정 저장 같은 자세한 내용은 \'플레이 가이드\'에 장별로 정리해 두었습니다. 패널의 ? 단추를 누르면 그 내용을 다룬 장이 바로 열려요. 즐거운 육성 되세요!' },
  ];

  const mq = (q) => { try { return !!root.matchMedia?.(q).matches; } catch { return false; } };
  /** 지금 화면 배치: championship.css의 세로 폰·가로 폰 미디어 쿼리와 같은 조건 */
  function layoutKind() {
    if (mq('(orientation:portrait) and (max-width:700px)')) return 'portrait';
    if (mq('(orientation:landscape) and (max-height:540px)')) return 'landscape';
    return 'pc';
  }
  function textFor(step, kind = layoutKind()) {
    return step[kind] ?? (mq('(pointer:coarse)') ? step.touch : undefined) ?? (kind !== 'pc' ? step.phone : undefined) ?? step.text;
  }
  const stepsFor = (kind = layoutKind()) => STEPS.filter((s) => !s.only || s.only.includes(kind));

  function visibleRect(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || el.closest('[hidden]')) return null;
    return r;
  }

  /**
   * @param {{showModal:Function, $:Function, modalOpen:()=>boolean, placedCount?:()=>number}} hooks
   */
  function create(hooks) {
    hooks = { placedCount: () => placed, ...hooks };
    const doc = root.document;
    let tour = null;

    const PRACTICE_LABEL = { start: '튜토리얼 육성 해 보기', care: '튜토리얼 육성 해 보기', hunt: '사냥 연습하기', battle: '튜토리얼 매치 해 보기' };
    /** 안내를 끝까지 본 뒤: 사냥·배틀은 직접 해 볼지 묻는다 (원작 튜토리얼의 사냥·배틀 순서) */
    function offerPractice() {
      if (!hooks.practice || read().practiced || hooks.modalOpen()) return;
      hooks.showModal('직접 해 볼까요?', `<p>사냥과 배틀을 연습으로 먼저 해 볼 수 있습니다. 연습은 기록에 남지 않고, 시간도 흐르지 않습니다.</p><div class="tbtn-row"><button type="button" class="tbtn small yellow" data-offer="hunt">사냥 연습하기</button><button type="button" class="tbtn small blue" data-offer="battle">튜토리얼 매치</button></div><p class="hint">나중에 플레이 가이드의 '사냥'·'배틀' 장에서도 할 수 있습니다.</p>`, 'TAMER GUIDE', '바로 시작');
      hooks.$('#modal-body').querySelectorAll('[data-offer]').forEach((b) => (b.onclick = () => hooks.practice[b.dataset.offer]()));
    }
    function guideHtml(id) {
      const ch = CHAPTERS.find((c) => c.id === id) || CHAPTERS[0];
      const nav = CHAPTERS.map((c) => `<button type="button" data-guide="${c.id}" aria-pressed="${c.id === ch.id}">${c.title}</button>`).join('');
      return `<div class="guide-book"><nav class="guide-nav" aria-label="가이드 장">${nav}</nav>
<article class="guide-page"><h3>${ch.title}</h3>${hooks.practice?.[ch.id] ? `<p class="guide-practice"><button type="button" class="tbtn small yellow" data-guide-practice="${ch.id}">${PRACTICE_LABEL[ch.id]}</button><span class="hint">직접 해 보며 배웁니다. 기록에 남지 않습니다.</span></p>` : ''}${ch.html}</article></div>
<p class="guide-foot"><button type="button" class="tbtn small blue" data-guide-tour>단계별 안내 다시 보기</button>
<span class="hint">비공식 비영리 팬게임입니다.</span></p>`;
    }
    function openGuide(id = read().chapter) {
      if (!CHAPTERS.some((c) => c.id === id)) id = 'start';
      write({ chapter: id }); // 다음에 열면 마지막에 본 장부터
      hooks.showModal('플레이 가이드', guideHtml(id), 'TAMER GUIDE', '닫기');
      const dlg = hooks.$('#modal');
      if (dlg?.classList && !dlg.classList.contains('guide-modal')) {
        dlg.classList.add('guide-modal'); // 가이드북은 장 목록이 있어 창을 넓게 쓴다
        dlg.addEventListener('close', () => dlg.classList.remove('guide-modal'), { once: true });
      }
      const body = hooks.$('#modal-body');
      body.querySelectorAll('[data-guide]').forEach((b) => (b.onclick = () => { openGuide(b.dataset.guide); hooks.$('#modal-body').querySelector('.guide-page')?.scrollTo?.(0, 0); }));
      const practice = body.querySelector('[data-guide-practice]');
      if (practice) practice.onclick = () => { endTour(true, 'done'); hooks.practice[practice.dataset.guidePractice](); };
      const again = body.querySelector('[data-guide-tour]');
      if (again) again.onclick = () => { hooks.$('#modal').close(); startTour(); };
    }

    // ----- 단계별 안내 화면 -----
    function startTour(from = 0) {
      endTour(false);
      write({ resumeAsked: false });
      const layer = doc.createElement('div');
      layer.className = 'tour-layer';
      layer.innerHTML = `<div class="tour-spot" aria-hidden="true"></div>
<section class="tour-bubble" role="dialog" aria-live="polite" aria-labelledby="tour-title">
<div class="tour-count"></div><h3 id="tour-title"></h3><p class="tour-text"></p><p class="tour-wait" hidden>직접 해 보면 다음으로 넘어갑니다.</p>
<div class="tour-buttons"><button type="button" class="quiet" data-tour="skip">건너뛰기</button><span></span><button type="button" class="quiet" data-tour="prev">‹ 이전</button><button type="button" class="tbtn small yellow" data-tour="next">다음 ›</button></div></section>`;
      doc.body.append(layer);
      tour = { layer, index: 0, timer: 0, kind: layoutKind(), steps: stepsFor() };
      layer.querySelector('[data-tour="skip"]').onclick = () => endTour(true, 'skipped');
      layer.querySelector('[data-tour="prev"]').onclick = () => go(tour.index - 1);
      layer.querySelector('[data-tour="next"]').onclick = () => go(tour.index + 1);
      tour.onKey = (e) => { if (e.key === 'Escape' && !hooks.modalOpen()) endTour(true, 'skipped'); };
      doc.addEventListener('keydown', tour.onKey);
      tour.timer = root.setInterval(follow, 400);
      touring = true;
      write({ state: 'started' });
      go(from);
    }
    function go(i) {
      if (!tour) return;
      const steps = tour.steps;
      if (i >= steps.length) { endTour(true, 'done'); offerPractice(); return; }
      tour.index = Math.max(0, i);
      write({ index: tour.index }); // 창을 닫았다 열면 여기서부터 이어 볼 수 있게
      const step = steps[tour.index], L = tour.layer;
      // 가로 폰에서 정보 칸을 접어 두었으면 탭을 짚기 전에 펼친다
      if (step.pane && doc.body.classList.contains('side-collapsed')) doc.querySelector('#side-open')?.click();
      if (step.pane) doc.querySelector(`.side-tabs [data-pane="${step.pane}"]`)?.click();
      L.querySelector('.tour-count').textContent = `${tour.index + 1} / ${steps.length}`;
      L.querySelector('#tour-title').textContent = step.title;
      L.querySelector('.tour-text').textContent = textFor(step);
      L.querySelector('.tour-wait').hidden = !step.wait;
      L.querySelector('[data-tour="prev"]').disabled = tour.index === 0;
      L.querySelector('[data-tour="next"]').textContent = tour.index === steps.length - 1 ? '끝내기' : '다음 ›';
      tour.waitDone = false;
      tour.base = hooks.placedCount?.() ?? 0;
      root.requestAnimationFrame ? root.requestAnimationFrame(place) : place();
    }
    function place() {
      if (!tour) return;
      const step = tour.steps[tour.index], L = tour.layer, spot = L.querySelector('.tour-spot'), bubble = L.querySelector('.tour-bubble');
      let el = step.target ? doc.querySelector(step.target) : null;
      if (!visibleRect(el) && step.alt) el = doc.querySelector(step.alt); // 휴대폰은 머리말 단추·도구 줄 케이지가 숨어 대신할 단추를 가리킨다
      const r = visibleRect(el);
      const vw = root.innerWidth, vh = root.innerHeight, pad = 6;
      if (r) {
        el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        Object.assign(spot.style, { display: 'block', left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
      } else {
        Object.assign(spot.style, { display: 'block', left: `${vw / 2}px`, top: `${vh / 2}px`, width: '0px', height: '0px' });
      }
      const bw = bubble.offsetWidth || 320, bh = bubble.offsetHeight || 160, gap = 14;
      let left, top;
      if (!r) { left = (vw - bw) / 2; top = (vh - bh) / 2; }
      else {
        left = r.left + r.width / 2 - bw / 2;
        top = r.bottom + gap + bh <= vh ? r.bottom + gap : r.top - gap - bh >= 0 ? r.top - gap - bh : Math.max(8, Math.min(vh - bh - 8, r.top));
        if (top === r.top && r.right + gap + bw <= vw) left = r.right + gap; // 위아래 자리가 없으면 옆으로
        else if (top === r.top && r.left - gap - bw >= 0) left = r.left - gap - bw;
      }
      bubble.style.left = `${Math.max(8, Math.min(vw - bw - 8, left))}px`;
      bubble.style.top = `${Math.max(8, Math.min(vh - bh - 8, top))}px`;
    }
    function follow() {
      if (!tour) return;
      // 다른 창(배틀·상점·메일 등)이 열려 있으면 말풍선을 잠시 숨긴다
      tour.layer.classList.toggle('tour-paused', hooks.modalOpen());
      // 폰을 돌려 화면 배치가 바뀌면 지금 단계를 그 화면 글·단계 목록으로 다시 보여 준다
      const kind = layoutKind();
      if (kind !== tour.kind) {
        const cur = tour.steps[tour.index];
        tour.kind = kind; tour.steps = stepsFor(kind);
        const at = tour.steps.indexOf(cur);
        go(at >= 0 ? at : Math.min(tour.index, tour.steps.length - 1));
        return;
      }
      const step = tour.steps[tour.index];
      if (step.wait && !tour.waitDone && step.wait(hooks, tour.base)) { tour.waitDone = true; root.setTimeout(() => tour && tour.steps[tour.index] === step && go(tour.index + 1), 700); }
      place();
    }
    function endTour(remember, state = 'done') {
      if (!tour) return;
      root.clearInterval(tour.timer);
      doc.removeEventListener('keydown', tour.onKey);
      tour.layer.remove();
      tour = null; touring = false;
      if (remember) write({ state, asked: true });
    }

    /** 이어하기 때 한 번: 안내를 본 적 없는 기존 저장이면 볼지 묻는다 */
    function offerOnce(tries = 0) {
      const st = read();
      if (tour) return;
      if (st.state === 'started' && st.index > 0 && st.index < stepsFor().length && !st.resumeAsked) return offerResume(st.index, tries);
      if (st.asked || st.state === 'done' || st.state === 'skipped') return;
      if (hooks.modalOpen()) { if (tries < 30) root.setTimeout(() => offerOnce(tries + 1), 2000); return; }
      write({ asked: true });
      hooks.showModal('튜토리얼이 생겼어요', `<p>처음 하시는 분을 위한 <b>단계별 안내</b>와 <b>플레이 가이드</b>를 새로 만들었습니다.</p>
<p>화면을 하나씩 짚어 가며 안내를 볼까요? 플레이 가이드는 '플레이 가이드'(휴대폰은 아래쪽 '? 가이드') 단추로 언제든 볼 수 있습니다.</p>
<div class="tbtn-row"><button type="button" class="tbtn small yellow" data-offer="tour">안내 보기</button><button type="button" class="tbtn small blue" data-offer="guide">가이드 읽기</button></div>`, 'TAMER GUIDE', '괜찮아요');
      const body = hooks.$('#modal-body');
      body.querySelector('[data-offer="tour"]').onclick = () => { hooks.$('#modal').close(); startTour(); };
      body.querySelector('[data-offer="guide"]').onclick = () => openGuide('start');
    }
    /** 안내를 보다가 창을 닫았으면 다음 접속 때 한 번, 이어서 볼지 묻는다 */
    function offerResume(index, tries) {
      if (hooks.modalOpen()) { if (tries < 30) root.setTimeout(() => offerOnce(tries + 1), 2000); return; }
      write({ resumeAsked: true });
      hooks.showModal('안내를 이어서 볼까요?', `<p>지난번에 단계별 안내를 ${stepsFor().length}단계 중 ${index + 1}단계까지 보셨습니다.</p>
<div class="tbtn-row"><button type="button" class="tbtn small yellow" data-offer="resume">이어서 보기</button><button type="button" class="tbtn small blue" data-offer="restart">처음부터</button></div>`, 'TAMER GUIDE', '그만 보기');
      const body = hooks.$('#modal-body');
      body.querySelector('[data-offer="resume"]').onclick = () => { hooks.$('#modal').close(); startTour(index); };
      body.querySelector('[data-offer="restart"]').onclick = () => { hooks.$('#modal').close(); startTour(0); };
    }
    /** 새 게임: 다른 창(패치 내역·메일 등)이 닫히면 바로 안내를 시작한다 */
    function startForNewGame(tries = 0) {
      write({ asked: true, resumeAsked: false, index: 0 });
      if (tour) return;
      if (hooks.modalOpen() && tries < 60) { root.setTimeout(() => startForNewGame(tries + 1), 1000); return; }
      if (!hooks.practice?.start) return startTour();
      // 처음이면 튜토리얼 육성 → 사냥 → 배틀을 먼저 하고, 화면 안내는 그 뒤에 한다 (형규 지정 2027-01-02). 건너뛰면 바로 화면 안내
      write({ practiced: true }); // 이 차례를 거친 사람에게는 안내 끝에 연습을 다시 권하지 않는다
      hooks.beginChain?.();
      hooks.showModal('튜토리얼', `<p>직접 해 보며 배우는 연습입니다. 기록에 남지 않고, 끝나면 내 디지에그가 기다리는 사육장으로 돌아옵니다.</p>
<ol class="tutorial-order"><li><b>육성</b> 부화 · 먹이 · 청소 · 훈련 · 회복</li><li><b>사냥</b> 로프로 디지몬 잡기</li><li><b>배틀</b> 빌린 세 마리로 연습 경기</li></ol>
<div class="tbtn-row"><button type="button" class="tbtn small yellow" data-offer="start">튜토리얼 시작</button></div><p class="hint">나중에 플레이 가이드에서도 할 수 있습니다.</p>`, 'TAMER GUIDE', '건너뛰기');
      hooks.$('#modal-body').querySelector('[data-offer="start"]').onclick = () => hooks.practice.start();
    }

    return { openGuide, startTour, endTour, offerOnce, startForNewGame, get active() { return !!tour; }, get index() { return tour?.index ?? -1; } };
  }

  root.ChampTutorial = { create, CHAPTERS, STEPS, STORE, layoutKind, textFor, stepsFor, notePlaced: () => { placed++; }, get touring() { return touring; } };
})(window);
