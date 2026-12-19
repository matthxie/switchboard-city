// JSDoc types of the snapshot contract (SNAPSHOT_VERSION 1). Types only: this file exports nothing at runtime.
//
// A host gives the village a SnapshotSource (plain JSON: Agentville's /api/agents payload, a frozen fixture, or an
// adapter's output) and the contract turns it into a SnapshotView (contract/snapshot.js makeView). Fields are additive
// within a version: a new field is optional, and no field is renamed or removed without a SNAPSHOT_VERSION bump and an
// upgrade step in contract/upgrade.js.

/**
 * @typedef {'building'|'waiting'|'stalled'|'resting'} Bucket
 * What an agent is doing. building: working; waiting: needs a person; stalled: an error or a prompt; resting: idle.
 */

/**
 * @typedef {object} Agent
 * @property {string} id                 stable, unique in the snapshot
 * @property {string} [name]             label text
 * @property {string} [shortName]
 * @property {string} [project]          the neighbourhood (island) it lives in; '—' when missing
 * @property {Bucket|string} [bucket]
 * @property {'error'|'attention'|null} [severity]
 * @property {'permission'|'question'|'plan'|'dialog'|string|null} [prompt]   the "needs you" marker kind
 * @property {'boss'|'lead'|'sub'|string} [role]
 * @property {string|null} [parentId]
 * @property {string[]} [childIds]
 * @property {Array<{ id: string|number, title?: string }>} [prs]
 * @property {boolean} [live]
 * @property {boolean} [hidden]
 * @property {boolean} [important]
 * @property {number} [since]            ms
 * @property {number} [lastActivityAt]   ms
 * @property {string} [reason]
 * @property {string} [color]
 * @property {string} [harness]
 * @property {string} [provider]
 * @property {string} [kind]
 * @property {*} [ask]
 * @property {*} [resume]
 * @property {boolean} [reopened]
 * @property {boolean} [neverStarted]
 * @property {*} [notice]
 * @property {boolean} [needsYou]        contract 1.2: the agent waits on the person looking at the village. Draws the
 *                                       "needs you" badge instead of the status badge. Leave it out otherwise.
 */

/**
 * @typedef {object} Project
 * @property {string} name
 * @property {Array<{ id: string|number, live?: boolean, title?: string }>} [prs]
 * @property {number} [transcriptBytes]  grows the settlement
 * @property {number} [agentsEver]
 * @property {*} [style]
 * @property {string} [world]  contract 1.1: the id of the world whose skin draws this project (e.g. 'agentville.dusk').
 *   Looks only: the layout stays the village's world. An unknown id, or a world whose skin does not fit the village's
 *   world, draws with the village's own skin.
 * @property {string} [label]  contract 1.3: the text of the project's sign, in place of its name (e.g. an island's own
 *   name). Display only: `name` stays the key. The view keeps its first line, whitespace collapsed, at most 40
 *   characters; an empty label is dropped.
 */

/**
 * @typedef {object} Dock
 * @property {Array<{ href?: string, id?: string|number, repo?: string, agentId?: string, checks?: object, review?: string, size?: object }>} [loading]
 * @property {Array<{ href?: string }>} [sailed]
 * @property {number} [total]
 * @property {number} [level]
 */

/**
 * @typedef {object} SnapshotSource   plain JSON the village accepts (validateSnapshot checks it)
 * @property {number} [v]                contract version; missing = 1
 * @property {number} [now]              ms; the host's clock when missing
 * @property {Agent[]} agents            the agents that may show
 * @property {Agent[]} [everyone]        every agent the host knows (hidden ones too), for parent lookups
 * @property {Project[]} [projects]
 * @property {Dock|null} [dock]
 * @property {boolean} [hideQuiet]
 * @property {boolean} [reduceMotion]
 * @property {Record<string, number>} [counts]   per-bucket totals for the canvas aria label
 * @property {boolean} [demo]
 * @property {'apart'|'shared'} [layout]   1.3: 'apart' gives every project its own area, apart from the others (the
 *   fantasy world draws each as an island with sea between). Absent or 'shared': every project round one square.
 * @property {string[]} [places]   1.4: with layout 'apart', every project that has a place of its own, on show or not
 *   (the Switchboard adapter sends every island file). Each keeps its slot whoever comes and goes (engine world/apart.js).
 */

/**
 * @typedef {object} SnapshotView      what the engine reads (makeView output). Read-only.
 * @property {number} v                  SNAPSHOT_VERSION
 * @property {number} now
 * @property {Agent[]} agents            only the agents the village shows (quiet projects removed, the selected one kept)
 * @property {Map<string, Agent>} byId   every agent sent (shown, quiet or hidden)
 * @property {Project[]} projects
 * @property {string[]} quiet            hidden quiet project names, most recent first
 * @property {Dock} dock
 * @property {boolean} hideQuiet
 * @property {boolean} reduceMotion
 * @property {boolean} demo
 * @property {Record<string, number>} [counts]
 * @property {'apart'} [layout]          1.3: set only when the source asks for the separate layout
 * @property {string[]} [places]         1.4: sorted and unique; only with layout 'apart' and when the source sends it
 */

export {};
