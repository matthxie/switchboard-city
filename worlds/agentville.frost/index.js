// Agentville Frost: a skin-only world, a winter look. It keeps every rule, hook and the whole layout of agentville.fantasy
// and changes only the look (docs/skins.md). Edit skin.js. Add no rules or hooks here.
import { SKIN } from './skin.js';

export default {
  id: 'agentville.frost', name: 'Agentville Frost', version: '1.0.0', apiVersion: 1,
  extends: 'agentville.fantasy',
  features: ['prs.loading'],   // features are not inherited: these are agentville.fantasy's, so open PRs behave the same
  skin: SKIN,
};
