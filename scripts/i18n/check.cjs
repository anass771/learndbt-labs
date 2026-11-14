// Every text wrapped in t() / tx() / tn() in apps/web/src must have its French version in apps/web/src/i18n/fr.ts.
//   node scripts/i18n/check.cjs        (npm run i18n:check)
const ts = require('typescript'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '../../apps/web/src');
const fr = fs.readFileSync(path.join(root, 'i18n/fr.ts'), 'utf8');
const catalog = new Set([...fr.matchAll(/^\s{2}("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1])));
const used = new Map();
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(p) && !/\/i18n\//.test(p)) scan(p); } })(root);
function scan(f) {
  const sf = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  (function v(n) {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && ['t', '_t', 'tx', 'tn'].includes(n.expression.text)) {
      const keys = n.expression.text === 'tn' ? [n.arguments[1], n.arguments[2]] : [n.arguments[0]];
      for (const a of keys) if (a && (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) && /[A-Za-z]{3}/.test(a.text)) {
        if (!catalog.has(a.text)) { if (!used.has(a.text)) used.set(a.text, []); used.get(a.text).push(path.relative(root, f) + ':' + (sf.getLineAndCharacterOfPosition(a.getStart()).line + 1)); }
      }
    }
    ts.forEachChild(n, v);
  })(sf);
}
if (used.size) { console.error(`${used.size} text(s) without a French version in apps/web/src/i18n/fr.ts:`); for (const [k, w] of used) console.error(`  ${JSON.stringify(k)}  (${w[0]})`); process.exit(1); }
console.log(`i18n: ${catalog.size} French texts, none missing.`);
