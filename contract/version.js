// The snapshot contract version. Bump it only for a breaking change (a renamed or removed field), and add the upgrade
// step for the old shape to contract/upgrade.js in the same change (CONTRIBUTING.md, "Contract changes").
export const SNAPSHOT_VERSION = 1;
// Additive changes inside a major bump the minor. 1.1: projects[].world (the world whose skin draws that project).
// A 1.0 snapshot is a valid 1.1 snapshot; a host never has to send the new fields.
// 1.2: agents[].needsYou (the agent waits on the person looking at the village; a badge of its own).
// 1.3: layout ('apart': every project on its own area, apart from the others; absent or 'shared': today's layout), and
//      projects[].label (the text of a project's sign in place of its name; display only).
// 1.4: places (with layout 'apart': every project that has a place of its own, on show or not, e.g. every island file;
//      the separate layout keeps each one's slot whoever comes and goes).
export const SNAPSHOT_MINOR = 4;
export const CONTRACT_VERSION = `${SNAPSHOT_VERSION}.${SNAPSHOT_MINOR}.0`;
