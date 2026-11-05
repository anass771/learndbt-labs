/** Last activity per workspace (API calls, terminal, VS Code traffic) — drives the idle stop (D6). */
export const lastActive = new Map<string, number>();
export const touch = (ws: string) => lastActive.set(ws, Date.now());
