/** The terminal prompt shows the learner's name: "alex-martin@lab:labs$" (accents and spaces removed, 24 characters at most). */
export function promptName(name?: string | null): string {
  const n = String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, '');
  return n || 'learner';
}

export const promptPs1 = (name?: string | null) => `\\[\\e[38;5;111m\\]${promptName(name)}@lab\\[\\e[0m\\]:\\[\\e[38;5;150m\\]\\W\\[\\e[0m\\]$ `;
