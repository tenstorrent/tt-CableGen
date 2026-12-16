import { twoDigits, shelfLocationLabel, shelfHierarchyLabel } from '../../static/js/utils/node-labels.js';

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
