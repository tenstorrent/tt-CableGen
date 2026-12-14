/**
 * Stable edge ids.
 *
 * An edge is identified by the two ports it joins: the port ids sorted and joined
 * with "~" (e.g. "0:t1:p3~5:t2:p1"). A port carries one connection, so the pair is
 * unique, and the id is the same on every render of the same topology, so external
 * systems (e.g. live link status) can refer to a link by it.
 *
 * Keep identical to `edge_id_for` in import_cabling.py. Comparison is by code unit,
 * which equals Python's code-point order for the ASCII port ids used here.
 */

/**
 * @param {string} portIdA
 * @param {string} portIdB
 * @returns {string}
 */
export function edgeIdFor(portIdA, portIdB) {
    const a = String(portIdA);
    const b = String(portIdB);
    return a <= b ? `${a}~${b}` : `${b}~${a}`;
}

/**
 * edgeIdFor(), made unique within a Cytoscape instance: a pair that already has an
 * edge gets "#2", "#3", ... (not expected in valid data; guards against a duplicate id error).
 * @param {Object|null} cy - Cytoscape instance (may be null)
 * @param {string} portIdA
 * @param {string} portIdB
 * @returns {string}
 */
export function uniqueEdgeId(cy, portIdA, portIdB) {
    const base = edgeIdFor(portIdA, portIdB);
    if (!cy) return base;
    let id = base;
    for (let n = 2; cy.getElementById(id).length > 0; n++) {
        id = `${base}#${n}`;
    }
    return id;
}
