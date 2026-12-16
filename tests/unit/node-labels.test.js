import { twoDigits, shelfLocationLabel, shelfHierarchyLabel, shelfCanvasLabel } from '../../static/js/utils/node-labels.js';

describe('node titles', () => {
    test('a shelf in the location view is titled by its hostname', () => {
        expect(shelfLocationLabel({ hostname: 'bh-glx-d10u08', shelf_u: 8 })).toBe('bh-glx-d10u08');
    });

    test('without a hostname it falls back to the shelf U, as two digits', () => {
        expect(shelfLocationLabel({ shelf_u: 8 })).toBe('Shelf 08');
        expect(shelfLocationLabel({ hostname: '', shelf_u: '12' })).toBe('Shelf 12');
        expect(shelfLocationLabel({ shelf_u: 0 })).toBe('Shelf 00');
    });

    test('with neither it has no title of its own', () => {
        expect(shelfLocationLabel({})).toBeNull();
        expect(shelfLocationLabel({ shelf_u: '' })).toBeNull();
        expect(shelfLocationLabel(null)).toBeNull();
    });

    test('a shelf in the hierarchy view is titled by its host id', () => {
        expect(shelfHierarchyLabel(3)).toBe('host_id: 3');
        expect(shelfHierarchyLabel('17')).toBe('host_id: 17');
    });

    test('rack and shelf U are padded the same whether numbers or strings', () => {
        expect(twoDigits(2)).toBe('02');
        expect(twoDigits('8')).toBe('08');
        expect(twoDigits('R1')).toBe('R1');
    });
});


describe('shelf canvas label', () => {
    const shelf = { label: 'bh-glx-d01u08', hostname: 'bh-glx-d01u08', shelf_u: 8 };

    test('the location view puts the shelf U on the first line and the title below it', () => {
        expect(shelfCanvasLabel(shelf, 'location')).toBe('U08\nbh-glx-d01u08');
        expect(shelfCanvasLabel({ ...shelf, shelf_u: '12' }, 'location')).toBe('U12\nbh-glx-d01u08');
        expect(shelfCanvasLabel({ ...shelf, shelf_u: 0 }, 'location')).toBe('U00\nbh-glx-d01u08');
    });

    test('other views draw the label as it is', () => {
        expect(shelfCanvasLabel(shelf, 'hierarchy')).toBe('bh-glx-d01u08');
        expect(shelfCanvasLabel({ label: 'host_id: 3', shelf_u: 8 }, 'hierarchy')).toBe('host_id: 3');
    });

    test('a shelf without a hostname, or without a shelf U, is just its label', () => {
        expect(shelfCanvasLabel({ label: 'Shelf 08', shelf_u: 8 }, 'location')).toBe('Shelf 08');
        expect(shelfCanvasLabel({ label: 'bh-glx-d01u08', hostname: 'bh-glx-d01u08' }, 'location')).toBe('bh-glx-d01u08');
        expect(shelfCanvasLabel({ ...shelf, shelf_u: '' }, 'location')).toBe('bh-glx-d01u08');
    });

    test('no data draws nothing', () => {
        expect(shelfCanvasLabel(null, 'location')).toBe('');
        expect(shelfCanvasLabel({}, 'location')).toBe('');
    });
});
