/**
 * Read-only CableGen viewer: loads a cabling + deployment descriptor pair, renders the location view,
 * and exposes hooks for an embedding page.
 *
 *   window.CableGenViewer.load({cabling, deployment})   render descriptors (textproto strings)
 *   window.CableGenViewer.select(ref) / clearSelection() / focus(ref) / highlightGroup(host, level)
 *   window.CableGenViewer.resolve(ref)                  the canonical element id for a reference, or null
 *
 * A reference names a host, tray, port or connection by host id or by hostname (see utils/viewer-resolve.js):
 * "3" or "bh-glx-d10u08", "3:t2:p13" or "bh-glx-d10u08:t2:p13", "3:t2:p13~bh-glx-d01u02:t1:p4".
 * Events and status payloads always carry the canonical ids (built from the host id).
 *
 * Events (DOM CustomEvent on window, mirrored to the parent frame via postMessage when embedded):
 *   cablegen:ready, cablegen:loaded, cablegen:error, cablegen:select, cablegen:deselect, cablegen:group
 */

import { initToolbar, refreshToolbar, setGroup } from './viewer-toolbar.js';
import { resolveHost, resolveElementId } from './utils/viewer-resolve.js';

const EMBEDDED = window.parent !== window;
const statusEl = document.getElementById('viewerStatus');
const embedStatusEl = document.getElementById('viewerEmbedStatus');

function emit(type, detail = {}) {
    window.dispatchEvent(new CustomEvent(type, { detail }));
    if (EMBEDDED) {
        // Targeting '*' is acceptable only for these non-sensitive notifications; inbound messages are checked below.
        window.parent.postMessage({ ...detail, type }, '*'); // type last: a detail field must never override it
    }
}

function setStatus(text, isError = false) {
    if (statusEl) {
        statusEl.textContent = text;
        statusEl.classList.toggle('error', isError);
    }
    if (embedStatusEl) {
        embedStatusEl.textContent = isError ? text : '';
        embedStatusEl.classList.toggle('error', isError);
    }
}

function cy() {
    return window.cy || null;
}

function describe(ele) {
    const d = ele.data();
    const kind = ele.isEdge() ? 'connection' : (d.type || 'node');
    return { id: d.id, kind, nodeType: d.type || null, hostIndex: d.host_index ?? null, hostname: d.hostname || null, source: d.source, target: d.target };
}

function wireSelectionEvents() {
    const c = cy();
    if (!c || c._viewerWired) {
        return;
    }
    c._viewerWired = true;
    c.on('select', (evt) => emit('cablegen:select', describe(evt.target)));
    c.on('unselect', () => {
        setTimeout(() => {
            if (c.$(':selected').empty()) {
                emit('cablegen:deselect');
            }
        }, 0);
    });
}

async function load({ cabling, deployment }) {
    setStatus('Rendering...');
    let result;
    try {
        const response = await fetch(`${window.CABLEGEN_BASE || ''}/api/render`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cabling_descriptor: cabling, deployment_descriptor: deployment }),
        });
        result = await response.json();
    } catch (e) {
        result = { success: false, error: `Request failed: ${e.message}` };
    }
    if (!result.success) {
        setStatus(result.error, true);
        emit('cablegen:error', { error: result.error });
        return { ok: false, error: result.error };
    }

    window.initVisualization(result.data);
    // initVisualization finishes asynchronously; wait for the graph, then lock it down.
    const started = Date.now();
    await new Promise((resolve) => {
        const timer = setInterval(() => {
            const c = cy();
            if ((c && c.nodes('[type="shelf"]').length) || Date.now() - started > 5000) {
                clearInterval(timer);
                resolve();
            }
        }, 50);
    });
    wireSelectionEvents();
    await layoutSettled();
    enableDragging();
    refreshToolbar();
    const c = cy();
    const summary = { hosts: c ? c.nodes('[type="shelf"]').length : 0, connections: c ? c.edges().length : 0 };
    setStatus(`${summary.hosts} hosts, ${summary.connections} connections`);
    emit('cablegen:loaded', summary);
    return { ok: true, ...summary };
}

/** Resolve once node positions stop changing (the layout finishes a little after the graph appears). */
async function layoutSettled(maxMs = 4000) {
    const c = cy();
    const signature = () => {
        let sum = 0;
        c.nodes().forEach((n) => { sum += n.position('x') * 31 + n.position('y'); });
        return Math.round(sum * 100);
    };
    const started = Date.now();
    let last = signature();
    let stableFor = 0;
    while (stableFor < 3 && Date.now() - started < maxMs) {
        await new Promise((resolve) => setTimeout(resolve, 150));
        const now = signature();
        stableFor = now === last ? stableFor + 1 : 0;
        last = now;
    }
}

/**
 * Nodes can be moved around to read the picture (nothing is saved or edited); trays and ports stay put.
 * The loaded positions are remembered so "Reset layout" can put everything back.
 */
function enableDragging() {
    const c = cy();
    if (!c) {
        return;
    }
    c.autoungrabify(false);
    window.commonModule?.applyDragRestrictions?.();
    const home = {};
    c.nodes().forEach((n) => {
        if (!n.isParent()) {
            home[n.id()] = { ...n.position() };
        }
    });
    c.scratch('_viewerHome', home);
}

function resetLayout() {
    const c = cy();
    const home = c && c.scratch('_viewerHome');
    if (!home) {
        return;
    }
    c.batch(() => {
        c.nodes().forEach((n) => {
            if (home[n.id()]) {
                n.position(home[n.id()]);
            }
        });
    });
    c.animate({ fit: { eles: c.elements(':visible'), padding: 40 }, duration: 200 });
}

function resolve(ref) {
    const c = cy();
    return c ? resolveElementId(c, ref) : null;
}

function select(ref) {
    const c = cy();
    const id = resolve(ref);
    const ele = id && c.getElementById(id);
    if (!ele || ele.empty()) {
        return false;
    }
    c.elements().unselect();
    ele.select();
    // Same popup a click would open.
    const position = ele.isEdge() ? ele.midpoint() : ele.position();
    const rendered = { x: position.x * c.zoom() + c.pan().x, y: position.y * c.zoom() + c.pan().y };
    if (ele.isEdge()) {
        window.showConnectionInfo?.(ele, rendered);
    } else {
        window.showNodeInfo?.(ele, rendered);
    }
    return true;
}

function clearSelection() {
    window.clearAllSelections?.();
}

function focus(ref) {
    const c = cy();
    const id = resolve(ref);
    const ele = id && c.getElementById(id);
    if (!ele || ele.empty()) {
        return false;
    }
    c.animate({ fit: { eles: ele, padding: 120 }, duration: 250 });
    return true;
}

initToolbar({ onGroup: (detail) => emit('cablegen:group', detail) });
document.getElementById('vtLayout')?.addEventListener('click', resetLayout);

/** Highlight the hosts sharing `level` of hierarchy with a host, by host id or hostname (0 = just the host, 1 = its group, 2 = the group above...). */
function highlightGroup(host, level = 1) {
    const shelf = resolveHost(cy(), host);
    return shelf ? setGroup(shelf.id(), level) : false;
}

window.CableGenViewer = { load, select, clearSelection, focus, highlightGroup, resolve };

// ----- standalone controls (hidden when embedded) -----
const readFile = (input) => new Promise((resolve, reject) => {
    const file = input.files && input.files[0];
    if (!file) {
        resolve(null);
        return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
});

document.getElementById('viewerRenderBtn')?.addEventListener('click', async () => {
    const cabling = await readFile(document.getElementById('viewerCablingFile'));
    const deployment = await readFile(document.getElementById('viewerDeploymentFile'));
    if (!cabling || !deployment) {
        setStatus('Both descriptors are required.', true);
        return;
    }
    await load({ cabling, deployment });
});

// ----- embedding: files arrive by value via postMessage -----
window.addEventListener('message', (event) => {
    if (event.source !== window.parent) {
        return;
    }
    const msg = event.data || {};
    if (msg.type === 'cablegen:load') {
        load({ cabling: msg.cabling, deployment: msg.deployment });
    } else if (msg.type === 'cablegen:select') {
        select(msg.id);
    } else if (msg.type === 'cablegen:highlightGroup') {
        highlightGroup(msg.id, msg.level);
    } else if (msg.type === 'cablegen:clearSelection') {
        clearSelection();
    } else if (msg.type === 'cablegen:focus') {
        focus(msg.id);
    }
});

emit('cablegen:ready');
