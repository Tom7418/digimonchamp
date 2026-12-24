// 메일함 화면 (웹판 기능, 형규 지정 2026-12-24). 읽은 원작 메일(ChampCore.mailArchive)을 종류별로 다시 본다.
// 규칙·저장은 core(src/core/mailbox.ts)에 있고 여기서는 그리기만 한다.
(function (root) {
  'use strict';
  const ORDER = ['tip', 'season', 'guide', 'news', 'gift', 'battle'];
  const LABEL = { all: '전체', tip: '테이머 도움말', season: '계절 소식', guide: '안내', news: '소식', gift: '선물', battle: '배틀 신청' };
  const pad = (n) => String(n).padStart(2, '0');

  /**
   * @param {{id:number,from:string,text:string,at:number|null,kind:string}[]} list 최근 것부터
   * @param {{kind?:string, dateOf:(clock:number)=>{year:number,seasonName:string,day:number,hour:number,minute:number}, totals?:Record<string,number>, esc:(s:string)=>string}} o
   */
  function mailboxHtml(list, o) {
    const esc = o.esc, kind = o.kind || 'all', totals = o.totals || {};
    const count = (k) => list.filter((m) => m.kind === k).length;
    const kinds = ORDER.filter((k) => totals[k] || count(k));
    const tab = (k) => {
      const n = k === 'all' ? list.length : count(k);
      const of = totals[k] ? ` ${n}/${totals[k]}` : ` ${n}`;
      return `<button type="button" data-mail-kind="${k}" aria-pressed="${k === kind}">${LABEL[k]}<small>${of}</small></button>`;
    };
    let shown = kind === 'all' ? list : list.filter((m) => m.kind === kind);
    // 도움말·계절은 원작 차례대로 모아 보기 좋게 번호 순, 그 밖에는 최근 것부터
    if (kind === 'tip' || kind === 'season') shown = [...shown].sort((a, b) => a.id - b.id);
    const when = (at) => {
      if (at == null) return '이전 기록';
      const d = o.dateOf(at);
      return `${d.year}년차 ${d.seasonName} ${d.day}일 ${pad(d.hour)}:${pad(d.minute)}`;
    };
    const items = shown.map((m) => {
      const first = m.text.split('\n').find((l) => l.trim()) || '';
      return `<li><details><summary><span class="mailbox-kind mailbox-${m.kind}">${LABEL[m.kind] || ''}</span><b>${esc(m.from)}</b><time>${when(m.at)}</time><span class="mailbox-preview">${esc(first)}</span></summary><p class="mailbox-text">${esc(m.text)}</p></details></li>`;
    }).join('');
    const empty = list.length
      ? '<p class="hint">이 종류의 메일은 아직 받지 않았습니다.</p>'
      : '<p class="hint">아직 받은 메일이 없습니다. 메일은 아침이나 특별한 일이 있을 때 옵니다.</p>';
    return `<p class="hint">읽은 메일이 여기에 남습니다. 같은 메일은 한 통만 남고, 선물·배틀 신청은 다시 받을 수 없습니다.</p>
<nav class="mailbox-tabs" aria-label="메일 종류">${tab('all')}${kinds.map(tab).join('')}</nav>
${items ? `<ul class="mailbox-list">${items}</ul>` : empty}`;
  }
  root.mailboxHtml = mailboxHtml;
})(window);
