// Code Review Navigator — text-based find-references / quick jump, entirely inside Octopus.
// Semantic LSP is intentionally not used here: the host does not expose it to plugins yet (issue #383).
import { commands, env, fs, notifications, panels, projects, textEditor, ui } from 'octopus';

const ID = 'mrsealhh.review-nav';
const PANEL = `${ID}.results`;
const MAX_RESULTS = 500;
const MAX_DECORATIONS = 400;

let results = [];
let query = '';
let panelContext = null;
let decoration = null;
let subscriptions = [];

function isWordChar(ch) {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')
        || (ch >= '0' && ch <= '9') || ch === '_' || ch === '$';
}

/** Word under the caret, stepping back when the caret sits just after an identifier. */
function symbolAt(line, column) {
    if (!line || !column) return '';
    const text = String(line);
    var i = Math.max(0, Math.min(column - 1, text.length));
    if (i > 0 && !isWordChar(text[i]) && isWordChar(text[i - 1])) i -= 1;
    var start = i;
    while (start > 0 && isWordChar(text[start - 1])) start -= 1;
    var end = i;
    while (end < text.length && isWordChar(text[end])) end += 1;
    return text.slice(start, end);
}

async function caret() {
    const editor = textEditor.active;
    if (!editor || !editor.selections || editor.selections.length === 0) return { editor: null, symbol: '' };
    const selection = editor.selections[0];
    const lines = await textEditor.getLines(editor.id, selection.startLine, selection.startLine);
    return { editor: editor, symbol: symbolAt(lines?.lines?.[0], selection.startColumn) };
}

function baseName(path) {
    const text = String(path || '');
    const slash = Math.max(text.lastIndexOf('/'), text.lastIndexOf('\\'));
    return slash >= 0 ? text.slice(slash + 1) : text;
}

async function search(symbol) {
    const project = projects.current;
    const root = project?.path;
    if (!root) return [];
    const hits = [];
    await fs.searchText(root, symbol, {
        onMatch: batch => {
            for (const match of batch) {
                if (hits.length >= MAX_RESULTS) break;
                hits.push(match);
            }
        },
    });
    return hits;
}

async function decorate(editor) {
    if (!editor || !decoration) return;
    const entries = [];
    for (const hit of results) {
        if (hit.path !== editor.path) continue;
        entries.push({
            id: `ref-${entries.length}`,
            startLine: hit.line,
            hoverText: `${query} · ${hit.line}:${hit.column}`,
            data: { path: hit.path, line: hit.line, column: hit.column },
        });
        if (entries.length >= MAX_DECORATIONS) break;
    }
    textEditor.setDecorations(editor.id, decoration, entries);
}

async function openHit(hit) {
    if (!hit) return;
    await commands.execute('octopus.workspace.openFile', {
        path: hit.path,
        line: hit.line,
        column: hit.column,
    });
}

async function refreshPanel() {
    await panels.open(PANEL);
    if (panelContext && typeof panelContext.invalidate === 'function') panelContext.invalidate();
}

function renderResults() {
    const items = results.map((hit, index) => ({
        id: String(index),
        title: `${baseName(hit.path)}:${hit.line}`,
        subtitle: String(hit.text || '').trim().slice(0, 180),
        badge: `${hit.line}:${hit.column}`,
    }));
    return ui.column({ gap: 8 }, [
        ui.row({ gap: 8 }, [
            ui.link({ label: 'Refresh', onClick: () => commands.execute(`${ID}.findReferences`) }),
            ui.link({ label: 'Clear marks', onClick: () => commands.execute(`${ID}.clear`) }),
        ]),
        ui.list({
            items: items,
            emptyText: query ? `No references to ${query}` : 'Select a symbol in the editor, then run Find References.',
            onActivate: id => {
                const hit = results[Number(id)];
                if (hit) void openHit(hit);
            },
        }),
    ]);
}

async function needSymbol() {
    const position = await caret();
    if (!position.symbol) {
        await notifications.show('Code Review Navigator', 'Place the caret on a symbol first.');
        return null;
    }
    return position;
}

async function findReferences() {
    const position = await needSymbol();
    if (!position) return;
    query = position.symbol;
    results = await search(query);
    await decorate(position.editor);
    await refreshPanel();
    await notifications.show('Code Review Navigator', `${query}: ${results.length} matches`);
}

async function quickJump() {
    const position = await needSymbol();
    if (!position) return;
    query = position.symbol;
    results = await search(query);
    await decorate(position.editor);
    const editorPath = position.editor?.path;
    const hit = results.find(item => item.path !== editorPath) || results[0];
    await openHit(hit);
    await refreshPanel();
}

async function clear() {
    const editor = textEditor.active;
    if (editor && decoration) textEditor.setDecorations(editor.id, decoration, []);
    results = [];
    query = '';
    await refreshPanel();
}

function onGutterClick(event) {
    const hit = event?.data;
    if (!hit || !hit.path) return;
    void commands.execute('octopus.editor.revealLine', {
        editorId: event.editorId,
        line: hit.line,
        column: hit.column,
    });
}

export function activate(ctx) {
    subscriptions = ctx.subscriptions || [];
    if (env.hasCapability('textEditor.decorations') && env.hasCapability('textEditor.gutter')) {
        decoration = textEditor.createDecorationType({
            gutter: {
                position: 'afterLineNumbers',
                order: 10,
                shape: 'pill',
                color: 'accent',
                radius: 2,
                clickable: true,
            },
            overviewRuler: { color: 'accent', lane: 'left' },
        });
        subscriptions.push(decoration);
        subscriptions.push(textEditor.onDidClickGutter(onGutterClick));
    }
    subscriptions.push(commands.register(`${ID}.findReferences`, findReferences));
    subscriptions.push(commands.register(`${ID}.quickJump`, quickJump));
    subscriptions.push(commands.register(`${ID}.clear`, clear));
    subscriptions.push(panels.register(PANEL, {
        open: context => {
            panelContext = context;
            return {
                render: renderResults,
                dispose: () => { panelContext = null; },
            };
        },
    }));
    ctx.log.info(`${ID} activated`);
}

export function deactivate() {
    subscriptions = [];
    panelContext = null;
    decoration = null;
}
