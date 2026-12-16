/**
 * Node titles shown on the canvas.
 *
 * A shelf is titled by its hostname in the location view and by its host id ("host_id: 3") in the hierarchy
 * view, where the hostname is not part of the logical topology. The same title is built here for every place
 * that creates or relabels a shelf.
 */

/** Rack and shelf U as two digits ("2" and "02" are the same position), so every view prints them alike. */
export function twoDigits(value) {
    const text = String(value);
    return /^\d+$/.test(text) ? text.padStart(2, '0') : text;
}

/**
 * The location-view title of a shelf: its hostname, or "Shelf 02" when it has none yet.
 * @param {{hostname?: string, shelf_u?: *}} data
 * @returns {string|null} null when there is neither a hostname nor a shelf U
 */
export function shelfLocationLabel(data) {
    if (!data) return null;
    if (data.hostname) return data.hostname;
    const shelfU = data.shelf_u;
    return shelfU === undefined || shelfU === null || shelfU === '' ? null : `Shelf ${twoDigits(shelfU)}`;
}

/**
 * The hierarchy-view title of a shelf.
 * Keep identical to the shelf label built in import_cabling.py.
 * @param {number|string} hostId
 * @returns {string} "host_id: 3"
 */
export function shelfHierarchyLabel(hostId) {
    return `host_id: ${hostId}`;
}
