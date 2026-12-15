/**
 * Hierarchy-aware grouping for the read-only viewer (pure logic).
 *
 * A host's `path` is its logical path from the cabling descriptor, outermost group first,
 * e.g. ['pod_1', 'mesh_2']. Levels count upward from the host:
 *   level 0 = the host itself, level 1 = its own group (['pod_1','mesh_2']), level 2 = ['pod_1'], ...
 * and the last level is the root: every host (the empty path prefix).
 */

export const ROOT_LABEL = 'All hosts';

export function maxLevel(path) {
    return Array.isArray(path) ? path.length + 1 : 0;
}

/** The group (path prefix) containing a host at `level`: [] is the root (everyone), null is the host itself / out of range. */
export function groupAtLevel(path, level) {
    if (!Array.isArray(path) || level < 1 || level > path.length + 1) {
        return null;
    }
    return path.slice(0, Math.max(0, path.length - (level - 1)));
}

export function inGroup(path, group) {
    return Array.isArray(group) && Array.isArray(path) && group.every((part, i) => path[i] === part);
}

export function clampLevel(path, level) {
    return Math.max(0, Math.min(level, maxLevel(path)));
}

/** "pod_1 / mesh_2" for a group, or the host's own label at level 0. */
export function levelLabel(path, level, hostLabel) {
    const group = groupAtLevel(path, level);
    if (!group) {
        return hostLabel;
    }
    return group.length === 0 ? ROOT_LABEL : group.join(' / ');
}
