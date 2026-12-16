import { VisualizerState } from '../../static/js/state/visualizer-state.js';
import { CommonModule } from '../../static/js/modules/common.js';
import { HierarchyModule } from '../../static/js/modules/hierarchy.js';
import { UIDisplayModule } from '../../static/js/modules/ui-display.js';
import { createHeadlessCy } from '../cytoscape-test-helper.js';

jest.mock('../../static/js/utils/cytoscape-utils.js', () => ({ verifyCytoscapeExtensions: jest.fn() }));

describe('shared visualization initialization', () => {
    let state, common, hierarchy, location, ui;
    beforeEach(() => {
        jest.useFakeTimers();
        document.body.innerHTML = '<div id="cyLoading"></div><div id="cy"></div>';
        state = new VisualizerState();
        common = new CommonModule(state);
        hierarchy = new HierarchyModule(state, common);
        location = { calculateLayout: jest.fn(), rebuildLocationViewFromCurrentGraph: jest.fn() };
        ui = new UIDisplayModule(state, common, location, hierarchy, { show: jest.fn() });
        globalThis.cytoscape = jest.fn(options => createHeadlessCy(options.elements, { styleEnabled: true }));
        window.setVisualizationMode = mode => { state.mode = mode; };
        for (const name of ['forceApplyCurveStyles', 'applyDragRestrictions', 'addCytoscapeEventHandlers', 'recalculateHostIndices']) {
            jest.spyOn(common, name).mockImplementation(() => {});
        }
        jest.spyOn(hierarchy, 'recalculateHostIndicesForTemplates').mockImplementation(() => {});
        jest.spyOn(hierarchy, 'calculateLayout');
        for (const name of ['updateDeleteButtonState', 'updateAddNodeButtonState']) {
            jest.spyOn(ui, name).mockImplementation(() => {});
        }
    });
    afterEach(() => {
        jest.clearAllTimers();
        state.cy?.destroy();
        jest.useRealTimers();
        delete globalThis.cytoscape;
        delete window.setVisualizationMode;
        delete window.cy;
        delete window.cytoscapeEventHandlersAdded;
        document.body.innerHTML = '';
    });
    test('first load and reimport both calculate hierarchy positions and template colors', () => {
        const input = { elements: [
            { data: { id: 'root', type: 'graph', label: 'Root', template_name: 'root' } },
            ...['a', 'b', 'c'].map(id => ({ data: { id, parent: 'root', type: 'graph', label: id, template_name: 'pod' } }))
        ] };
        ui.initVisualization(input);
        jest.runOnlyPendingTimers();
        const cy = state.cy;
        const positions = cy.nodes().map(n => ({ ...n.position() }));
        const color = cy.$id('a').data('templateColor');
        expect(color).toBeTruthy();
        expect(new Set(positions.map(p => `${p.x},${p.y}`)).size).toBeGreaterThan(1);
        ui.initVisualization(input);
        jest.runOnlyPendingTimers();
        expect(state.cy).toBe(cy);
        expect(globalThis.cytoscape).toHaveBeenCalledTimes(1);
        expect(hierarchy.calculateLayout).toHaveBeenCalledTimes(2);
        // Host ids are kept as the descriptor gave them: a deployment descriptor is ordered by them.
        expect(hierarchy.recalculateHostIndicesForTemplates).not.toHaveBeenCalled();
        expect(cy.$id('a').data('templateColor')).toBe(color);
        cy.nodes().forEach((n, i) => {
            expect(n.position('x')).toBeCloseTo(positions[i].x);
            expect(n.position('y')).toBeCloseTo(positions[i].y);
        });
        expect(common.forceApplyCurveStyles).toHaveBeenCalledTimes(2);
        expect(common.addCytoscapeEventHandlers).toHaveBeenCalledTimes(2);
    });
    test.each([false, true])('location rebuild still completes shared setup (reuse=%s)', reuse => {
        if (reuse) state.cy = createHeadlessCy([], { styleEnabled: true });
        ui.initVisualization({ elements: [{ data: { id: 's', type: 'shelf', label: 'Shelf', rack_num: 0 } }] });
        jest.runOnlyPendingTimers();
        expect(location.rebuildLocationViewFromCurrentGraph).toHaveBeenCalledTimes(1);
        expect(location.calculateLayout).not.toHaveBeenCalled();
        expect(common.addCytoscapeEventHandlers).toHaveBeenCalledTimes(1);
        expect(common.forceApplyCurveStyles).not.toHaveBeenCalled();
        expect(document.getElementById('cy').style.visibility).toBe('visible');
    });
    test.each([false, true])('already-racked imports use location layout (reuse=%s)', reuse => {
        if (reuse) state.cy = createHeadlessCy([], { styleEnabled: true });
        ui.initVisualization({ elements: [
            { data: { id: 'r', type: 'rack', label: 'Rack' } },
            { data: { id: 's', parent: 'r', type: 'shelf', label: 'Shelf', rack_num: 1 } }
        ] });
        jest.runOnlyPendingTimers();
        expect(location.rebuildLocationViewFromCurrentGraph).not.toHaveBeenCalled();
        expect(location.calculateLayout).toHaveBeenCalledTimes(1);
        // Location entry generates its own host ids.
        expect(common.recalculateHostIndices).toHaveBeenCalledTimes(1);
    });
    const hierarchyInput = id => ({ elements: [{ data: { id, type: 'graph', label: id } }] });
    test('the sidebar "add another cabling guide" widget is hidden only for sessions that started from a cabling descriptor', () => {
        const hidden = () => document.body.classList.contains('initial-hierarchy');
        ui.initVisualization(hierarchyInput('root'));
        expect(state.data.initialMode).toBe('hierarchy');
        expect(hidden()).toBe(true);
        // a CSV guide starts a location session in the same page: the widget is back
        ui.initVisualization({ elements: [
            { data: { id: 'r', type: 'rack', label: 'Rack' } },
            { data: { id: 's', parent: 'r', type: 'shelf', label: 'Shelf', rack_num: 1 } }
        ] });
        expect(state.data.initialMode).toBe('location');
        expect(hidden()).toBe(false);
        document.body.classList.remove('initial-hierarchy');
    });
    test('a rapid reimport replaces pending initialization work', () => {
        ui.initVisualization(hierarchyInput('old'));
        ui.initVisualization(hierarchyInput('new'));
        jest.runOnlyPendingTimers();
        expect(state.cy.$id('old').length).toBe(0);
        expect(state.cy.$id('new').length).toBe(1);
        expect(common.forceApplyCurveStyles).toHaveBeenCalledTimes(1);
        expect(common.addCytoscapeEventHandlers).toHaveBeenCalledTimes(1);
    });
    test('switching modes and back cancels old initialization and visibility fallbacks', () => {
        ui.initVisualization(hierarchyInput('root'));
        state.mode = 'location';
        ui.updateModeIndicator();
        state.mode = 'hierarchy';
        ui.updateModeIndicator();
        document.getElementById('cy').style.visibility = 'hidden';
        const fit = jest.spyOn(state.cy, 'fit');
        jest.runOnlyPendingTimers();
        expect(common.forceApplyCurveStyles).not.toHaveBeenCalled();
        expect(common.addCytoscapeEventHandlers).not.toHaveBeenCalled();
        expect(fit).not.toHaveBeenCalled();
        expect(document.getElementById('cy').style.visibility).toBe('hidden');
    });
    test('an old location reset cannot reset a newly imported hierarchy', () => {
        window.resetLayout = jest.fn();
        try {
            ui.initVisualization({ elements: [{ data: { id: 's', type: 'shelf', label: 'Shelf' } }] });
            ui.initVisualization(hierarchyInput('root'));
            jest.runOnlyPendingTimers();
            expect(window.resetLayout).not.toHaveBeenCalled();
            expect(common.forceApplyCurveStyles).toHaveBeenCalledTimes(1);
        } finally {
            delete window.resetLayout;
        }
    });
    test.each(['destroyed', 'replaced'])('pending work ignores a %s canvas', action => {
        ui.initVisualization(hierarchyInput('root'));
        state.cy.destroy();
        if (action === 'replaced') state.cy = createHeadlessCy([]);
        jest.runOnlyPendingTimers();
        expect(common.forceApplyCurveStyles).not.toHaveBeenCalled();
        expect(common.addCytoscapeEventHandlers).not.toHaveBeenCalled();
    });
    test('rejecting an invalid import leaves the valid initialization pending', () => {
        ui.initVisualization(hierarchyInput('root'));
        window.validateOneConnectionPerPort = () => ({ valid: false, errors: ['duplicate port'] });
        try {
            ui.initVisualization(hierarchyInput('invalid'));
            jest.runOnlyPendingTimers();
            expect(state.cy.$id('root').length).toBe(1);
            expect(common.forceApplyCurveStyles).toHaveBeenCalledTimes(1);
        } finally {
            delete window.validateOneConnectionPerPort;
        }
    });

});
