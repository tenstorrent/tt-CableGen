import { resolveHost, resolveElementId } from '../../static/js/utils/viewer-resolve.js';

// Just enough of a Cytoscape instance: getElementById and nodes('[type="shelf"]').filter().
function fakeCy(elements) {
    const wrap = (e) => ({ length: 1, id: () => e.id, data: (k) => e[k] });
    const none = { length: 0 };
    const byId = new Map(elements.map((e) => [e.id, e]));
    return {
        getElementById: (id) => (byId.has(id) ? wrap(byId.get(id)) : none),
        nodes: () => ({
            // Cytoscape's filter() returns a collection with a length and indexed access, like an array.
            filter: (fn) => elements.filter((e) => e.type === 'shelf').map(wrap).filter(fn),
        }),
    };
}

const cy = fakeCy([
    { id: '0', type: 'shelf', hostname: 'host-a' },
    { id: '3', type: 'shelf', hostname: 'host-d' },
    { id: '7', type: 'shelf', hostname: '3' },          // a hostname that looks like another host's id
    { id: '0:t2', type: 'tray' },
    { id: '0:t2:p13', type: 'port' },
    { id: '3:t1:p4', type: 'port' },
    { id: '0:t2:p13~3:t1:p4', source: '0:t2:p13', target: '3:t1:p4' },
]);

describe('resolveHost', () => {
    test('a host id or a hostname finds the same shelf', () => {
        expect(resolveHost(cy, '3').id()).toBe('3');
        expect(resolveHost(cy, 3).id()).toBe('3');
        expect(resolveHost(cy, 'host-d').id()).toBe('3');
    });

    test('digits are an id first, any other text a hostname first', () => {
        expect(resolveHost(cy, '3').id()).toBe('3');        // not the host named "3"
        expect(resolveHost(cy, 'host-a').id()).toBe('0');
    });

    test('digits fall back to a hostname, and a name that is not a host is null', () => {
        expect(resolveHost(cy, '99')).toBeNull();
        expect(resolveHost(fakeCy([{ id: '7', type: 'shelf', hostname: '12' }]), '12').id()).toBe('7');
        expect(resolveHost(cy, 'nope')).toBeNull();
        expect(resolveHost(cy, '')).toBeNull();
        expect(resolveHost(cy, null)).toBeNull();
    });

    test('a tray or port id is not a host', () => {
        expect(resolveHost(cy, '0:t2')).toBeNull();
    });
});

describe('resolveElementId', () => {
    test('canonical ids resolve to themselves', () => {
        for (const id of ['0', '0:t2', '0:t2:p13', '0:t2:p13~3:t1:p4']) expect(resolveElementId(cy, id)).toBe(id);
    });

    test('hostnames resolve to the canonical id for a host, tray and port', () => {
        expect(resolveElementId(cy, 'host-a')).toBe('0');
        expect(resolveElementId(cy, 'host-a:t2')).toBe('0:t2');
        expect(resolveElementId(cy, 'host-a:t2:p13')).toBe('0:t2:p13');
    });

    test('a connection resolves from either end first and from any mix of ids and hostnames', () => {
        const edge = '0:t2:p13~3:t1:p4';
        expect(resolveElementId(cy, 'host-a:t2:p13~host-d:t1:p4')).toBe(edge);
        expect(resolveElementId(cy, 'host-d:t1:p4~host-a:t2:p13')).toBe(edge);
        expect(resolveElementId(cy, '0:t2:p13~host-d:t1:p4')).toBe(edge);
    });

    test('references to things that do not exist are null', () => {
        for (const ref of ['host-a:t9', 'host-a:t2:p99', 'nobody:t2:p13', 'host-a:t2:p13~host-d:t1:p9', 'a~b~c', '0:t2:p13~', '', null, undefined]) {
            expect(resolveElementId(cy, ref)).toBeNull();
        }
    });

    test('no graph resolves nothing', () => {
        expect(resolveElementId(null, 'host-a')).toBeNull();
    });
});
