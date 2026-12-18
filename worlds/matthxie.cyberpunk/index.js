// Cyberpunk: a skin-only world. It keeps every rule, hook and the whole layout of agentville.fantasy and changes only
// the look (docs/skins.md). Edit skin.js. Add no rules or hooks here: a skin-only world lays out exactly like its parent.
import { SKIN } from './skin.js';

export default {
  id: 'matthxie.cyberpunk', name: 'Cyberpunk', version: '0.1.0', apiVersion: 1,
  extends: 'agentville.fantasy',
  features: ['prs.loading'],   // features are not inherited: these are agentville.fantasy's, so open PRs behave the same
  skin: SKIN,
};
