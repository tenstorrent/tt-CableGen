import { ExpandCollapseModule } from '../../static/js/modules/expand-collapse.js';

describe('expand/collapse viewport fit', () => {
    let cy, module, run, visible;
    beforeEach(() => {
        jest.useFakeTimers();
        visible = { length: 3 };
        run = jest.fn();
        cy = { layout: jest.fn(() => ({ run })), elements: jest.fn(() => visible), fit: jest.fn() };
        module = new ExpandCollapseModule({ cy, mode: 'hierarchy' });
        window.hierarchyModule = { calculateLayout: jest.fn() };
    });
    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        delete window.hierarchyModule;
    });
    test('rapid changes produce one fit after layout', () => {
        module._scheduleLayoutRefresh();
        module._scheduleLayoutRefresh();
        jest.runOnlyPendingTimers();
        expect(window.hierarchyModule.calculateLayout).toHaveBeenCalledTimes(1);
        expect(cy.layout).toHaveBeenCalledWith({ name: 'preset', fit: false });
        expect(cy.elements).toHaveBeenCalledWith(':visible');
        expect(cy.fit).toHaveBeenCalledTimes(1);
        expect(cy.fit).toHaveBeenCalledWith(visible, 50);
        expect(run.mock.invocationCallOrder[0]).toBeLessThan(cy.fit.mock.invocationCallOrder[0]);
    });
    test('an empty visible graph is not fitted', () => {
        visible.length = 0;
        module._scheduleLayoutRefresh();
        jest.runOnlyPendingTimers();
        expect(cy.fit).not.toHaveBeenCalled();
    });
});
