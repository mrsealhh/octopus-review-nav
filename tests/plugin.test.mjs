import assert from 'node:assert/strict';
import { activate, deactivate } from '../main.js';
import {
    commands, decorations, fakeHits, openedFiles, panels, registeredCommands,
    registeredPanels, searches, shown, ui,
} from 'octopus';

const ctx = { subscriptions: [], log: { info() {} } };
activate(ctx);

assert.ok(registeredCommands.has('mrsealhh.review-nav.findReferences'));
assert.ok(registeredCommands.has('mrsealhh.review-nav.quickJump'));
assert.ok(registeredCommands.has('mrsealhh.review-nav.clear'));
assert.ok(registeredPanels.has('mrsealhh.review-nav.results'));
assert.equal(decorations.length, 0);

await registeredCommands.get('mrsealhh.review-nav.findReferences')();
assert.deepEqual(searches[0], { root: '/repo', query: 'alpha' });
assert.equal(decorations.length, 1);
assert.equal(decorations[0].entries.length, 1); // only the current file gets gutter marks
assert.match(shown.at(-1).message, /2 matches/);

const view = registeredPanels.get('mrsealhh.review-nav.results').open({ invalidate() {} });
const tree = view.render();
const listNode = tree.children.find(child => child.type === 'list');
assert.equal(listNode.props.items.length, 2);
listNode.props.onActivate('1');
await Promise.resolve();
assert.deepEqual(openedFiles.at(-1).args, { path: fakeHits[1].path, line: 9, column: 3 });

await registeredCommands.get('mrsealhh.review-nav.clear')();
assert.equal(decorations.at(-1).entries.length, 0);

deactivate();
console.log('plugin smoke test passed');
