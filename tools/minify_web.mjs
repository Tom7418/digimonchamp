// 배포 전용 축소 (형규 지정 2026-12-26 '처음 접속 속도'): 지정한 폴더(배포용 복사본)의 .js·.css를 그 자리에서 줄인다.
// 저장소의 web/ 원본은 건드리지 않는다 — GitHub Actions가 web을 _site로 복사한 뒤 이 도구를 돌린다.
// 사용: node tools/minify_web.mjs _site
// - JS: oxc 축소기(rolldown/experimental). 일반 스크립트(모듈 아님)로 다루고 맨 위 이름은 바꾸지 않는다(파일끼리 전역 이름을 함께 쓰기 때문)
// - CSS: lightningcss
// - 줄인 결과가 원본보다 크거나 오류가 나면 원본을 그대로 둔다
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { minifySync } from 'rolldown/experimental';
import { transform as cssTransform } from 'lightningcss';

const root = process.argv[2];
if (!root) { console.error('사용: node tools/minify_web.mjs <폴더>'); process.exit(1); }

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}

let before = 0, after = 0, count = 0;
const failed = [];
for (const file of walk(root)) {
  const isJs = file.endsWith('.js'), isCss = file.endsWith('.css');
  if (!isJs && !isCss) continue;
  const src = readFileSync(file, 'utf8');
  let out = null;
  try {
    if (isJs) {
      const r = minifySync(file, src, { module: false, compress: true, mangle: { toplevel: false }, codegen: { removeWhitespace: true } });
      if (r.errors?.length) throw new Error(r.errors[0].message ?? String(r.errors[0]));
      out = r.code;
    } else {
      out = cssTransform({ filename: file, code: Buffer.from(src), minify: true }).code.toString();
    }
  } catch (err) {
    failed.push(`${relative(root, file)}: ${err.message}`);
    continue;
  }
  const a = Buffer.byteLength(src), b = Buffer.byteLength(out);
  before += a;
  if (b < a) { writeFileSync(file, out); after += b; count++; } else after += a;
}
console.log(`축소 ${count}개: ${(before / 1e3).toFixed(0)}KB → ${(after / 1e3).toFixed(0)}KB`);
if (failed.length) console.log(`원본 유지 ${failed.length}개:\n  ${failed.join('\n  ')}`);
