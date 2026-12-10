import { createHeadlessCy } from '../cytoscape-test-helper.js';
import { CommonModule } from '../../static/js/modules/common.js';

describe('parallel edge lookup', () => {
    let cy, common;
    beforeEach(() => {
        cy = createHeadlessCy([
            ...['a', 'b', 'c'].map(id => ({ data: { id } })),
            { data: { id: 'ab', source: 'a', target: 'b' } },
            { data: { id: 'ba', source: 'b', target: 'a' } },
            { data: { id: 'ac', source: 'a', target: 'c' } },
            { data: { id: 'aa', source: 'a', target: 'a' } }
        ]);
        common = new CommonModule({ cy });
    });
    afterEach(() => cy.destroy());
    test('preserves directed endpoint matching and self-loop counts', () => {
        expect(common.getParallelEdgeCount(cy.$id('ab'))).toBe(1);
        expect(common.getParallelEdgeCount(cy.$id('aa'))).toBe(1);
        cy.add({ data: { id: 'ab2', source: 'a', target: 'b' } });
        expect(common.getParallelEdgeCount(cy.$id('ab'))).toBe(2);
        expect(common.getParallelEdgeCount(cy.$id('ba'))).toBe(1);
    });
    test('reflects added, removed, and rerouted edges without stale cached counts', () => {
        cy.add({ data: { id: 'rerouted', source: 'a', target: 'b', isRerouted: true } });
        expect(common.isSoleConnection(cy.$id('ab'))).toBe(false);
        cy.$id('rerouted').move({ target: 'c' });
        expect(common.isSoleConnection(cy.$id('ab'))).toBe(true);
        expect(common.isSoleConnection(cy.$id('ac'))).toBe(false);
        cy.$id('rerouted').remove();
        expect(common.isSoleConnection(cy.$id('ac'))).toBe(true);
    });
    test('does not enumerate every edge in the graph', () => {
        const edges = jest.spyOn(cy, 'edges');
        expect(common.getParallelEdgeCount(cy.$id('ab'))).toBe(1);
        expect(edges).not.toHaveBeenCalled();
    });
});
