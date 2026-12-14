import { describe, test, expect } from '@jest/globals';
import { edgeIdFor, uniqueEdgeId, portKey, linkEdgeId } from '../../static/js/utils/edge-id.js';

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

describe('portKey / linkEdgeId', () => {
    const node = (id, data) => ({ id: () => id, data: () => data });
    const port = (host, tray, p) => ({ host_index: host, tray, port: p });

    test('portKey is {host}:t{tray}:p{port} from node data', () => {
        expect(portKey(port(5, 2, 1))).toBe('5:t2:p1');
        expect(portKey({ host_id: 7, tray: 1, port: 3 })).toBe('7:t1:p3');
    });

    test('portKey is null when host, tray or port is missing', () => {
        expect(portKey(null)).toBeNull();
        expect(portKey({ tray: 1, port: 1 })).toBeNull();
        expect(portKey({ host_index: 0, port: 1 })).toBeNull();
        expect(portKey({ host_index: 0, tray: 1 })).toBeNull();
    });

    test('host index 0 is a valid host', () => {
        expect(portKey(port(0, 1, 1))).toBe('0:t1:p1');
    });

    test('linkEdgeId uses host keys, so differently named nodes give the same id', () => {
        const hier = linkEdgeId(node('graph_a_h0:t1:p3', port(0, 1, 3)), node('graph_b_h5:t2:p1', port(5, 2, 1)));
        const loc = linkEdgeId(node('0:t1:p3', port(0, 1, 3)), node('5:t2:p1', port(5, 2, 1)));
        expect(hier).toBe('0:t1:p3~5:t2:p1');
        expect(loc).toBe(hier);
    });

    test('linkEdgeId falls back to node ids when host keys are unavailable', () => {
        expect(linkEdgeId(node('b', {}), node('a', {}))).toBe('a~b');
    });
});
