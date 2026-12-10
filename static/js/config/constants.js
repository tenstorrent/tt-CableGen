/**
 * Configuration constants for CableGen Visualizer
 * Centralized constants to replace magic numbers throughout the codebase
 */

/**
 * Layout and spacing constants
 */
export const LAYOUT = {
    // Spacing between elements
    SHELF_SPACING: 140,
    RACK_SPACING: 500,
    GRAPH_SPACING: 800,
    PORT_SPACING: 20,
    TRAY_SPACING: 15,

    // Element dimensions
    RACK_WIDTH: 450,
    RACK_HEIGHT: 600,
    SHELF_WIDTH: 300,
    SHELF_HEIGHT: 100,
    TRAY_WIDTH: 30,
    TRAY_HEIGHT: 30,
    PORT_WIDTH: 15,
    PORT_HEIGHT: 25,

    // Default positions
    NEW_RACK_DEFAULT_X: 200,
    NEW_RACK_DEFAULT_Y: 200,
    NEW_GRAPH_DEFAULT_X: 0,
    NEW_GRAPH_DEFAULT_Y: 0,
    NEW_SHELF_OFFSET: 500,

    // Grid layout
    GRID_COLUMNS: 8,
    GRID_SPACING_X: 400,
    GRID_SPACING_Y: 300,
    GRID_START_X: 100,
    GRID_START_Y: 100,

    // Collapse/expand
    COLLAPSED_NODE_SIZE: 50,
    EXPANDED_NODE_MIN_SIZE: 100
};

/**
 * Location mode layout constants
 */
export const LAYOUT_CONSTANTS = {
    // Location mode constants (for rack-based layout)
    DEFAULT_RACK_WIDTH: 450,
    MIN_START_X: 350,
    MIN_START_Y: 450,
    RACK_X_OFFSET: 100,
    RACK_Y_OFFSET: 150,
    NEW_RACK_DEFAULT_X: 250,
    NEW_RACK_DEFAULT_Y: 300,
    RACK_SPACING_BUFFER: 1.5,  // 50% extra space for better visual separation

    // Hierarchy mode constants (percentage-based spacing)
    // These are multipliers applied to node dimensions
    GRAPH_VERTICAL_SPACING_FACTOR: 1.05,   // 5% extra space below each graph (tight)
    GRAPH_PADDING_TOP_FACTOR: 0.05,        // 5% of parent height as top padding

    // Shelf layout inside a graph: one gap and one margin (px)
    SHELF_LAYOUT_GAP: 12,      // px between shelves (tight vertical spacing)
    SHELF_LAYOUT_MARGIN: 24,   // px margin around the grid

    // Clearance between sibling bounding circles in hierarchy mode (px).
    HIERARCHY_CIRCLE_GAP: 60,

    // Starting positions for top-level nodes
    TOP_LEVEL_START_X: 200,
    TOP_LEVEL_START_Y: 200,

    // Fallback dimensions when node size cannot be determined
    FALLBACK_GRAPH_HEIGHT: 450,
    FALLBACK_SHELF_WIDTH: 200,

    // Minimum cell size for collapsed graph nodes in layout (room for connection curves between nodes)
    COLLAPSED_GRAPH_LAYOUT_MIN_WIDTH: 580,
    COLLAPSED_GRAPH_LAYOUT_MIN_HEIGHT: 420,

    // Minimum spacing for collapsed shelf nodes in layout (room for connection curves between shelves)
    COLLAPSED_SHELF_LAYOUT_MIN_WIDTH: 320,
    COLLAPSED_SHELF_LAYOUT_MIN_HEIGHT: 280,

    // Vertical spacing between shelves in location mode: tight vs when any shelf in rack is collapsed
    SHELF_VERTICAL_SPACING_FACTOR: 0.75,   // tight vertical spacing when all expanded (location mode)
    COLLAPSED_SHELF_LOCATION_SPACING_FACTOR: 1.25,

    // Minimum horizontal gap between adjacent racks (so node content does not overlap)
    RACK_MIN_GAP: 6,
    // Multiply rack-to-rack advance by this (<= 1 = advance by less, racks closer)
    RACK_ADVANCE_FACTOR: 0.5,

};

/**
 * Connection rules (enforced on load, merge, and when creating connections in the UI)
 * - ONE_CONNECTION_PER_PORT: each port may be part of at most one connection.
 */
export const CONNECTION_RULES = {
    ONE_CONNECTION_PER_PORT: true
};

/**
 * Animation and timing constants
 */
export const ANIMATION = {
    DURATION: 500,
    LAYOUT_DURATION: 1000,
    NOTIFICATION_DURATION: 3000,
    FADE_DURATION: 200,
    DEBOUNCE_DELAY: 300
};

/**
 * Message/notification type styles (success, error, warning, info)
 * Used by NotificationManager and can be referenced for status UI
 */
export const MESSAGE_TYPE_STYLES = {
    success: {
        backgroundColor: '#d4edda',
        borderLeft: '4px solid #28a745',
        color: '#155724'
    },
    error: {
        backgroundColor: '#f8d7da',
        borderLeft: '4px solid #dc3545',
        color: '#721c24'
    },
    warning: {
        backgroundColor: '#fff3cd',
        borderLeft: '4px solid #ffc107',
        color: '#856404'
    },
    info: {
        backgroundColor: '#d1ecf1',
        borderLeft: '4px solid #17a2b8',
        color: '#0c5460'
    }
};

/**
 * UI z-index layers
 */
export const Z_INDEX = {
    MODAL: 1000,
    MODAL_BACKDROP: 999,
    NOTIFICATION: 2000,
    TOOLTIP: 3000,
    NODE_INFO: 3100,
    CONNECTION_INFO: 3100
};

/**
 * Validation limits
 */
export const LIMITS = {
    MAX_TRAYS_PER_SHELF: 8,
    MAX_PORTS_PER_TRAY: 14,
    MAX_CONNECTIONS: 10000,
    MIN_HOST_INDEX: 0,
    MAX_HOST_INDEX: 999999,
    MAX_UNDO_HISTORY: 50,
    MAX_LABEL_LENGTH: 100
};

/**
 * Cytoscape configuration
 * Default settings for the Cytoscape graph visualization
 */
export const CYTOSCAPE_CONFIG = {
    minZoom: 0.1,
    maxZoom: 3,
    boxSelectionEnabled: true,
    autounselectify: false,
    autoungrabify: false,
    selectionType: 'single'
};

/**
 * Cytoscape layout configuration
 */
export const LAYOUT_CONFIG = {
    // fcose layout settings
    FCOSE: {
        name: 'fcose',
        quality: 'proof',
        randomize: false,
        animate: false,
        fit: true,
        padding: 50,
        nodeDimensionsIncludeLabels: true,
        uniformNodeDimensions: false,
        packComponents: true,
        nodeRepulsion: 4500,
        idealEdgeLength: 100,
        edgeElasticity: 0.45,
        nestingFactor: 0.1,
        gravity: 0.25,
        numIter: 2500,
        tile: true,
        tilingPaddingVertical: 10,
        tilingPaddingHorizontal: 10,
        gravityRangeCompound: 1.5,
        gravityCompound: 1.0,
        gravityRange: 3.8
    },

    // Grid layout settings
    GRID: {
        name: 'grid',
        fit: true,
        padding: 30,
        rows: undefined,
        cols: undefined,
        position: function (node) { return node; },
        sort: undefined,
        animate: false,
        animationDuration: 500,
        animationEasing: undefined,
        avoidOverlap: true,
        avoidOverlapPadding: 10,
        nodeDimensionsIncludeLabels: false,
        spacingFactor: undefined,
        condense: false
    }
};

/**
 * Visual styling constants
 */
export const VISUAL = {
    // Colors
    DEFAULT_NODE_COLOR: '#666',
    DEFAULT_EDGE_COLOR: '#999',
    SELECTED_COLOR: '#0074D9',
    HIGHLIGHTED_COLOR: '#FF4136',
    CONNECTED_PORT_COLOR: '#2ECC40',

    // Edge styles
    EDGE_WIDTH: 2,
    SELECTED_EDGE_WIDTH: 4,
    EDGE_CURVE_STYLE: 'bezier',

    // Node styles
    NODE_BORDER_WIDTH: 2,
    SELECTED_NODE_BORDER_WIDTH: 4
};

/**
 * Connection color constants for physical view based on racking hierarchy
 */
export const CONNECTION_COLORS = {
    SAME_HOST_ID: '#4CAF50',  // Green for same host (most specific)
    SAME_RACK: '#2196F3',     // Blue for same rack, different host
    SAME_AISLE: '#FF9800',    // Orange for same aisle, different rack
    SAME_HALL: '#9C27B0',     // Purple for same hall, different aisle
    DIFFERENT_HALL: '#F44336' // Red for different halls (most general)
};

/**
 * Export formats and file extensions
 */
export const EXPORT_FORMATS = {
    CABLING_DESCRIPTOR: {
        extension: '.textproto',
        mimeType: 'text/plain'
    },
    DEPLOYMENT_DESCRIPTOR: {
        extension: '.textproto',
        mimeType: 'text/plain'
    },
    CABLING_GUIDE: {
        extension: '.csv',
        mimeType: 'text/csv'
    },
    FSD: {
        extension: '.textproto',
        mimeType: 'text/plain'
    }
};

/**
 * Debug and logging
 */
export const DEBUG = {
    ENABLED: false,
    LOG_STATE_CHANGES: false,
    LOG_EVENT_HANDLERS: false,
    LOG_LAYOUT_CALCULATIONS: false
};

