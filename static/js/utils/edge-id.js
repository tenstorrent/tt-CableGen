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

/**
 * A port's host-keyed name: "{host_id}:t{tray}:p{port}", built from the port's data
 * (not its node id). host_id is the index that the deployment descriptor's hosts[]
 * is matched on, so the same link has the same key in hierarchy and location mode.
 * @param {Object} data - port node data
 * @returns {string|null} null when host id, tray or port is missing
 */
export function portKey(data) {
    if (!data) return null;
    const host = data.host_index ?? data.host_id;
    if (host == null || data.tray == null || data.port == null) return null;
    return `${host}:t${data.tray}:p${data.port}`;
}

/**
 * Edge id for a link between two port nodes: edgeIdFor() of their host-keyed names,
 * or of their node ids when the data needed for a host key is missing (e.g. CSV input).
 * @param {Object} sourceNode - Cytoscape port node
 * @param {Object} targetNode - Cytoscape port node
 * @returns {string}
 */
export function linkEdgeId(sourceNode, targetNode) {
    const a = portKey(sourceNode.data());
    const b = portKey(targetNode.data());
    return a && b ? edgeIdFor(a, b) : edgeIdFor(sourceNode.id(), targetNode.id());
}

/**
 * linkEdgeId(), made unique within a Cytoscape instance (see uniqueEdgeId).
 * @param {Object|null} cy
 * @param {Object} sourceNode
 * @param {Object} targetNode
 * @returns {string}
 */
export function uniqueLinkEdgeId(cy, sourceNode, targetNode) {
    const base = linkEdgeId(sourceNode, targetNode);
    if (!cy) return base;
    let id = base;
    for (let n = 2; cy.getElementById(id).length > 0; n++) {
        id = `${base}#${n}`;
    }
    return id;
}
