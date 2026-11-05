/**
 * Minimal Prometheus metrics (decision D13) — no dependency, text exposition format.
 * Also feeds the POC measurements: start time per workspace, starts, idle stops.
 */
const counters = new Map<string, number>();
const startDurations: number[] = [];

export const metrics = {
  inc(name: string, by = 1) { counters.set(name, (counters.get(name) ?? 0) + by); },
  observeStart(seconds: number) {
    startDurations.push(seconds);
    if (startDurations.length > 1000) startDurations.shift();
  },
  startStats() {
    const s = [...startDurations].sort((a, b) => a - b);
    const q = (p: number) => (s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null);
    return { count: s.length, p50: q(0.5), p95: q(0.95), max: s.length ? s[s.length - 1] : null };
  },
  render(gauges: { running: number; known: number; perWorkspace: { ws: string; cpu: number | null; mem: number | null }[] }) {
    const lines: string[] = [];
    const g = (name: string, help: string, value: number, labels = '') => lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} gauge`, `${name}${labels} ${value}`);
    g('ldl_workspaces_running', 'Workspace containers currently running', gauges.running);
    g('ldl_workspaces_known', 'Workspaces with an active session in this service process', gauges.known);
    for (const [name, value] of counters) lines.push(`# TYPE ${name} counter`, `${name} ${value}`);
    const st = metrics.startStats();
    lines.push('# HELP ldl_workspace_start_seconds Time from start request to VS Code ready', '# TYPE ldl_workspace_start_seconds summary');
    if (st.count) {
      lines.push(`ldl_workspace_start_seconds{quantile="0.5"} ${st.p50}`, `ldl_workspace_start_seconds{quantile="0.95"} ${st.p95}`);
      lines.push(`ldl_workspace_start_seconds_sum ${startDurations.reduce((a, b) => a + b, 0)}`, `ldl_workspace_start_seconds_count ${st.count}`);
    }
    lines.push('# TYPE ldl_workspace_memory_bytes gauge', '# TYPE ldl_workspace_cpu_percent gauge');
    for (const w of gauges.perWorkspace) {
      if (w.mem !== null) lines.push(`ldl_workspace_memory_bytes{workspace="${w.ws}"} ${w.mem}`);
      if (w.cpu !== null) lines.push(`ldl_workspace_cpu_percent{workspace="${w.ws}"} ${w.cpu}`);
    }
    return lines.join('\n') + '\n';
  },
};
