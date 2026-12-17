// Small builders for tests: a snapshot in a few lines. Plain data, deterministic (no clock, no random), no imports.
//   const s = snapshot({ agents: crew('amber', { leads: 2, subs: 3 }), projects: [project('amber')] });
// Every result is a SnapshotSource that passes validateSnapshot (contract/index.js).

/** The fixed "now" of the builders (ms): the same instant as the frozen fixtures in fixtures/engine/. */
export const NOW = 1794484800000;

const MIN = 60_000;

/** One agent. `over` replaces any field. */
export function agent(over = {}) {
  const id = over.id ?? 'agent';
  return {
    id, name: id, project: 'alpha', bucket: 'building', severity: null, prompt: null, role: 'boss', parentId: null, prs: [],
    live: (over.bucket ?? 'building') !== 'resting', hidden: false, important: false,
    since: NOW - 60 * MIN, lastActivityAt: NOW - MIN, ...over,
  };
}

/** One project (a neighbourhood). `over` replaces any field. */
export function project(name, over = {}) {
  return { name, prs: [], transcriptBytes: 1_000_000, agentsEver: 1, ...over };
}

/**
 * The agents of one project: a boss, `leads` leads under it, `subs` subs under each lead, and `flat` loose agents with no
 * parent. All are in `bucket`. Ids are "<project>:boss", "<project>:lead<i>", "<project>:sub<i>.<j>", "<project>:solo<k>".
 */
export function crew(projectName, { leads = 1, subs = 2, flat = 0, bucket = 'building' } = {}) {
  const at = { project: projectName, bucket };
  const boss = agent({ ...at, id: `${projectName}:boss`, name: `${projectName} boss`, role: 'boss' });
  const out = [boss];
  for (let i = 1; i <= leads; i++) {
    const lead = agent({ ...at, id: `${projectName}:lead${i}`, name: `${projectName} lead ${i}`, role: 'lead', parentId: boss.id });
    out.push(lead);
    for (let j = 1; j <= subs; j++) out.push(agent({ ...at, id: `${projectName}:sub${i}.${j}`, name: `${projectName} sub ${i}.${j}`, role: 'sub', parentId: lead.id }));
  }
  for (let k = 1; k <= flat; k++) out.push(agent({ ...at, id: `${projectName}:solo${k}`, name: `${projectName} solo ${k}`, role: 'worker', parentId: null }));
  return out;
}

/** A SnapshotSource. Without `projects`, one project() is made for each project name the agents use, in first-seen order. */
export function snapshot({ agents = [], projects, dock, now = NOW } = {}) {
  const names = [...new Set(agents.map(a => a.project).filter(Boolean))];
  return {
    v: 1, now, agents,
    projects: projects ?? names.map(n => project(n, { agentsEver: agents.filter(a => a.project === n).length })),
    dock: dock ?? { loading: [], sailed: [], total: 0, level: 1 },
  };
}
