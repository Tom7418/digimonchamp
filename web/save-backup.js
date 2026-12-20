'use strict';
// 육성 기록 백업 파일 (웹판 편의 기능, 2026-11-30).
// 기록은 이 브라우저 localStorage에만 있어서, 브라우저 데이터를 지우거나 다른 PC로 옮기면 사라진다.
// 파일로 내보내 두었다가 같은 화면에서 불러오면 그대로 이어서 할 수 있다. 불러온 기록은 평소처럼 load()의 이전 처리(upgradeSave)를 거친다.
(function (root) {
  const FORMAT = 'digimonchamp-backup';
  const SAVE_KEY = 'champion-web-v2';
  // 함께 옮길 설정: 소리(음량·발소리)
  const KEYS = [SAVE_KEY, 'champion-sound-v1'];
  // 기존 기록은 처음 확인한 계정에만 연결한다. 다른 계정과 로그아웃 상태는 별도 칸을 쓴다.
  // 페이지가 열린 동안에는 칸을 바꾸지 않아 이전 탭의 자동 저장도 자기 기록에만 쓴다.
  const OWNER = 'champion-save-owner-v1';
  const separate = uid => 'champion-save-separate-v1:' + uid;
  function slotFor(uid) {
    const owner = root.localStorage.getItem(OWNER);
    if (owner === uid || (!owner && (!uid || !root.localStorage.getItem(separate(uid))))) return SAVE_KEY;
    return uid ? SAVE_KEY + ':user:' + uid : SAVE_KEY + ':guest';
  }
  function initialSlot() {
    try {
      const session = JSON.parse(root.localStorage.getItem('champion-account-v1') || 'null');
      const uid = session?.verified || session?.provider === 'google.com' ? session.uid : null;
      return slotFor(uid);
    } catch { return SAVE_KEY + ':guest'; }
  }
  const slot = initialSlot();
  function bindAccount(uid, acceptLegacy) {
    if (!uid) return false;
    const storage = root.localStorage;
    if (!storage.getItem(OWNER) && !storage.getItem(separate(uid))) {
      // 구버전 로그아웃 기록을 다른 계정에 자동 업로드하지 않는다. 거절해도 원본은 남긴다.
      if (storage.getItem(SAVE_KEY) && !acceptLegacy?.()) storage.setItem(separate(uid), '1');
      else if (!storage.getItem(OWNER)) storage.setItem(OWNER, uid);
    }
    return slot === slotFor(uid);
  }
  const localKey = k => k === SAVE_KEY ? slot : k;

  function stamp(d = new Date()) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  }
  /** 지금 브라우저의 기록을 백업 객체로. 기록이 없으면 null */
  function snapshot(storage = root.localStorage) {
    const data = {};
    for (const k of KEYS) {
      const v = storage.getItem(localKey(k));
      if (v != null) data[k] = v;
    }
    if (!data[SAVE_KEY]) return null;
    return { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), data };
  }
  /** 백업 파일 내용 검사. 맞으면 { ok: true, backup, summary }, 아니면 { ok: false, reason } */
  function parse(text) {
    let backup;
    try { backup = JSON.parse(text); } catch { return { ok: false, reason: '백업 파일을 읽을 수 없습니다.' }; }
    if (!backup || backup.format !== FORMAT || !backup.data || typeof backup.data[SAVE_KEY] !== 'string')
      return { ok: false, reason: '디지몬 챔피언십 웹판 백업 파일이 아닙니다.' };
    let raw;
    try { raw = JSON.parse(backup.data[SAVE_KEY]); } catch { return { ok: false, reason: '백업 파일의 육성 기록이 깨져 있습니다.' }; }
    const s = raw?.save;
    if (!s || s.version !== 2 || !Array.isArray(s.digimon) || !raw.view)
      return { ok: false, reason: '이 웹판에서 쓸 수 없는 기록입니다.' };
    const living = s.digimon.filter((d) => d && !d.isEgg).length, eggs = s.digimon.length - living;
    const summary = { exportedAt: backup.exportedAt || '', digimon: living, eggs, bits: Number(s.bits) || 0, titles: Array.isArray(s.titles) ? s.titles.length : 0 };
    return { ok: true, backup, summary };
  }
  /** 검사한 백업을 브라우저에 쓴다. 쓰고 나면 페이지를 다시 열어야 한다 */
  function apply(backup, storage = root.localStorage) {
    for (const k of KEYS) {
      if (typeof backup.data[k] === 'string') storage.setItem(localKey(k), backup.data[k]);
      else if (k !== SAVE_KEY) storage.removeItem(k);
    }
  }
  /** 파일로 내려받기 */
  function download(backup) {
    const blob = new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `digimonchamp-backup-${stamp()}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  // 저장 시각은 ISO(UTC)로 넣고 보여 줄 때 이 컴퓨터 시각으로 바꾼다
  function localTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  const describe = (sm) => `디지몬 ${sm.digimon}마리${sm.eggs ? `·알 ${sm.eggs}개` : ''}, ${sm.bits.toLocaleString('ko-KR')} ฿, 타이틀 ${sm.titles}개${sm.exportedAt ? ` (${localTime(sm.exportedAt)} 저장)` : ''}`;
  // 계정별로 육성 기록만 보관한다. 복구는 기존 타이틀의 파일 검사 절차를 거친다.
  const historyKey = slot + ':history';
  let nextBackup = 0;
  function recent() {
    try {
      const rows = JSON.parse(root.localStorage.getItem(historyKey) || '[]');
      return rows.slice(0, 3).map(row => parse(JSON.stringify(row))).filter(r => r.ok);
    } catch { return []; }
  }
  function checkpoint(force = false, now = Date.now()) {
    if (!force && now < nextBackup) return;
    nextBackup = now + 60000;
    try {
      const rows = recent().map(r => r.backup);
      const last = Date.parse(rows[0]?.exportedAt);
      if (!force && last <= now && now - last < 600000) {
        nextBackup = last + 600000;
        return;
      }
      const data = { [SAVE_KEY]: root.localStorage.getItem(slot) };
      const entry = { format: FORMAT, version: 1, exportedAt: new Date(now).toISOString(), data };
      if (!parse(JSON.stringify(entry)).ok) return false;
      root.localStorage.setItem(historyKey, JSON.stringify([entry, ...rows.slice(0, 2)]));
      nextBackup = now + 600000;
      return true;
    } catch { return false; }
  }
  root.SaveBackup = { recent, checkpoint, FORMAT, KEYS, slot, bindAccount, snapshot, parse, apply, download, describe, stamp };
})(typeof window !== 'undefined' ? window : globalThis);
