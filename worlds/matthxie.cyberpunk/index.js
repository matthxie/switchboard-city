// Cyberpunk: a look-only world (a skin and an art kit). It keeps every rule, hook and the whole layout of agentville.fantasy and changes only
// the look: skin.js (docs/skins.md) and art/ (the art kit). Add no rules or hooks here: a look-only world lays out exactly like its parent.
import { SKIN } from './skin.js';
import { ART } from './art/index.js';

export default {
  id: 'matthxie.cyberpunk', name: 'Cyberpunk', version: '0.1.0', apiVersion: 1,
  extends: 'agentville.fantasy',
  features: ['prs.loading'],   // features are not inherited: these are agentville.fantasy's, so open PRs behave the same
  skin: SKIN,
  art: ART,   // its own pixel art (art/index.js; the art kit, engine/mod/kit/art.js): look only, the layout stays the parent's
};
