import { ROOT_LABEL, maxLevel, groupAtLevel, inGroup, clampLevel, levelLabel } from '../../static/js/utils/viewer-hierarchy.js';

const path = ['pod_1', 'mesh_2'];

describe('viewer hierarchy levels', () => {
    test('level 0 is the host, level 1 its own group, then outward', () => {
        expect(groupAtLevel(path, 0)).toBeNull();
        expect(groupAtLevel(path, 1)).toEqual(['pod_1', 'mesh_2']);
        expect(groupAtLevel(path, 2)).toEqual(['pod_1']);
        expect(groupAtLevel(path, 3)).toEqual([]); // the root: every host
        expect(groupAtLevel(path, 4)).toBeNull();
    });

    test('hosts without a logical path only have the root above them', () => {
        expect(maxLevel(undefined)).toBe(0);
        expect(maxLevel([])).toBe(1);
        expect(groupAtLevel([], 1)).toEqual([]);
        expect(groupAtLevel(undefined, 1)).toBeNull();
        expect(clampLevel([], 4)).toBe(1);
    });

    test('clampLevel stays within 0..depth', () => {
        expect(clampLevel(path, -1)).toBe(0);
        expect(clampLevel(path, 1)).toBe(1);
        expect(clampLevel(path, 9)).toBe(3);
        expect(clampLevel(['pod_9'], 9)).toBe(2);
    });

    test('inGroup matches whole path segments only', () => {
        expect(inGroup(['pod_1', 'mesh_2'], ['pod_1'])).toBe(true);
        expect(inGroup(['pod_1', 'mesh_3'], ['pod_1', 'mesh_2'])).toBe(false);
        expect(inGroup(['pod_10'], ['pod_1'])).toBe(false);
        expect(inGroup([], ['pod_1'])).toBe(false);
        expect(inGroup(['pod_1'], null)).toBe(false);
        expect(inGroup(['pod_1'], [])).toBe(true); // the root contains everyone
    });

    test('labels name the instance at the level', () => {
        expect(levelLabel(path, 0, 'host 3')).toBe('host 3');
        expect(levelLabel(path, 1, 'host 3')).toBe('pod_1 / mesh_2');
        expect(levelLabel(path, 2, 'host 3')).toBe('pod_1');
        expect(levelLabel(path, 3, 'host 3')).toBe(ROOT_LABEL);
    });
});
