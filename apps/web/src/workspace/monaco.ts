/**
 * Monaco setup: local bundle (no CDN), workers, the LearnDBT dark theme and
 * dbt-aware completions + diagnostics (YAML parse errors, unbalanced Jinja tags).
 */
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import { loader } from '@monaco-editor/react';
import YAML from 'yaml';

(self as any).MonacoEnvironment = {
  getWorker(_: unknown, label: string) { return label === 'json' ? new jsonWorker() : new editorWorker(); },
};
loader.config({ monaco });

monaco.editor.defineTheme('ldl-dark', {
  base: 'vs-dark', inherit: true,
  rules: [
    { token: 'keyword', foreground: 'a99cff', fontStyle: 'bold' },
    { token: 'string', foreground: '7ee2b8' },
    { token: 'number', foreground: 'fdba74' },
    { token: 'comment', foreground: '6b7399', fontStyle: 'italic' },
    { token: 'type', foreground: '93c5fd' },
    { token: 'predefined', foreground: '93c5fd' },
  ],
  colors: {
    'editor.background': '#0d1022', 'editor.foreground': '#d7dbf5', 'editorLineNumber.foreground': '#3d4469',
    'editorLineNumber.activeForeground': '#9aa2c4', 'editor.lineHighlightBackground': '#141935', 'editor.selectionBackground': '#2e3a7a',
    'editorCursor.foreground': '#ff8a63', 'editorIndentGuide.background1': '#1c2142', 'editorWidget.background': '#141935',
    'editorSuggestWidget.background': '#141935', 'editorSuggestWidget.border': '#262c4a', 'editorSuggestWidget.selectedBackground': '#232a55',
    'scrollbarSlider.background': '#262c4a88', 'minimap.background': '#0d1022',
  },
});

const S = monaco.languages.CompletionItemKind;
const snip = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
const JINJA = [
  ['ref', "{{ ref('${1:model_name}') }}", 'Reference another model — builds the DAG'],
  ['source', "{{ source('${1:source_name}', '${2:table_name}') }}", 'Reference a raw table declared in sources'],
  ['config', "{{ config(materialized='${1|view,table,incremental,ephemeral|}') }}", 'Model configuration block'],
  ['is_incremental', '{% if is_incremental() %}\n  ${1:where updated_at > (select max(updated_at) from {{ this }})}\n{% endif %}', 'Incremental filter'],
  ['var', "{{ var('${1:name}', '${2:default}') }}", 'Project variable'],
  ['env_var', "{{ env_var('${1:NAME}') }}", 'Environment variable'],
  ['this', '{{ this }}', 'Relation of the current model'],
  ['for', '{% for ${1:item} in ${2:items} %}\n  $0\n{% endfor %}', 'Jinja loop'],
  ['if', '{% if ${1:condition} %}\n  $0\n{% endif %}', 'Jinja condition'],
  ['set', '{% set ${1:name} = ${2:value} %}', 'Jinja variable'],
  ['macro', '{% macro ${1:name}(${2:args}) %}\n  $0\n{% endmacro %}', 'Define a macro'],
  ['test', '{% test ${1:name}(model, column_name) %}\nselect * from {{ model }} where $0\n{% endtest %}', 'Custom generic test'],
  ['docs', '{% docs ${1:name} %}\n$0\n{% enddocs %}', 'Doc block'],
  ['cte', 'with ${1:name} as (\n    select * from {{ ref(\'${2:model}\') }}\n)\n\nselect * from ${1:name}', 'dbt-style import CTE'],
] as const;
const YAML_SNIPPETS = [
  ['models', 'version: 2\n\nmodels:\n  - name: ${1:model_name}\n    description: ${2:One row per …}\n    columns:\n      - name: ${3:id}\n        data_tests: [unique, not_null]', 'Model properties'],
  ['sources', 'version: 2\n\nsources:\n  - name: ${1:raw}\n    schema: ${2:raw}\n    tables:\n      - name: ${3:orders}', 'Source declaration'],
  ['data_tests', 'data_tests:\n  - ${1|unique,not_null|}', 'Column data tests'],
  ['accepted_values', 'data_tests:\n  - accepted_values:\n      arguments:\n        values: [${1:a}, ${2:b}]', 'accepted_values test'],
  ['relationships', "data_tests:\n  - relationships:\n      arguments:\n        to: ref('${1:model}')\n        field: ${2:id}", 'relationships test'],
  ['unit_tests', "unit_tests:\n  - name: ${1:test_name}\n    model: ${2:model}\n    given:\n      - input: ref('${3:parent}')\n        rows:\n          - { $4 }\n    expect:\n      rows:\n        - { $5 }", 'Unit test'],
  ['contract', 'config:\n  contract:\n    enforced: true', 'Model contract'],
  ['exposures', "exposures:\n  - name: ${1:dashboard}\n    type: dashboard\n    owner:\n      name: ${2:Team}\n    depends_on:\n      - ref('${3:model}')", 'Exposure'],
  ['snapshots', "snapshots:\n  - name: ${1:orders_snapshot}\n    relation: source('${2:raw}', '${3:orders}')\n    config:\n      unique_key: ${4:id}\n      strategy: ${5|check,timestamp|}\n      check_cols: [${6:status}]", 'Snapshot (YAML)'],
] as const;

monaco.languages.registerCompletionItemProvider('sql', {
  triggerCharacters: ['{', ' '],
  provideCompletionItems(model, position) {
    const word = model.getWordUntilPosition(position);
    const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
    return { suggestions: JINJA.map(([label, insertText, documentation]) => ({ label, kind: S.Snippet, insertText, insertTextRules: snip, documentation, detail: 'dbt', range })) };
  },
});
monaco.languages.registerCompletionItemProvider('yaml', {
  provideCompletionItems(model, position) {
    const word = model.getWordUntilPosition(position);
    const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
    return { suggestions: YAML_SNIPPETS.map(([label, insertText, documentation]) => ({ label, kind: S.Snippet, insertText, insertTextRules: snip, documentation, detail: 'dbt YAML', range })) };
  },
});

/** Client-side diagnostics shown as squiggles: YAML syntax, tabs, and unbalanced Jinja delimiters. */
export function lint(model: monaco.editor.ITextModel) {
  const markers: monaco.editor.IMarkerData[] = [];
  const text = model.getValue();
  const lang = model.getLanguageId();
  if (lang === 'yaml') {
    const doc = YAML.parseDocument(text, { prettyErrors: true });
    for (const e of [...doc.errors, ...doc.warnings]) {
      const [start, end] = e.pos ?? [0, 1];
      const a = model.getPositionAt(start); const b = model.getPositionAt(Math.max(end, start + 1));
      markers.push({ severity: doc.errors.includes(e as any) ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning, message: e.message.split('\n')[0], startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column });
    }
    text.split('\n').forEach((line, i) => { const t = line.match(/^\s*\t/); if (t) markers.push({ severity: monaco.MarkerSeverity.Error, message: 'YAML does not allow tabs for indentation', startLineNumber: i + 1, startColumn: 1, endLineNumber: i + 1, endColumn: t[0].length + 1 }); });
  }
  if (lang === 'sql' || lang === 'yaml' || lang === 'markdown') {
    const pairs: [string, string][] = [['{{', '}}'], ['{%', '%}']];
    for (const [open, close] of pairs) {
      let idx = text.indexOf(open);
      while (idx !== -1) {
        const end = text.indexOf(close, idx + 2);
        const nextOpen = text.indexOf(open, idx + 2);
        if (end === -1 || (nextOpen !== -1 && nextOpen < end)) {
          const a = model.getPositionAt(idx);
          markers.push({ severity: monaco.MarkerSeverity.Error, message: `Unclosed Jinja tag: expected "${close}"`, startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: a.lineNumber, endColumn: a.column + 2 });
        }
        idx = nextOpen;
      }
    }
    const blocks = ['if', 'for', 'macro', 'test', 'docs', 'snapshot'];
    for (const b of blocks) {
      const opens = (text.match(new RegExp(`\\{%-?\\s*${b}\\b`, 'g')) ?? []).length;
      const closes = (text.match(new RegExp(`\\{%-?\\s*end${b}\\b`, 'g')) ?? []).length;
      if (opens !== closes) markers.push({ severity: monaco.MarkerSeverity.Warning, message: `${opens} "{% ${b} %}" for ${closes} "{% end${b} %}"`, startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 2 });
    }
  }
  monaco.editor.setModelMarkers(model, 'ldl', markers);
  return markers.length;
}

export { monaco };
