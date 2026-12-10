import { createHeadlessCy } from '../cytoscape-test-helper.js';
import { CommonModule } from '../../static/js/modules/common.js';
import { UIDisplayModule } from '../../static/js/modules/ui-display.js';
import { HierarchyModule } from '../../static/js/modules/hierarchy.js';

// Real compound geometry: labels, unequal rectangles, nested groups, and hidden children.
describe('circular hierarchy layout', () => {
    let cy, state, common, hierarchy;
    beforeEach(() => {
        cy = createHeadlessCy([], { styleEnabled: true, style: [
            { selector: 'node', style: { shape: 'rectangle', width: 'data(w)', height: 'data(h)' } },
            { selector: ':parent', style: { padding: 20 } }
        ] });
        state = { cy, mode: 'hierarchy', ui: { collapsedGraphs: new Set() } };
        common = new CommonModule(state);
        hierarchy = new HierarchyModule(state, common);
    });
    afterEach(() => { cy.destroy(); delete window.hierarchyModule; });
    const add = (id, parent, type = 'graph', w = 80, h = 40) => ({ data: { id, label: id, parent, type, w, h } });
    function assertSeparated(nodes) {
        nodes.forEach((a, i) => nodes.slice(i + 1).forEach(b => {
            const x = a.boundingBox(), y = b.boundingBox();
            expect(x.x2 < y.x1 || y.x2 < x.x1 || x.y2 < y.y1 || y.y2 < x.y1).toBe(true);
        }));
    }
    test('unequal top-level siblings have equal radii and do not overlap', () => {
        cy.add(Array.from({ length: 7 }, (_, i) => add(`g${i}`, undefined, 'graph', 60 + i * 35, 40 + i * 20)));
        hierarchy.calculateLayout();
        const centers = cy.nodes().map(n => n.position());
        const center = centers.reduce((a, p) => ({ x: a.x + p.x / centers.length, y: a.y + p.y / centers.length }), { x: 0, y: 0 });
        const radii = centers.map(p => Math.hypot(p.x - center.x, p.y - center.y));
        radii.forEach(r => expect(r).toBeCloseTo(radii[0]));
        assertSeparated(cy.nodes().toArray());
        const before = cy.nodes().map(n => ({ ...n.position() }));
        hierarchy.calculateLayout();
        cy.nodes().forEach((n, i) => {
            expect(n.position('x')).toBeCloseTo(before[i].x);
            expect(n.position('y')).toBeCloseTo(before[i].y);
        });
    });
    test('nested graphs and shelves share one ring, preserving their contents', () => {
        cy.add([add('root'), add('a', 'root'), add('b', 'root'), add('s', 'root', 'shelf'),
            add('a1', 'a', 'shelf'), add('a2', 'a', 'shelf'), add('b1', 'b', 'shelf')]);
        hierarchy.calculateLayout();
        assertSeparated(cy.$id('root').children().toArray());
        assertSeparated(cy.$id('a').children().toArray());
        const positions = cy.nodes().map(n => ({ ...n.position() }));
        hierarchy.calculateLayout();
        cy.nodes().forEach((n, i) => {
            expect(n.position('x')).toBeCloseTo(positions[i].x);
            expect(n.position('y')).toBeCloseTo(positions[i].y);
        });
    });
    test('collapsed subtrees are not rearranged and hidden siblings take no space', () => {
        cy.add([add('root'), add('a', 'root'), add('b', 'root'), add('hidden', 'root'), add('child', 'a', 'shelf')]);
        state.ui.collapsedGraphs.add('a');
        cy.$id('child').hide();
        cy.$id('hidden').hide();
        const arrange = jest.spyOn(common, 'arrangeTraysAndPorts');
        hierarchy.calculateLayout();
        expect(arrange).not.toHaveBeenCalled();
        expect(cy.$id('a').position('y')).toBeCloseTo(cy.$id('b').position('y'));
        assertSeparated([cy.$id('a'), cy.$id('b')]);
    });
    test('empty and single-root layouts remain finite', () => {
        expect(() => hierarchy.calculateLayout()).not.toThrow();
        cy.add(add('only'));
        hierarchy.calculateLayout();
        expect(cy.$id('only').position()).toEqual({ x: 200, y: 200 });
    });
    test('reset after collapse uses current sizes rather than saved expanded positions', () => {
        jest.useFakeTimers();
        cy.add([add('root'), ...[0, 1, 2, 3].flatMap(i => [
            add(`pod${i}`, 'root'),
            add(`node${i}`, `pod${i}`, 'shelf', 1000, 600)
        ])]);
        state.layout = { hierarchy: new Map() };
        const ui = new UIDisplayModule(state, common, null, hierarchy, { show: jest.fn() });
        jest.spyOn(common, 'recalculateAllEdgeRouting').mockImplementation(() => {});
        jest.spyOn(common, 'forceApplyCurveStyles').mockImplementation(() => {});
        jest.spyOn(common, 'applyDragRestrictions').mockImplementation(() => {});
        hierarchy.calculateLayout();
        ui.saveDefaultLayout();
        const expandedWidth = cy.$id('root').boundingBox().w;
        for (let i = 0; i < 4; i++) {
            state.ui.collapsedGraphs.add(`pod${i}`);
            cy.$id(`node${i}`).hide();
        }
        hierarchy.calculateLayout();
        const collapsedWidth = cy.$id('root').boundingBox().w;
        expect(collapsedWidth).toBeLessThan(expandedWidth / 2);
        ui.resetLayout();
        expect(cy.$id('root').boundingBox().w).toBeCloseTo(collapsedWidth);
        assertSeparated(cy.$id('root').children().toArray());
        jest.runOnlyPendingTimers();
        jest.useRealTimers();
    });
    test('collapse refresh recalculates hierarchy but leaves location layout alone', () => {
        jest.useFakeTimers();
        window.hierarchyModule = { calculateLayout: jest.fn() };
        common.expandCollapse._scheduleLayoutRefresh();
        jest.runOnlyPendingTimers();
        expect(window.hierarchyModule.calculateLayout).toHaveBeenCalledTimes(1);
        state.mode = 'location';
        common.expandCollapse._scheduleLayoutRefresh();
        jest.runOnlyPendingTimers();
        expect(window.hierarchyModule.calculateLayout).toHaveBeenCalledTimes(1);
        jest.useRealTimers();
    });
});
