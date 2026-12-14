import { CommonModule } from '../../static/js/modules/common.js';
import { createHeadlessCy } from '../cytoscape-test-helper.js';

const port = (id, host, tray, p) => ({
    group: 'nodes',
    data: { id, type: 'port', host_index: host, host_id: host, tray, port: p }
});

function setup(edgeIds = { e1: 'x1', e2: 'x2' }, options = {}) {
    const cy = createHeadlessCy([
        port('a', 0, 1, 1), port('b', 1, 1, 1), port('c', 2, 1, 1), port('d', 3, 1, 1),
        { group: 'edges', data: { id: edgeIds.e1, source: 'a', target: 'b', color: 'red' }, classes: 'connection' },
        { group: 'edges', data: { id: edgeIds.e2, source: 'c', target: 'd' }, classes: 'connection other' }
    ], options);
    const state = { cy, ui: { edgeRerouting: new Map() }, editing: { selectedConnection: null } };
    const module = new CommonModule(state, {});
    module.applyCurveStylesToEdges = jest.fn(); // needs a renderer; asserted on below
    return { cy, state, module };
}

describe('reidentifyEdges', () => {
    test('renames edges to the sorted host-keyed port pair', () => {
        const { cy, module } = setup();
        expect(module.reidentifyEdges()).toBe(2);
        expect(cy.edges().map(e => e.id()).sort()).toEqual(['0:t1:p1~1:t1:p1', '2:t1:p1~3:t1:p1']);
    });

    test('keeps data, classes and endpoints', () => {
        const { cy, module } = setup();
        module.reidentifyEdges();
        const edge = cy.getElementById('0:t1:p1~1:t1:p1');
        expect(edge.data('color')).toBe('red');
        expect(edge.source().id()).toBe('a');
        expect(edge.target().id()).toBe('b');
        expect(cy.getElementById('2:t1:p1~3:t1:p1').hasClass('other')).toBe(true);
    });

    test('follows a host renumbering, including swaps between edges', () => {
        const { cy, module } = setup({ e1: '0:t1:p1~1:t1:p1', e2: '2:t1:p1~3:t1:p1' });
        expect(module.reidentifyEdges()).toBe(0);
        // renumber: hosts 0<->2 and 1<->3 swap, so each edge takes the other's old id
        cy.getElementById('a').data({ host_index: 2, host_id: 2 });
        cy.getElementById('b').data({ host_index: 3, host_id: 3 });
        cy.getElementById('c').data({ host_index: 0, host_id: 0 });
        cy.getElementById('d').data({ host_index: 1, host_id: 1 });
        expect(module.reidentifyEdges()).toBe(2);
        const edge = cy.getElementById('2:t1:p1~3:t1:p1');
        expect(edge.source().id()).toBe('a');
        expect(cy.edges().length).toBe(2);
    });

    test('preserves a hidden (filtered) edge and the selected connection', () => {
        // the style engine is needed for inline (bypass) styles such as filter-hidden edges
        const { cy, state, module } = setup({ e1: 'x1', e2: 'x2' }, { styleEnabled: true });
        cy.getElementById('x1').style('display', 'none');
        cy.getElementById('x2').select();
        state.editing.selectedConnection = cy.getElementById('x2');
        module.reidentifyEdges();
        expect(cy.getElementById('0:t1:p1~1:t1:p1').style('display')).toBe('none');
        expect(state.editing.selectedConnection.id()).toBe('2:t1:p1~3:t1:p1');
        expect(state.editing.selectedConnection.inside()).toBe(true);
        expect(state.editing.selectedConnection.selected()).toBe(true);
    });

    test('recomputes curve styles for the re-created edges only', () => {
        const { module } = setup();
        module.reidentifyEdges();
        const edges = module.applyCurveStylesToEdges.mock.calls[0][0];
        expect(edges.map(e => e.id()).sort()).toEqual(['0:t1:p1~1:t1:p1', '2:t1:p1~3:t1:p1']);
    });

    test('is skipped while a group is collapsed', () => {
        const { cy, state, module } = setup();
        state.ui.edgeRerouting.set('g', { originalEdges: [] });
        expect(module.reidentifyEdges()).toBe(0);
        expect(cy.edges().map(e => e.id()).sort()).toEqual(['x1', 'x2']);
        expect(module.applyCurveStylesToEdges).not.toHaveBeenCalled();
    });

    test('a repeated pair gets a suffix instead of a duplicate id', () => {
        const { cy, module } = setup();
        cy.add({ group: 'edges', data: { id: 'dup', source: 'b', target: 'a' } });
        module.reidentifyEdges();
        expect(cy.edges().map(e => e.id()).sort()).toEqual(['0:t1:p1~1:t1:p1', '0:t1:p1~1:t1:p1#2', '2:t1:p1~3:t1:p1']);
    });

    test('does nothing without a graph', () => {
        const module = new CommonModule({ cy: null, ui: { edgeRerouting: new Map() } }, {});
        expect(module.reidentifyEdges()).toBe(0);
    });
});
