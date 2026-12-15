import { CommonModule } from '../../static/js/modules/common.js';

const fakeNode = (data) => ({ data: (k) => (k === undefined ? data : data[k]), length: 1, parent: () => ({ length: 0 }) });
const shelf = {
    id: '3', type: 'shelf', hostname: 'host-3', hall: '120', aisle: 'D', rack_num: 2, shelf_u: 8,
    shelf_node_type: 'bh_galaxy_rev_ab', logical_path: ['sc8_0', 'pod_0'], child_name: 'node_0',
};

describe('node and connection popups', () => {
    let common;
    const mount = () => {
        document.body.innerHTML = '<div id="nodeInfo"><div id="nodeInfoContent"></div></div>';
    };
    const text = () => document.getElementById('nodeInfoContent').textContent;
    beforeEach(() => {
        mount();
        window.CABLEGEN_READ_ONLY = false;
        common = new CommonModule({ cy: null, mode: 'location' });
    });
    afterEach(() => {
        document.body.innerHTML = '';
        delete window.CABLEGEN_READ_ONLY;
    });

    test('rack and shelf U print as two digits whether they are numbers or strings', () => {
        expect(common.formatTwoDigits(2)).toBe('02');
        expect(common.formatTwoDigits('8')).toBe('08');
        expect(common.formatTwoDigits('12')).toBe('12');
        expect(common.formatTwoDigits('R1')).toBe('R1');
    });

    test('a shelf popup shows its location and logical position outside the read-only viewer', () => {
        common.showNodeInfo(fakeNode(shelf));
        expect(text()).toContain('Rack: 02');
        expect(text()).toContain('Shelf U: 08');
        expect(text()).toContain('Logical Position:');
        expect(text()).toContain('sc8_0 → pod_0 → node_0');
    });

    test('the same shelf popup in the read-only viewer is identical', () => {
        common.showNodeInfo(fakeNode(shelf));
        const editor = text();
        window.CABLEGEN_READ_ONLY = true;
        common.showNodeInfo(fakeNode(shelf));
        expect(text()).toBe(editor);
    });
});
