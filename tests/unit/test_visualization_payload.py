"""The visualization payload carries graph elements exactly once."""
import json
import unittest
from unittest.mock import patch

from import_cabling import NetworkCablingCytoscapeVisualizer


class VisualizationPayloadTests(unittest.TestCase):
    def test_elements_are_the_single_canonical_graph_array(self):
        visualizer = NetworkCablingCytoscapeVisualizer()
        visualizer.file_format = 'csv'
        elements = [
            {'data': {'id': 'a', 'type': 'shelf'}},
            {'data': {'id': 'b', 'type': 'shelf'}},
            {'data': {'id': 'ab', 'source': 'a', 'target': 'b'}},
        ]
        with patch.object(visualizer, 'generate_cytoscape_data', return_value={'elements': elements}):
            result = visualizer.generate_visualization_data()
        self.assertNotIn('nodes', result)
        self.assertIs(result['elements'], elements)
        self.assertEqual(result['metadata']['total_nodes'], 2)
        wire = json.loads(json.dumps(result))
        self.assertEqual(wire['elements'], elements)
        self.assertEqual(wire['edges'], [])


if __name__ == '__main__':
    unittest.main()
