/**
 * Generates docs/06-matrice-modules.md from content/*.yaml so the matrix
 * Module → PDF chapters → Skills → Labs → Quiz → Certification objectives
 * always reflects the real curriculum.  Run: npm run matrix
 */
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

const root = path.resolve(import.meta.dirname, '..');
const read = (f: string) => YAML.parse(fs.readFileSync(path.join(root, 'content', f), 'utf8'));
const skills = new Map<string, string>(read('skills.yaml').map((s: any) => [s.id, s.name]));
const cert = read('certification.yaml');
const objectives = new Map<string, { text: string; domain: string }>();
for (const d of cert.domains) for (const o of d.objectives) objectives.set(o.id, { text: o.text, domain: `${d.code} ${d.name}` });
const modules = fs.readdirSync(path.join(root, 'content/modules')).filter((f) => f.endsWith('.yaml')).map((f) => read(`modules/${f}`)).sort((a, b) => a.order - b.order);
const bank = read('mock-exams.yaml').bank;
const PHASES = ['', 'PHASE 01 · FUNDAMENTALS', 'PHASE 02 · BUILD WITH DBT', 'PHASE 03 · ADVANCED ENGINEERING', 'PHASE 04 · PRODUCTION & CERTIFICATION'];

let md = `# 6. Matrice Module → Chapitres → Compétences → Labs → Quiz → Objectifs de certification

> Fichier **généré** par \`npm run matrix\` à partir de \`content/\`. Ne pas éditer à la main.
> Guide de certification de référence : version \`${cert.guide_version}\`.

`;
let phase = 0;
for (const m of modules) {
  if (m.phase !== phase) { phase = m.phase; md += `\n## ${PHASES[phase]}\n\n| Module | Chapitres du PDF | Compétences | Labs | Quiz | Objectifs de certification |\n|---|---|---|---|---|---|\n`; }
  const labs = (m.labs ?? []).map((l: any) => `**${l.title}** (${l.steps.length} ${l.capstone ? 'milestones' : 'étapes'}, ${l.steps.reduce((a: number, s: any) => a + s.checks.length, 0)} vérifications)`).join('<br>') || '—';
  const quiz = m.quiz ? `${m.quiz.questions.length} questions (${[...new Set(m.quiz.questions.map((q: any) => q.type))].join(', ')}) · seuil ${m.quiz.pass_score}%` : '— (validation par milestones)';
  const objs = m.objectives.map((o: string) => `\`${o}\` ${objectives.get(o)?.text}`).join('<br>') || '— (fondamentaux)';
  md += `| **${String(m.order).padStart(2, '0')} · ${m.title}** | ${(m.pdf_chapters ?? []).join('<br>')} | ${m.skills.map((s: string) => skills.get(s)).join(', ')} | ${labs} | ${quiz} | ${objs} |\n`;
}

md += `\n## Couverture des objectifs de certification\n\n| Domaine | Objectif | Modules | Questions (quiz + banque) |\n|---|---|---|---|\n`;
const allQuestions = [...modules.flatMap((m) => m.quiz?.questions ?? []), ...bank];
for (const d of cert.domains) for (const o of d.objectives) {
  const mods = modules.filter((m) => m.objectives.includes(o.id)).map((m) => String(m.order).padStart(2, '0')).join(', ') || '⚠ aucun';
  const qn = allQuestions.filter((q: any) => (q.objectives ?? []).includes(o.id)).length;
  md += `| ${d.code} ${d.name} (${d.weight}%) | \`${o.id}\` ${o.text} | ${mods} | ${qn || '⚠ 0'} |\n`;
}
const totalLabs = modules.reduce((a, m) => a + (m.labs?.length ?? 0), 0);
md += `\n**Totaux** — ${modules.length} modules · ${modules.reduce((a, m) => a + m.lessons.length, 0)} leçons · ${totalLabs} labs · ${allQuestions.length} questions (${bank.length} dans la banque certification).\n`;
fs.writeFileSync(path.join(root, 'docs/06-matrice-modules.md'), md);
console.log('docs/06-matrice-modules.md written');
