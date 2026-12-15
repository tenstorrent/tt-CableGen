/**
 * Connection filter for the read-only viewer (pure logic, no DOM or Cytoscape).
 *
 * An edge is described by `info`:
 *   { level, srcHost, dstHost, template, srcPath, dstPath }
 * where `level` is the physical relationship of its two shelves (location filter) and
 * `template` / `srcPath` / `dstPath` come from the cabling descriptor (hierarchy filter).
 */

export const LOCATION_LEVELS = [
    { key: 'same_host_id', label: 'Same host' },
    { key: 'same_rack', label: 'Same rack' },
    { key: 'same_aisle', label: 'Same aisle' },
    { key: 'same_hall', label: 'Same hall' },
    { key: 'different_hall', label: 'Different hall' },
];

export const NO_TEMPLATE = '(no template)';

export function emptyFilter() {
    return {
        levels: new Set(LOCATION_LEVELS.map((l) => l.key)), // enabled location levels
        host: '',                                            // only connections touching this host id
        templatesOff: new Set(),                             // templates switched off
        group: '',                                           // only connections touching this logical group ("pod_1 / mesh_1")
    };
}

export function isFilterActive(filter) {
    return filter.levels.size !== LOCATION_LEVELS.length || filter.host !== '' || filter.templatesOff.size > 0 || filter.group !== '';
}

export function groupPrefix(group) {
    return group ? group.split(' / ') : [];
}

function pathStartsWith(path, prefix) {
    return prefix.length > 0 && Array.isArray(path) && prefix.every((part, i) => path[i] === part);
}

export function edgeMatchesFilter(info, filter) {
    if (info.level && !filter.levels.has(info.level)) { // the hierarchy view has no racking levels
        return false;
    }
    if (filter.host !== '' && info.srcHost !== filter.host && info.dstHost !== filter.host) {
        return false;
    }
    if (filter.templatesOff.has(info.template || NO_TEMPLATE)) {
        return false;
    }
    if (filter.group !== '') {
        const prefix = groupPrefix(filter.group);
        if (!pathStartsWith(info.srcPath, prefix) && !pathStartsWith(info.dstPath, prefix)) {
            return false;
        }
    }
    return true;
}

/** All "a", "a / b", ... prefixes of the shelves' logical paths, sorted. */
export function logicalGroups(paths) {
    const groups = new Set();
    paths.forEach((path) => {
        (path || []).forEach((_, i) => groups.add(path.slice(0, i + 1).join(' / ')));
    });
    return [...groups].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
