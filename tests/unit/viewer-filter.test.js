import { LOCATION_LEVELS, NO_TEMPLATE, emptyFilter, isFilterActive, edgeMatchesFilter, logicalGroups, groupPrefix } from '../../static/js/utils/viewer-filter.js';

const edge = (over = {}) => ({
    level: 'same_rack', srcHost: '0', dstHost: '1', template: 'mesh', srcPath: ['pod_1', 'mesh_1'], dstPath: ['pod_1', 'mesh_2'], ...over,
});

describe('viewer connection filter', () => {
    test('a connection with no racking level (hierarchy view) is not hidden by the level checkboxes', () => {
        const f = emptyFilter();
        f.levels.clear();
        expect(edgeMatchesFilter(edge({ level: null }), f)).toBe(true);
        expect(edgeMatchesFilter(edge({ level: 'same_rack' }), f)).toBe(false);
    });
    test('the empty filter shows everything and is inactive', () => {
        const f = emptyFilter();
        expect(isFilterActive(f)).toBe(false);
        LOCATION_LEVELS.forEach((l) => expect(edgeMatchesFilter(edge({ level: l.key }), f)).toBe(true));
    });

    test('location levels can be switched off one by one', () => {
        const f = emptyFilter();
        f.levels.delete('same_host_id');
        expect(isFilterActive(f)).toBe(true);
        expect(edgeMatchesFilter(edge({ level: 'same_host_id' }), f)).toBe(false);
        expect(edgeMatchesFilter(edge({ level: 'same_rack' }), f)).toBe(true);
    });

    test('host filter keeps connections touching either end', () => {
        const f = emptyFilter();
        f.host = '1';
        expect(edgeMatchesFilter(edge(), f)).toBe(true);
        expect(edgeMatchesFilter(edge({ srcHost: '1', dstHost: '9' }), f)).toBe(true);
        expect(edgeMatchesFilter(edge({ srcHost: '3', dstHost: '9' }), f)).toBe(false);
    });

    test('templates are switched off by name, including the no-template bucket', () => {
        const f = emptyFilter();
        f.templatesOff.add('mesh');
        f.templatesOff.add(NO_TEMPLATE);
        expect(edgeMatchesFilter(edge({ template: 'mesh' }), f)).toBe(false);
        expect(edgeMatchesFilter(edge({ template: null }), f)).toBe(false);
        expect(edgeMatchesFilter(edge({ template: 'pod' }), f)).toBe(true);
    });

    test('group filter matches a path prefix at either end, not a partial name', () => {
        const f = emptyFilter();
        f.group = 'pod_1 / mesh_2';
        expect(edgeMatchesFilter(edge(), f)).toBe(true); // dst is in pod_1/mesh_2
        expect(edgeMatchesFilter(edge({ dstPath: ['pod_1', 'mesh_3'] }), f)).toBe(false);
        f.group = 'pod_1';
        expect(edgeMatchesFilter(edge({ srcPath: ['pod_10'], dstPath: ['pod_11'] }), f)).toBe(false);
        expect(edgeMatchesFilter(edge({ srcPath: [], dstPath: [] }), f)).toBe(false);
    });

    test('filters combine', () => {
        const f = emptyFilter();
        f.levels.delete('same_rack');
        f.host = '0';
        expect(edgeMatchesFilter(edge({ level: 'same_rack' }), f)).toBe(false);
        expect(edgeMatchesFilter(edge({ level: 'same_aisle' }), f)).toBe(true);
        expect(edgeMatchesFilter(edge({ level: 'same_aisle', srcHost: '5', dstHost: '6' }), f)).toBe(false);
    });

    test('logicalGroups lists every prefix once, naturally sorted', () => {
        expect(logicalGroups([['pod_2', 'mesh_1'], ['pod_10'], ['pod_2', 'mesh_1'], [], null])).toEqual(['pod_2', 'pod_2 / mesh_1', 'pod_10']);
        expect(groupPrefix('a / b')).toEqual(['a', 'b']);
        expect(groupPrefix('')).toEqual([]);
    });
});
