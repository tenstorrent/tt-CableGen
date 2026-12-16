/**
 * Tests for FileManagementModule
 */

import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { FileManagementModule } from '../../static/js/modules/file-management.js';

describe('FileManagementModule', () => {
    let state;
    let apiClient;
    let uiDisplayModule;
    let notificationManager;
    let module;
    let initSection;

    beforeEach(() => {
        state = { cy: null };
        apiClient = {};
        uiDisplayModule = {};
        notificationManager = { error: jest.fn() };
        module = new FileManagementModule(
            state,
            apiClient,
            uiDisplayModule,
            notificationManager
        );
        initSection = document.createElement('div');
        initSection.id = 'initializationSection';
        initSection.style.display = 'block';
        document.body.appendChild(initSection);
    });

    afterEach(() => {
        if (initSection.parentNode) {
            initSection.parentNode.removeChild(initSection);
        }
    });

    describe('isInitialized', () => {
        test('returns true when state.cy is set', () => {
            state.cy = {};
            expect(module.isInitialized()).toBe(true);
        });

        test('returns true when initializationSection is not present', () => {
            document.body.removeChild(initSection);
            expect(module.isInitialized()).toBe(true);
        });

        test('returns true when initializationSection is display none', () => {
            initSection.style.display = 'none';
            expect(module.isInitialized()).toBe(true);
        });

        test('returns false when initializationSection visible and state.cy null', () => {
            initSection.style.display = 'block';
            state.cy = null;
            expect(module.isInitialized()).toBe(false);
        });
    });

    describe('loadExternalDescriptors', () => {
        afterEach(() => {
            delete window.cy;
            delete window.initVisualization;
            delete window.setVisualizationMode;
            delete window.location_switchMode;
        });

        test('registers the tap handlers after switching to the location view', async () => {
            const order = [];
            state.data = {};
            state.editing = {};
            notificationManager = { error: jest.fn(), hide: jest.fn(), info: jest.fn(), success: jest.fn() };
            apiClient = { loadExternalDescriptors: jest.fn().mockResolvedValue({ success: true, data: { elements: [] }, message: 'ok' }) };
            uiDisplayModule = { commonModule: { addCytoscapeEventHandlers: jest.fn(() => order.push('handlers')) } };
            module = new FileManagementModule(state, apiClient, uiDisplayModule, notificationManager);
            module.removeGlobalDragAndDrop = jest.fn();
            window.cy = { nodes: () => ({ length: 1 }) };
            window.initVisualization = jest.fn();
            window.setVisualizationMode = jest.fn(() => order.push('mode'));
            window.location_switchMode = jest.fn(() => order.push('switch'));

            await module.loadExternalDescriptors('https://x/c.textproto', 'https://x/d.textproto');

            // The queue init leaves behind is dropped by the mode change, so selecting an element showed no popup.
            expect(order).toEqual(['mode', 'switch', 'handlers']);
        });

        test('marks the session as descriptor-initialised so there is no cabling guide to add another to', async () => {
            state.data = {};
            state.editing = {};
            notificationManager = { error: jest.fn(), hide: jest.fn(), info: jest.fn(), success: jest.fn() };
            apiClient = { loadExternalDescriptors: jest.fn().mockResolvedValue({ success: true, data: { elements: [] }, message: 'ok' }) };
            uiDisplayModule = { commonModule: { addCytoscapeEventHandlers: jest.fn() } };
            module = new FileManagementModule(state, apiClient, uiDisplayModule, notificationManager);
            module.removeGlobalDragAndDrop = jest.fn();
            window.cy = { nodes: () => ({ length: 1 }) };
            window.initVisualization = jest.fn();

            await module.loadExternalDescriptors('https://x/c.textproto', 'https://x/d.textproto');

            expect(document.body.classList.contains('descriptor-init')).toBe(true);
            document.body.classList.remove('descriptor-init');
        });
    });

    describe('determineModeFromFile', () => {
        test('returns "location" for .csv', () => {
            expect(module.determineModeFromFile('data.csv')).toBe('location');
            expect(module.determineModeFromFile('DATA.CSV')).toBe('location');
        });

        test('returns "hierarchy" for .textproto', () => {
            expect(module.determineModeFromFile('cabling.textproto')).toBe('hierarchy');
            expect(module.determineModeFromFile('file.TEXTPROTO')).toBe('hierarchy');
        });

        test('returns null for unknown extension', () => {
            expect(module.determineModeFromFile('file.json')).toBe(null);
            expect(module.determineModeFromFile('file.txt')).toBe(null);
            expect(module.determineModeFromFile('file')).toBe(null);
        });
    });
});
