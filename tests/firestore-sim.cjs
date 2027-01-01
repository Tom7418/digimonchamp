// Firestore 규칙 검사기 (시험 전용). firebase/firestore.rules 글을 그대로 읽어 JS로 판정하고, REST commit·get·batchGet·delete를 흉내 낸다.
// 구글 에뮬레이터가 아니므로 이 파일이 아는 문법만 판정한다(모르는 문법은 오류). 실제 확인은 firebase/rules-test.cjs(에뮬레이터)와 운영 규칙 게시 때 한다.
const TOK = /\s+|\/\/[^\n]*|(?<num>\d+(?:\.\d+)?)|(?<str>'(?:\\.|[^'\\])*')|(?<id>[A-Za-z_]\w*)|(?<op>\|\||&&|==|!=|<=|>=|\$\(|[-+*/%!<>()[\]{}.,:;?=$])/y;
function lex(src) {
  const out = []; TOK.lastIndex = 0;
  while (TOK.lastIndex < src.length) {
    const at = TOK.lastIndex, m = TOK.exec(src);
    if (!m) throw new Error(`규칙 글을 읽을 수 없음: ${src.slice(at, at + 40)}`);
    const g = m.groups;
    if (g.num !== undefined) out.push({ t: 'num', v: Number(g.num) });
    else if (g.str !== undefined) out.push({ t: 'str', v: g.str.slice(1, -1).replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c)) });
    else if (g.id !== undefined) out.push({ t: 'id', v: g.id });
    else if (g.op !== undefined) out.push({ t: 'op', v: g.op });
  }
  return out;
}
function parse(src) {
  const k = lex(src); let i = 0;
  const is = (v) => k[i]?.v === v && k[i].t !== 'str', eat = (v) => (is(v) ? (i++, true) : false);
  const need = (v) => { if (!eat(v)) throw new Error(`'${v}' 자리에 ${k[i]?.v} (${k.slice(i - 6, i + 4).map((x) => x.v).join(' ')})`); };
  const id = () => { if (k[i].t !== 'id') throw new Error(`이름 자리에 ${k[i].v}`); return k[i++].v; };
  const bin = (next, ops, build) => () => { let a = next(); while (k[i] && k[i].t !== 'str' && ops.includes(k[i].v)) { const op = k[i++].v; a = build(op, a, next()); } return a; };
  function path() { // '/a/$(x)/b'
    const parts = [];
    while (eat('/')) { if (eat('$(')) { parts.push(expr()); need(')'); } else parts.push({ k: 'lit', v: id() }); }
    return { k: 'path', parts };
  }
  function prim() {
    const x = k[i];
    if (x.t === 'num' || x.t === 'str') { i++; return { k: 'lit', v: x.v }; }
    if (is('/')) return path();
    if (eat('(')) { const e = expr(); need(')'); return e; }
    if (eat('[')) { const a = []; while (!is(']')) { a.push(expr()); eat(','); } need(']'); return { k: 'list', a }; }
    if (eat('{')) { const a = []; while (!is('}')) { const key = k[i++].v; need(':'); a.push([key, expr()]); eat(','); } need('}'); return { k: 'map', a }; }
    const name = id();
    if (name === 'true' || name === 'false' || name === 'null') return { k: 'lit', v: { true: true, false: false, null: null }[name] };
    return { k: 'var', name };
  }
  function post() {
    let e = prim();
    for (;;) {
      if (eat('.')) e = { k: 'get', o: e, name: id() };
      else if (eat('[')) { e = { k: 'index', o: e, i: expr() }; need(']'); }
      else if (eat('(')) { const a = []; while (!is(')')) { a.push(expr()); eat(','); } need(')'); e = { k: 'call', f: e, a }; }
      else return e;
    }
  }
  const unary = () => (eat('!') ? { k: 'not', e: unary() } : eat('-') ? { k: 'neg', e: unary() } : post());
  const b = (op, l, r) => ({ k: 'bin', op, l, r });
  const mul = bin(unary, ['*', '/', '%'], b), add = bin(mul, ['+', '-'], b), cmp = bin(add, ['<', '<=', '>', '>=', 'in', 'is'], b), eq = bin(cmp, ['==', '!='], b), and = bin(eq, ['&&'], b), or = bin(and, ['||'], b);
  function expr() { const c = or(); if (!eat('?')) return c; const a = expr(); need(':'); return { k: 'if', c, a, b: expr() }; }
  function block(up) {
    const scope = { fn: {}, match: [], allow: [], up }; need('{');
    while (!eat('}')) {
      if (eat('function')) {
        const name = id(), args = []; need('('); while (!eat(')')) { args.push(id()); eat(','); } need('{');
        const lets = []; while (eat('let')) { const n = id(); need('='); lets.push([n, expr()]); need(';'); }
        need('return'); const e = expr(); eat(';'); need('}'); scope.fn[name] = { args, lets, e, scope };
      } else if (eat('allow')) {
        const ops = []; do ops.push(id()); while (eat(',')); need(':'); need('if'); scope.allow.push({ ops, e: expr() }); need(';');
      } else if (eat('match')) {
        const pat = []; while (eat('/')) { if (eat('{')) { const n = id(); const rest = eat('='); if (rest) { need('*'); need('*'); } need('}'); pat.push({ n, rest }); } else pat.push(id()); }
        const inner = block(scope); inner.pat = pat; scope.match.push(inner);
      } else throw new Error(`모르는 문장: ${k[i]?.v}`);
    }
    return scope;
  }
  need('rules_version'); need('='); i++; need(';'); need('service'); id(); need('.'); id();
  return block(null);
}
class RuleError extends Error {}
const bad = (m) => { throw new RuleError(m); };
class Ts { constructor(ms) { this.ms = ms; } }
class Dur { constructor(ms) { this.ms = ms; } }
class Diff { constructor(a, b) { this.now = a; this.old = b; } }
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Set) && !(v instanceof Ts) && !(v instanceof Dur) && !(v instanceof Diff);
function same(a, b) {
  if (a instanceof Ts && b instanceof Ts) return a.ms === b.ms;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (a instanceof Set && b instanceof Set) return a.size === b.size && [...a].every((x) => b.has(x));
  if (isMap(a) && isMap(b)) { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((x) => Object.hasOwn(b, x) && same(a[x], b[x])); }
  return a === b;
}
const METHODS = {
  size: (o) => () => (typeof o === 'string' ? [...o].length : Array.isArray(o) ? o.length : o instanceof Set ? o.size : isMap(o) ? Object.keys(o).length : bad('size')),
  matches: (o) => (r) => new RegExp(`^(?:${r})$`, 'u').test(typeof o === 'string' ? o : bad('matches')),
  split: (o) => (r) => o.split(new RegExp(r)),
  keys: (o) => () => new Set(Object.keys(isMap(o) ? o : bad('keys'))),
  hasOnly: (o) => (l) => [...o].every((x) => [...l].some((y) => same(x, y))),
  hasAll: (o) => (l) => [...l].every((x) => [...o].some((y) => same(x, y))),
  hasAny: (o) => (l) => [...l].some((x) => [...o].some((y) => same(x, y))),
  concat: (o) => (l) => (Array.isArray(o) && Array.isArray(l) ? [...o, ...l] : bad('concat')),
  removeAll: (o) => (l) => o.filter((x) => !l.some((y) => same(x, y))),
  toSet: (o) => () => new Set(o),
  difference: (o) => (s) => new Set([...o].filter((x) => !s.has(x))),
  diff: (o) => (m) => (isMap(o) && isMap(m) ? new Diff(o, m) : bad('diff')),
  addedKeys: (d) => () => new Set(Object.keys(d.now).filter((k) => !Object.hasOwn(d.old, k))),
  removedKeys: (d) => () => new Set(Object.keys(d.old).filter((k) => !Object.hasOwn(d.now, k))),
  changedKeys: (d) => () => new Set(Object.keys(d.now).filter((k) => Object.hasOwn(d.old, k) && !same(d.now[k], d.old[k]))),
  affectedKeys: (d) => () => new Set([...Object.keys(d.now), ...Object.keys(d.old)].filter((k) => !Object.hasOwn(d.now, k) || !Object.hasOwn(d.old, k) || !same(d.now[k], d.old[k]))),
  get: (o) => (k, z) => (Object.hasOwn(isMap(o) ? o : bad('get'), k) ? o[k] : z),
  toMillis: (o) => () => o.ms,
};
const TYPES = { string: (v) => typeof v === 'string', int: Number.isInteger, bool: (v) => typeof v === 'boolean', list: Array.isArray, map: isMap, timestamp: (v) => v instanceof Ts };
function evaluate(node, env) {
  const ev = (n) => evaluate(n, env);
  const soft = (n) => { try { return { v: ev(n) }; } catch (e) { if (!(e instanceof RuleError)) throw e; return { e }; } };
  const bool = (v) => (typeof v === 'boolean' ? v : bad('참·거짓이 아님'));
  switch (node.k) {
    case 'lit': return node.v;
    case 'list': return node.a.map(ev);
    case 'map': return Object.fromEntries(node.a.map(([k, e]) => [k, ev(e)]));
    case 'path': return node.parts.map((p) => { const v = ev(p); return typeof v === 'string' ? v : bad('경로'); });
    case 'var': return Object.hasOwn(env.vars, node.name) ? env.vars[node.name] : bad(`모르는 이름 ${node.name}`);
    case 'not': return !bool(ev(node.e));
    case 'neg': return -ev(node.e);
    case 'if': return bool(ev(node.c)) ? ev(node.a) : ev(node.b);
    case 'get': { const o = ev(node.o); return isMap(o) && Object.hasOwn(o, node.name) ? o[node.name] : bad(`없는 칸 ${node.name}`); }
    case 'index': { const o = ev(node.o), i = ev(node.i); if (Array.isArray(o)) return i >= 0 && i < o.length ? o[i] : bad('목록 밖'); return isMap(o) && Object.hasOwn(o, i) ? o[i] : bad(`없는 칸 ${i}`); }
    case 'call': {
      if (node.f.k === 'var') {
        const name = node.f.name, args = node.a.map(ev);
        if (env.builtin[name]) return env.builtin[name](...args);
        let s = env.scope; while (s && !Object.hasOwn(s.fn, name)) s = s.up;
        if (!s) throw new Error(`없는 함수 ${name}`);
        const f = s.fn[name]; if (f.args.length !== args.length) throw new Error(`${name} 인자 수`);
        const inner = { ...env, scope: f.scope, vars: { ...env.global, ...Object.fromEntries(f.args.map((a, i) => [a, args[i]])) } };
        for (const [n, e] of f.lets) inner.vars[n] = evaluate(e, inner);
        return evaluate(f.e, inner);
      }
      if (node.f.k === 'get' && node.f.o.k === 'var' && node.f.o.name === 'duration' && node.f.name === 'value') { const [n, u] = node.a.map(ev); return new Dur(n * { s: 1e3, m: 6e4, h: 36e5 }[u]); }
      const m = METHODS[node.f.name]; if (!m) throw new Error(`모르는 함수 ${node.f.name}`);
      return m(ev(node.f.o))(...node.a.map(ev));
    }
    case 'bin': {
      const { op } = node;
      if (op === '&&' || op === '||') { // 한쪽이 오류여도 다른 쪽만으로 정해지면 그 값 (실제 규칙과 같음)
        const stop = op === '||', a = soft(node.l); if (!a.e && bool(a.v) === stop) return stop;
        const z = soft(node.r); if (!z.e && bool(z.v) === stop) return stop;
        if (a.e) throw a.e; if (z.e) throw z.e; return !stop;
      }
      const a = ev(node.l);
      if (op === 'is') return (TYPES[node.r.name] ?? bad('자료형'))(a);
      const z = ev(node.r);
      if (op === '==') return same(a, z); if (op === '!=') return !same(a, z);
      if (op === 'in') return Array.isArray(z) ? z.some((x) => same(x, a)) : z instanceof Set ? z.has(a) : isMap(z) ? Object.hasOwn(z, a) : bad('in');
      if (a instanceof Ts && z instanceof Dur) return new Ts(op === '-' ? a.ms - z.ms : a.ms + z.ms);
      const x = a instanceof Ts && z instanceof Ts ? a.ms : a, y = a instanceof Ts && z instanceof Ts ? z.ms : z;
      if (typeof x !== typeof y || !['number', 'string'].includes(typeof x)) bad(`${op} 자료형`);
      return { '<': x < y, '<=': x <= y, '>': x > y, '>=': x >= y, '+': x + y, '-': x - y, '*': x * y, '/': x / y, '%': x % y }[op];
    }
  }
  throw new Error(`모르는 식 ${node.k}`);
}
const decode = (v) => ('mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [k, decode(x)])) : 'arrayValue' in v ? (v.arrayValue.values ?? []).map(decode)
  : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'booleanValue' in v ? v.booleanValue : 'timestampValue' in v ? new Ts(Date.parse(v.timestampValue)) : null);
const encode = (v) => (v === null ? { nullValue: null } : typeof v === 'string' ? { stringValue: v } : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v }
  : v instanceof Ts ? { timestampValue: new Date(v.ms).toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(encode) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)])) } });
const clone = (v) => (Array.isArray(v) ? v.map(clone) : isMap(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) : v);
const fieldPath = (p) => [...p.matchAll(/`((?:\\.|[^`\\])*)`|([^.`]+)/g)].map((m) => m[1] ?? m[2]);
const at = (o, keys) => keys.reduce((x, k) => (isMap(x) && Object.hasOwn(x, k) ? x[k] : undefined), o);
function put(o, keys, v) { const last = keys.at(-1); for (const k of keys.slice(0, -1)) o = isMap(o[k]) ? o[k] : (o[k] = {}); if (v === undefined) delete o[last]; else o[last] = v; }

/** 가짜 서버. users: 토큰 → {uid, provider, verified, age}. reads·writes는 사용량 */
function createServer(rulesText, { now = () => Date.now() } = {}) {
  const root = parse(rulesText), docs = new Map(), users = new Map(), stat = { reads: 0, writes: 0 };
  const service = root.match[0];
  const find = (scope, parts) => { // 맞는 match 묶음과 변수 (넓은 {document=**}은 뒤에)
    for (const m of scope.match) {
      const vars = {}; let ok = true, n = 0;
      for (const p of m.pat) { if (typeof p === 'string') { if (parts[n++] !== p) { ok = false; break; } } else if (p.rest) { n = parts.length; } else if (parts[n] === undefined) { ok = false; break; } else vars[p.n] = parts[n++]; }
      if (ok && n === parts.length && m.allow.length) return { m, vars };
    }
    return null;
  };
  function allowed(op, name, user, before, after, t) {
    const hit = find(service, name.split('/')); if (!hit) return false;
    const view = (store) => (path) => { const d = store.get(path.slice(3).join('/')); return d ?? null; };
    const wrap = (d) => (d ? { data: d.data } : null);
    const B = view(before), A = view(after);
    const global = { database: '(default)', ...hit.vars,
      request: { time: new Ts(t), auth: user ? { uid: user.uid, token: { email_verified: user.verified !== false, auth_time: Math.floor(t / 1000) - (user.age ?? 0), firebase: { sign_in_provider: user.provider ?? 'password' } } } : null, resource: wrap(after.get(name)) },
      resource: wrap(before.get(name)) };
    const builtin = { get: (p) => wrap(B(p)) ?? bad('없는 문서'), exists: (p) => !!B(p), getAfter: (p) => wrap(A(p)) ?? bad('없는 문서'), existsAfter: (p) => !!A(p) };
    return hit.m.allow.filter((a) => a.ops.includes(op)).some((a) => { try { return evaluate(a.e, { scope: hit.m, vars: global, global, builtin }) === true; } catch (e) { if (e instanceof RuleError) return false; throw e; } });
  }
  const short = (name) => name.replace(/^.*?\/documents\//, '');
  const fail = (status, state) => ({ status, body: { error: { code: status, status: state, message: state } } });
  function commit(writes, user) {
    const t = now(), after = new Map([...docs].map(([k, v]) => [k, { ...v, data: clone(v.data) }])), plan = [];
    for (const w of writes) {
      const name = short(w.delete ?? w.update.name), had = after.get(name), pre = w.currentDocument ?? {};
      if (pre.exists === true && !had) return fail(404, 'NOT_FOUND');
      if (pre.exists === false && had) return fail(409, 'ALREADY_EXISTS');
      if (w.delete) { after.delete(name); plan.push(['delete', name]); continue; }
      const fields = Object.fromEntries(Object.entries(w.update.fields ?? {}).map(([k, v]) => [k, decode(v)]));
      const data = w.updateMask ? clone(had?.data ?? {}) : fields;
      for (const f of w.updateMask?.fieldPaths ?? []) put(data, fieldPath(f), at(fields, fieldPath(f)));
      for (const tr of w.updateTransforms ?? []) {
        const key = fieldPath(tr.fieldPath), cur = at(data, key);
        if (tr.setToServerValue) put(data, key, new Ts(t));
        else if (tr.increment) put(data, key, (cur ?? 0) + decode(tr.increment));
        else if (tr.appendMissingElements) { const l = Array.isArray(cur) ? cur : []; put(data, key, [...l, ...tr.appendMissingElements.values.map(decode).filter((x) => !l.some((y) => same(x, y)))]); }
        else if (tr.removeAllFromArray) put(data, key, (cur ?? []).filter((x) => !tr.removeAllFromArray.values.map(decode).some((y) => same(x, y))));
        else throw new Error('모르는 변환');
      }
      after.set(name, { data, at: t }); plan.push([had ? 'update' : 'create', name]);
    }
    for (const [op, name] of plan) if (!allowed(op, name, user, docs, after, t)) return { ...fail(403, 'PERMISSION_DENIED'), denied: `${op} ${name}` };
    docs.clear(); for (const [k, v] of after) docs.set(k, v); stat.writes += writes.length;
    return { status: 200, body: { writeResults: writes.map(() => ({ updateTime: new Date(t).toISOString() })) } };
  }
  function read(name, user) { stat.reads++; if (!allowed('get', name, user, docs, docs, now())) return fail(403, 'PERMISSION_DENIED'); const d = docs.get(name); return d ? { status: 200, body: { name, fields: encode(d.data).mapValue.fields, updateTime: new Date(d.at).toISOString() } } : fail(404, 'NOT_FOUND'); }
  /** REST 요청 하나 */
  function handle(method, url, body, token) {
    const user = users.get(token), path = decodeURIComponent(new URL(url).pathname);
    if (path.endsWith(':commit')) return commit(body.writes, user);
    if (path.endsWith(':batchGet')) { const out = []; for (const d of body.documents) { const r = read(short(d), user); if (r.status === 403) return r; out.push(r.status === 200 ? { found: { ...r.body, name: d } } : { missing: d }); } return { status: 200, body: out }; }
    if (method === 'GET') return read(short(path), user);
    if (method === 'DELETE') return commit([{ delete: path.replace(/^\/v1\//, '') }], user);
    return fail(400, 'INVALID_ARGUMENT');
  }
  const fetch = async (url, init = {}) => { const r = handle(init.method ?? 'GET', url, init.body ? JSON.parse(init.body) : null, init.headers?.Authorization?.replace('Bearer ', '')); return { ok: r.status < 300, status: r.status, json: async () => structuredClone(r.body) }; };
  return { docs, users, stat, commit, handle, fetch, data: (n) => docs.get(n)?.data };
}
module.exports = { createServer, parse };
