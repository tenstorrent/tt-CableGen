import { deleteMultipleSelected, resolveReroutedEdges } from '../../static/js/utils/node-management.js';
import { createHeadlessCy } from '../cytoscape-test-helper.js';

/**
 * Two collapsed graph instances g1/g2 hold ports p1/p2. The real edge "e" between the
 * ports is hidden; the connection the user sees is the rerouted stand-in "r" between
 * the collapsed groups (what ExpandCollapseModule creates).
 */
function collapsedPair({ templateName = null } = {}) {
    const cy = createHeadlessCy([
        { group: 'nodes', data: { id: 'g1', type: 'graph', template_name: 'T' } },
        { group: 'nodes', data: { id: 'g2', type: 'graph', template_name: 'T' } },
        { group: 'nodes', data: { id: 'p1', type: 'port', parent: 'g1' } },
        { group: 'nodes', data: { id: 'p2', type: 'port', parent: 'g2' } },
        { group: 'edges', data: { id: 'e', source: 'p1', target: 'p2', template_name: templateName } },
        {
            group: 'edges',
            data: { id: 'r', source: 'g1', target: 'g2', isRerouted: true, originalEdgeId: 'e', template_name: templateName }
        }
    ]);
    const state = {
        cy,
        mode: 'hierarchy',
        data: { initialMode: 'hierarchy' },
        editing: { selectedNode: null, selectedConnection: null, selectedFirstPort: null },
        ui: { edgeRerouting: new Map([['g1', { originalEdges: cy.collection('#e') }]]) }
    };
    return { cy, state };
}

describe('resolveReroutedEdges', () => {
    test('maps a rerouted edge to its original and keeps plain edges', () => {
        const { cy } = collapsedPair();
        const resolved = resolveReroutedEdges(cy, cy.collection('#r, #e'));
        expect(resolved.map(e => e.id())).toEqual(['e']); // de-duplicated
    });

    test('keeps a rerouted edge whose original is gone, so it can still be removed', () => {
        const { cy } = collapsedPair();
        cy.getElementById('e').remove();
        expect(resolveReroutedEdges(cy, cy.collection('#r')).map(e => e.id())).toEqual(['r']);
    });
});

describe('deleting a connection between collapsed groups', () => {
    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation(() => {});
        jest.spyOn(console, 'warn').mockImplementation(() => {});
    });
    afterEach(() => jest.restoreAllMocks());

    test('removes the real hidden edge and its rerouted stand-in', () => {
        const { cy, state } = collapsedPair();
        cy.getElementById('r').select();
        deleteMultipleSelected(state);
        expect(cy.edges().length).toBe(0);
    });

    test('also works when the stand-in is only the tracked single selection', () => {
        const { cy, state } = collapsedPair();
        state.editing.selectedConnection = cy.getElementById('r');
        deleteMultipleSelected(state);
        expect(cy.edges().length).toBe(0);
    });

    test('drops the deleted edge from the saved collapse state', () => {
        const { cy, state } = collapsedPair();
        cy.getElementById('r').select();
        deleteMultipleSelected(state);
        expect(state.ui.edgeRerouting.get('g1').originalEdges.length).toBe(0);
    });

    test('a template-level connection is resolved to its real ports, not the collapsed groups', () => {
        const { cy, state } = collapsedPair({ templateName: 'T' });
        const hierarchyModule = { extractPortPattern: jest.fn(() => null) };
        cy.getElementById('r').select();
        deleteMultipleSelected(state, hierarchyModule);
        const portsUsed = hierarchyModule.extractPortPattern.mock.calls.map(([port]) => port.id());
        expect(portsUsed).toEqual(['p1', 'p2']);
        expect(cy.getElementById('e').length).toBe(0);
        expect(cy.getElementById('r').length).toBe(0);
    });

    test('location mode: a connection between two collapsed racks is deleted too', () => {
        const cy = createHeadlessCy([
            { group: 'nodes', data: { id: 'rack1', type: 'rack' } },
            { group: 'nodes', data: { id: 'rack2', type: 'rack' } },
            { group: 'nodes', data: { id: 'p1', type: 'port', parent: 'rack1' } },
            { group: 'nodes', data: { id: 'p2', type: 'port', parent: 'rack2' } },
            { group: 'edges', data: { id: 'e', source: 'p1', target: 'p2' } },
            { group: 'edges', data: { id: 'r', source: 'rack1', target: 'rack2', isRerouted: true, originalEdgeId: 'e' } }
        ]);
        const state = {
            cy,
            mode: 'location',
            data: { initialMode: null },
            editing: { selectedNode: null, selectedConnection: null, selectedFirstPort: null },
            ui: { edgeRerouting: new Map([['rack1', { originalEdges: cy.collection('#e') }]]) }
        };
        cy.getElementById('r').select();
        deleteMultipleSelected(state);
        expect(cy.edges().length).toBe(0);
        expect(state.ui.edgeRerouting.get('rack1').originalEdges.length).toBe(0);
    });

    test('an unrelated rerouted stand-in is left alone', () => {
        const { cy, state } = collapsedPair();
        cy.add([
            { group: 'edges', data: { id: 'e2', source: 'p1', target: 'p2' } },
            { group: 'edges', data: { id: 'r2', source: 'g1', target: 'g2', isRerouted: true, originalEdgeId: 'e2' } }
        ]);
        cy.getElementById('r').select();
        deleteMultipleSelected(state);
        expect(cy.edges().map(e => e.id()).sort()).toEqual(['e2', 'r2']);
    });
});
