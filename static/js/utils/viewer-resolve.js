/**
 * Resolve a reference to a host, port or connection by host id or by hostname.
 *
 * The canonical ids (shelf "3", tray "3:t2", port "3:t2:p13", connection "3:t2:p13~7:t1:p4") are built from
 * the host id. An embedding page (e.g. SCM) knows hosts by hostname, so every host part of a reference may be
 * either form:
 *
 *   "3"  or  "bh-glx-d10u08"                       a host
 *   "3:t2"  or  "bh-glx-d10u08:t2"                 a tray
 *   "3:t2:p13"  or  "bh-glx-d10u08:t2:p13"         a port
 *   "3:t2:p13~7:t1:p4"  or any mix of the two      a connection (either end first)
 *
 * A number, or a string of digits, is read as a host id first and as a hostname second; any other string is
 * read as a hostname first and as an id second.
 */
import { edgeIdFor } from './edge-id.js';

const SHELF = '[type="shelf"]';
const PORT_OR_TRAY = /^([^:~]+):t(\d+)(?::p(\d+))?$/;

const present = (cy, id) => {
    const ele = cy.getElementById(id);
    return ele && ele.length > 0 ? ele : null;
};

/**
 * @param {Object} cy - Cytoscape instance
 * @param {string|number} ref - host id or hostname
 * @returns {Object|null} the shelf node
 */
export function resolveHost(cy, ref) {
    if (!cy || ref == null) return null;
    const text = String(ref).trim();
    if (!text) return null;
    const byId = () => {
        const ele = present(cy, text);
        return ele && ele.data('type') === 'shelf' ? ele : null;
    };
    const byHostname = () => {
        const found = cy.nodes(SHELF).filter((n) => n.data('hostname') === text);
        return found.length > 0 ? found[0] : null;
    };
    return /^\d+$/.test(text) ? (byId() || byHostname()) : (byHostname() || byId());
}

/**
 * The canonical id of the port named by `ref`, or null.
 * @param {Object} cy
 * @param {string} ref - "<host>:t<tray>:p<port>"
 */
function resolvePort(cy, ref) {
    const m = PORT_OR_TRAY.exec(String(ref).trim());
    if (!m || m[3] === undefined) return null;
    const shelf = resolveHost(cy, m[1]);
    if (!shelf) return null;
    const id = `${shelf.id()}:t${m[2]}:p${m[3]}`;
    return present(cy, id) ? id : null;
}

/**
 * @param {Object} cy - Cytoscape instance
 * @param {string|number} ref - see the module comment
 * @returns {string|null} the canonical element id, or null when nothing matches
 */
export function resolveElementId(cy, ref) {
    if (!cy || ref == null) return null;
    const text = String(ref).trim();
    if (!text) return null;

    if (text.includes('~')) {
        const ends = text.split('~');
        if (ends.length !== 2) return null;
        const a = resolvePort(cy, ends[0]);
        const b = resolvePort(cy, ends[1]);
        if (!a || !b) return null;
        const id = edgeIdFor(a, b);
        return present(cy, id) ? id : null;
    }

    const m = PORT_OR_TRAY.exec(text);
    if (m) {
        const shelf = resolveHost(cy, m[1]);
        if (!shelf) return null;
        const id = `${shelf.id()}:t${m[2]}${m[3] !== undefined ? `:p${m[3]}` : ''}`;
        return present(cy, id) ? id : null;
    }

    const host = resolveHost(cy, text);
    return host ? host.id() : null;
}
