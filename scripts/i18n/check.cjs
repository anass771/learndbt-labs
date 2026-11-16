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
// A local variable named `t` hides the translation function: use `_t` there.
const names = (b) => { const o = []; (function f(x) { if (ts.isIdentifier(x)) o.push(x.text); else if (ts.isObjectBindingPattern(x) || ts.isArrayBindingPattern(x)) x.elements.forEach((e) => ts.isBindingElement(e) && f(e.name)); })(b); return o; };
const hidden = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(p) && !/\/i18n\//.test(p)) shadow(p); } })(root);
function shadow(f) {
  const sf = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const hides = (node) => { for (let n = node.parent; n; n = n.parent) {
    if (ts.isFunctionLike(n) && n.parameters.some((p) => names(p.name).includes('t'))) return true;
    if (ts.isCatchClause(n) && n.variableDeclaration && names(n.variableDeclaration.name).includes('t')) return true;
    if ((ts.isForOfStatement(n) || ts.isForInStatement(n) || ts.isForStatement(n)) && n.initializer && ts.isVariableDeclarationList(n.initializer) && n.initializer.declarations.some((d) => names(d.name).includes('t'))) return true;
    if (ts.isBlock(n) || ts.isSourceFile(n) || ts.isModuleBlock(n)) for (const s of n.statements) if (ts.isVariableStatement(s) && s.declarationList.declarations.some((d) => names(d.name).includes('t'))) return true;
  } return false; };
  (function v(n) { if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 't' && hides(n)) hidden.push(path.relative(root, f) + ':' + (sf.getLineAndCharacterOfPosition(n.getStart()).line + 1)); ts.forEachChild(n, v); })(sf);
}
// A hash such as 6289838e55 must be quoted in content/i18n: YAML would read it as a number and the translation would be lost.
const badHash = [];
for (const lang of fs.existsSync(path.resolve(__dirname, '../../content/i18n')) ? fs.readdirSync(path.resolve(__dirname, '../../content/i18n')) : []) {
  const d = path.resolve(__dirname, '../../content/i18n', lang);
  for (const f of fs.readdirSync(d)) if (f.endsWith('.yaml') && /^\s+h: \d+e\d+\s*$/m.test(fs.readFileSync(path.join(d, f), 'utf8'))) badHash.push(`${lang}/${f}`);
}
if (badHash.length) { console.error(`unquoted translation hashes (run scripts/i18n/content.py to rewrite):\n  ${badHash.join('\n  ')}`); process.exit(1); }
if (hidden.length) { console.error(`t() called where a local variable named t hides it (use _t):\n  ${hidden.join('\n  ')}`); process.exit(1); }
if (used.size) { console.error(`${used.size} text(s) without a French version in apps/web/src/i18n/fr.ts:`); for (const [k, w] of used) console.error(`  ${JSON.stringify(k)}  (${w[0]})`); process.exit(1); }
console.log(`i18n: ${catalog.size} French texts, none missing.`);
