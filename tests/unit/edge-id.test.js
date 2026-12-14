import { describe, test, expect } from '@jest/globals';
import { edgeIdFor, uniqueEdgeId } from '../../static/js/utils/edge-id.js';

describe('edgeIdFor', () => {
    test('joins the two port ids with ~', () => {
        expect(edgeIdFor('0:t1:p3', '5:t2:p1')).toBe('0:t1:p3~5:t2:p1');
    });

    test('is independent of endpoint order', () => {
        expect(edgeIdFor('5:t2:p1', '0:t1:p3')).toBe(edgeIdFor('0:t1:p3', '5:t2:p1'));
    });

    test('sorts by string comparison, not numerically (matches the Python twin)', () => {
        expect(edgeIdFor('10:t1:p1', '9:t1:p1')).toBe('10:t1:p1~9:t1:p1');
    });

    test('accepts non-string ids', () => {
        expect(edgeIdFor(2, 10)).toBe('10~2');
    });
});

describe('uniqueEdgeId', () => {
    const cyWith = (...ids) => ({
        getElementById: (id) => ({ length: ids.includes(id) ? 1 : 0 })
    });

    test('returns the plain id when there is no instance or no clash', () => {
        expect(uniqueEdgeId(null, 'a', 'b')).toBe('a~b');
        expect(uniqueEdgeId(cyWith('x~y'), 'a', 'b')).toBe('a~b');
    });

    test('suffixes a repeated pair', () => {
        expect(uniqueEdgeId(cyWith('a~b'), 'b', 'a')).toBe('a~b#2');
        expect(uniqueEdgeId(cyWith('a~b', 'a~b#2'), 'a', 'b')).toBe('a~b#3');
    });
});
