/**
 * Top-left toolbar of the read-only viewer: fold / unfold, fit, and the connection filter
 * (Location and Hierarchy tabs). Reuses the editor's collapse/expand and location-level logic.
 */
import {
    LOCATION_LEVELS, NO_TEMPLATE, emptyFilter, isFilterActive, edgeMatchesFilter, logicalGroups,
} from './utils/viewer-filter.js';
import { maxLevel, groupAtLevel, inGroup, clampLevel, levelLabel, ROOT_LABEL } from './utils/viewer-hierarchy.js';

let filter = emptyFilter();
let timer = null;
let wiredCy = null;
let anchorId = null;   // the selected host the group is relative to
let groupLevel = 0;    // 0 = just the host; 1 = its own group; 2 = the group above; ...
let onGroupChange = () => {};
let initialised = false;

const $ = (id) => document.getElementById(id);
const cy = () => window.cy || null;
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const mode = () => (window.commonModule && window.commonModule.state && window.commonModule.state.mode) || 'location';

/**
 * The groups a host sits in, outermost first, without the root and without the host itself.
 * Location mode keeps them on the host (from the cabling descriptor); hierarchy mode reads them off the
 * graph's compound nodes.
 */
function logicalPathOf(shelf) {
    if (!shelf || !shelf.length) {
        return [];
    }
    if (mode() !== 'hierarchy') {
        return shelf.data('logical_path') || [];
    }
    const names = [];
    for (let node = shelf.parent(); node && node.length; node = node.parent()) {
        names.unshift(node.data('child_name') || node.data('label') || node.id());
    }
    return names.slice(1); // the first is the root graph
}

// A host's name: its hostname, or (before hostnames are known) where it sits in the hierarchy.
const hostName = (shelf) => shelf.data('hostname')
    || [...logicalPathOf(shelf), shelf.data('child_name')].filter(Boolean).join(' / ')
    || shelf.data('label') || shelf.id();

function shelfOf(port) {
    return port && port.length ? window.commonModule.getParentShelfNode(port) : null;
}

function describeEdge(edge) {
    const { sourceNode, targetNode } = window.commonModule.getOriginalEdgeEndpoints(edge);
    const src = shelfOf(sourceNode);
    const dst = shelfOf(targetNode);
    const original = edge.data('isRerouted') && edge.data('originalEdgeId') ? cy().getElementById(edge.data('originalEdgeId')) : edge;
    const source = original.length ? original : edge;
    return {
        // racking levels only mean something in the location view
        level: mode() === 'hierarchy' ? null : window.locationModule.getConnectionHierarchyLevel(src, dst),
        srcHost: src ? src.id() : null,
        dstHost: dst ? dst.id() : null,
        template: source.data('template_name') || source.data('containerTemplate') || null,
        srcPath: logicalPathOf(src),
        dstPath: logicalPathOf(dst),
    };
}

/** Show/hide every edge (including the temporary rerouted ones) according to the filter. */
export function applyFilter() {
    const c = cy();
    if (!c || !window.commonModule || !window.locationModule) {
        return;
    }
    let shown = 0;
    let total = 0;
    // While nodes are collapsed an original edge is hidden and stands in as a rerouted copy: leave it alone.
    const replacedByReroute = new Set();
    c.edges().forEach((edge) => {
        if (edge.data('isRerouted') && edge.data('originalEdgeId')) {
            replacedByReroute.add(edge.data('originalEdgeId'));
        }
    });
    c.batch(() => {
        c.edges().forEach((edge) => {
            const visible = edgeMatchesFilter(describeEdge(edge), filter);
            if (replacedByReroute.has(edge.id())) {
                // keep hidden
            } else if (visible) {
                edge.show();
            } else {
                edge.hide();
            }
            if (!edge.data('isRerouted')) {
                total += 1;
                shown += visible ? 1 : 0;
            }
        });
    });
    const summary = $('vtFilterSummary');
    if (summary) {
        summary.textContent = `${shown} of ${total} connections shown`;
    }
    $('vtFilterBtn')?.classList.toggle('active', isFilterActive(filter));
    const badge = $('vtFilterBadge');
    if (badge) {
        badge.style.display = isFilterActive(filter) ? 'inline-block' : 'none';
    }
}

function scheduleApply() {
    clearTimeout(timer);
    timer = setTimeout(() => { applyFilter(); applyGroup(); }, 120);
}

const anchorShelf = () => (anchorId && cy() ? cy().getElementById(anchorId) : null);
const pathOf = logicalPathOf;

/** Highlight the hosts (and the connections between them) that share the anchor's group at the current level. */
export function applyGroup() {
    const c = cy();
    if (!c) {
        return;
    }
    c.elements('.vt-group, .vt-group-edge').removeClass('vt-group vt-group-edge');
    const anchor = anchorShelf();
    const group = anchor ? groupAtLevel(pathOf(anchor), groupLevel) : null;
    const members = [];
    if (group) {
        c.nodes('[type="shelf"]').forEach((shelf) => {
            if (inGroup(pathOf(shelf), group)) {
                shelf.addClass('vt-group');
                members.push(shelf.id());
            }
        });
        if (group.length > 0) { // at the root every connection is inside the group: nothing to single out
            c.edges().forEach((edge) => {
                const info = describeEdge(edge);
                if (inGroup(info.srcPath, group) && inGroup(info.dstPath, group)) {
                    edge.addClass('vt-group-edge');
                }
            });
        }
    }
    const path = pathOf(anchor);
    const label = $('vtGroupLabel');
    if (label) {
        const host = anchor && anchor.length ? hostName(anchor) : '';
        label.textContent = anchor && anchor.length ? levelLabel(path, groupLevel, host) : 'Select a host';
        label.title = group ? `${members.length} hosts in ${group.length ? group.join(' / ') : ROOT_LABEL}` : '';
    }
    const haveAnchor = anchor && anchor.length;
    $('vtUp').disabled = !haveAnchor || nextLevel(anchor, 1) === null;
    $('vtDown').disabled = !haveAnchor || nextLevel(anchor, -1) === null;
    onGroupChange({ anchor: anchor && anchor.length ? anchor.id() : null, level: groupLevel, group: group ? (group.length ? group.join(' / ') : ROOT_LABEL) : null, hosts: members });
}

/** Choose the host the group is relative to (clamped to its depth) and optionally a level. */
export function setGroup(hostId, level = groupLevel) {
    const c = cy();
    const shelf = c && hostId != null ? c.getElementById(String(hostId)) : null;
    if (!shelf || shelf.empty() || shelf.data('type') !== 'shelf') {
        return false;
    }
    anchorId = shelf.id();
    groupLevel = clampLevel(pathOf(shelf), level);
    applyGroup();
    return true;
}

function clearGroup() {
    anchorId = null;
    groupLevel = 0;
    applyGroup();
}

/** How many hosts share the anchor's group at `level` (1 for the host itself). */
function memberCount(anchor, level) {
    const group = groupAtLevel(pathOf(anchor), level);
    if (!group) {
        return 1;
    }
    return cy().nodes('[type="shelf"]').filter((shelf) => inGroup(pathOf(shelf), group)).length;
}

/** The next level in `delta` direction whose group differs in size, so every step changes what is highlighted. */
function nextLevel(anchor, delta) {
    const top = maxLevel(pathOf(anchor));
    const current = memberCount(anchor, groupLevel);
    for (let level = groupLevel + delta; level >= 0 && level <= top; level += delta) {
        if (memberCount(anchor, level) !== current) {
            return level;
        }
    }
    return null;
}

function stepGroup(delta) {
    const anchor = anchorShelf();
    const next = anchor && anchor.length ? nextLevel(anchor, delta) : null;
    if (next !== null) {
        groupLevel = next;
        applyGroup();
    }
}

/** The shelf a selected element belongs to (a host, or a tray/port inside one). */
function shelfFor(ele) {
    const type = ele.data('type');
    if (type === 'shelf') {
        return ele;
    }
    if (type === 'tray') {
        return ele.parent();
    }
    return type === 'port' ? ele.parent().parent() : null;
}

function renderPanel() {
    const c = cy();
    if (!c) {
        return;
    }
    const shelves = c.nodes('[type="shelf"]').sort((a, b) => (a.data('host_index') ?? 0) - (b.data('host_index') ?? 0));
    // name -> { n: cables, depth: deepest level it is declared at }; listed root first, in hierarchy order
    const templateCounts = new Map();
    c.edges().filter((e) => !e.data('isRerouted')).forEach((e) => {
        const name = e.data('template_name') || NO_TEMPLATE;
        const depth = e.data('depth') ?? Infinity;   // cables with no template sort last
        const t = templateCounts.get(name) || { n: 0, depth };
        t.n += 1;
        t.depth = Math.max(t.depth, depth);
        templateCounts.set(name, t);
    });
    const orderedTemplates = [...templateCounts.entries()].sort((a, b) => (a[1].depth - b[1].depth) || a[0].localeCompare(b[0]));
    const groups = logicalGroups(shelves.map((s) => logicalPathOf(s)));
    const hostSelect = (id) => `
        <div class="vt-group">Touching host</div>
        <select id="${id}">
            <option value="">All hosts</option>
            ${shelves.map((s) => `<option value="${escapeHtml(s.id())}" ${filter.host === s.id() ? 'selected' : ''}>${escapeHtml(hostName(s))}</option>`).join('')}
        </select>`;

    $('vtLocationPane').innerHTML = `
        <div class="vt-group">Connection level</div>
        ${LOCATION_LEVELS.map((l) => `<label class="vt-row"><input type="checkbox" data-level="${l.key}" ${filter.levels.has(l.key) ? 'checked' : ''}> ${l.label}</label>`).join('')}
        ${hostSelect('vtHostSelect')}`;

    $('vtHierarchyPane').innerHTML = `
        <div class="vt-group">Template</div>
        ${orderedTemplates.map(([name, { n }]) => `<label class="vt-row"><input type="checkbox" data-template="${escapeHtml(name)}" ${filter.templatesOff.has(name) ? '' : 'checked'}> ${escapeHtml(name)} <span class="vt-count">${n}</span></label>`).join('') || '<div class="vt-empty">No templates</div>'}
        <div class="vt-group">Touching logical group</div>
        <select id="vtGroupSelect">
            <option value="">All groups</option>
            ${groups.map((g) => `<option value="${escapeHtml(g)}" ${filter.group === g ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('')}
        </select>`;

    $('vtLocationPane').querySelectorAll('[data-level]').forEach((box) => box.addEventListener('change', () => {
        box.checked ? filter.levels.add(box.dataset.level) : filter.levels.delete(box.dataset.level);
        applyFilter();
    }));
    $('vtHostSelect').addEventListener('change', (e) => { filter.host = e.target.value; applyFilter(); });
    $('vtHierarchyPane').querySelectorAll('[data-template]').forEach((box) => box.addEventListener('change', () => {
        box.checked ? filter.templatesOff.delete(box.dataset.template) : filter.templatesOff.add(box.dataset.template);
        applyFilter();
    }));
    $('vtGroupSelect').addEventListener('change', (e) => { filter.group = e.target.value; applyFilter(); });
}

function showTab(name) {
    // The racking levels belong to the location view; the hierarchy view only has the hierarchy tab.
    name = mode() === 'hierarchy' ? 'hierarchy' : name;
    $('vtTabLocation').style.display = mode() === 'hierarchy' ? 'none' : '';
    $('vtLocationPane').style.display = name === 'location' ? 'block' : 'none';
    $('vtHierarchyPane').style.display = name === 'hierarchy' ? 'block' : 'none';
    $('vtTabLocation').classList.toggle('selected', name === 'location');
    $('vtTabHierarchy').classList.toggle('selected', name === 'hierarchy');
}

/** Call after a (re)load: rebuild the option lists and keep filtering across collapse/expand. */
export function refreshToolbar({ keepFilter = false } = {}) {
    const c = cy();
    if (!c) {
        return;
    }
    if (!keepFilter) {
        filter = emptyFilter();
    }
    renderPanel();
    showTab('location');
    applyFilter();
    // Only worth showing once there are hosts to look at.
    $('viewerToolbar').style.display = c.nodes('[type="shelf"]').length ? 'flex' : 'none';
    // Shelves appearing later (a file loaded, a host added) refresh the lists but keep what is filtered.
    if (c._vtRefreshWired !== true) {
        c._vtRefreshWired = true;
        let pending = null;
        c.on('add remove', 'node[type="shelf"]', () => {
            clearTimeout(pending);
            pending = setTimeout(() => refreshToolbar({ keepFilter: true }), 300);
        });
    }
    if (wiredCy !== c) {
        wiredCy = c;
        // Collapsing/expanding creates and removes rerouted edges; filter them too.
        c.on('add remove', 'edge', scheduleApply);
        // Selecting a host (or a tray/port in it) makes it the anchor of the group highlight.
        c.on('select', (evt) => {
            const shelf = evt.target.isNode() ? shelfFor(evt.target) : null;
            if (shelf && shelf.length) {
                setGroup(shelf.id(), groupLevel);
            } else if (evt.target.isEdge()) {
                clearGroup(); // a connection is not a host: nothing to take a group from
            }
        });
        c.on('unselect', () => {
            setTimeout(() => { if (c.$(':selected').empty()) { clearGroup(); } }, 0);
        });
        c.style()
            .selector('node.vt-group').style({ 'overlay-color': '#ff9800', 'overlay-opacity': 0.28, 'overlay-padding': 8, 'border-color': '#ff9800', 'border-width': 4 })
            .selector('edge.vt-group-edge').style({ width: 4, 'z-index': 900 })
            .update();
    }
    clearGroup();
}

/** The visualization switched between location and hierarchy: start the filter afresh for the new view. */
export function toolbarModeChanged() {
    if (cy()) {
        clearGroup();
        refreshToolbar();
    }
}

export function initToolbar({ onGroup } = {}) {
    if (onGroup) {
        onGroupChange = onGroup;
    }
    if (initialised || !$('viewerToolbar')) {
        return; // the page and the viewer app both ask; wire the buttons once
    }
    initialised = true;
    $('vtUp').addEventListener('click', () => stepGroup(1));
    $('vtDown').addEventListener('click', () => stepGroup(-1));
    $('vtCollapse').addEventListener('click', () => { window.collapseOneLevel?.(); scheduleApply(); });
    $('vtExpand').addEventListener('click', () => { window.expandOneLevel?.(); scheduleApply(); });
    $('vtFit').addEventListener('click', () => cy()?.animate({ fit: { eles: cy().elements(':visible'), padding: 40 }, duration: 200 }));
    $('vtFilterBtn').addEventListener('click', () => {
        const panel = $('vtFilterPanel');
        panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
    });
    $('vtTabLocation').addEventListener('click', () => showTab('location'));
    $('vtTabHierarchy').addEventListener('click', () => showTab('hierarchy'));
    $('vtReset').addEventListener('click', () => { filter = emptyFilter(); renderPanel(); applyFilter(); });
    showTab('location');
}
