// Agentville Dusk: a skin-only world, the example second skin. It keeps every rule, hook and the whole layout of
// agentville.fantasy and changes only the look (docs/skins.md). Edit skin.js. Add no rules or hooks here.
import { SKIN } from './skin.js';

export default {
  id: 'agentville.dusk', name: 'Agentville Dusk', version: '1.0.0', apiVersion: 1,
  extends: 'agentville.fantasy',
  features: ['prs.loading'],   // features are not inherited: these are agentville.fantasy's, so open PRs behave the same
  skin: SKIN,
};
