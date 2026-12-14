"""Edge ids are the sorted port-id pair, not a running counter."""
import unittest

from import_cabling import NetworkCablingCytoscapeVisualizer, edge_id_for, merge_cabling_guide_data


class EdgeIdForTests(unittest.TestCase):
    def test_pair_is_sorted_and_joined(self):
        self.assertEqual(edge_id_for("5:t2:p1", "0:t1:p3"), "0:t1:p3~5:t2:p1")
        self.assertEqual(edge_id_for("0:t1:p3", "5:t2:p1"), "0:t1:p3~5:t2:p1")

    def test_string_order_matches_the_js_twin(self):
        # JS edgeIdFor('10:t1:p1', '9:t1:p1') -> '10:t1:p1~9:t1:p1'
        self.assertEqual(edge_id_for("9:t1:p1", "10:t1:p1"), "10:t1:p1~9:t1:p1")


class VisualizerEdgeIdTests(unittest.TestCase):
    def test_repeated_pair_is_made_unique(self):
        viz = NetworkCablingCytoscapeVisualizer()
        ids = [viz._edge_id("a", "b"), viz._edge_id("b", "a"), viz._edge_id("a", "c")]
        self.assertEqual(ids, ["a~b", "a~b#2", "a~c"])

    def test_csv_edges_use_port_pair_ids(self):
        viz = NetworkCablingCytoscapeVisualizer()
        viz.file_format = "csv"
        viz.connections = [
            {
                "source": {"hostname": "h1", "tray": 1, "port": 1, "label": "l1", "hall": "", "aisle": "", "rack": 1, "shelf_u": 1, "node_type": "N300_LB"},
                "destination": {"hostname": "h2", "tray": 1, "port": 2, "label": "l2", "hall": "", "aisle": "", "rack": 1, "shelf_u": 2, "node_type": "N300_LB"},
                "cable_length": "1m",
                "cable_type": "400G_AEC",
            }
        ]
        viz.create_connection_edges()
        data = viz.edges[0]["data"]
        self.assertEqual(data["id"], edge_id_for(data["source"], data["target"]))
        self.assertNotIn("connection_", data["id"])
        self.assertEqual(data["connection_number"], 1)


class MergeEdgeIdTests(unittest.TestCase):
    def test_merged_edges_are_named_by_their_remapped_endpoints(self):
        def graph(ids, edge):
            nodes = [{"data": {"id": i, "type": "port"}} for i in ids]
            return {"elements": nodes + [{"data": {"id": "old", "source": edge[0], "target": edge[1]}}], "metadata": {}}

        existing = graph(["a", "b"], ("a", "b"))
        new = graph(["c", "d"], ("c", "d"))
        merged = merge_cabling_guide_data(existing, new, "p1")
        edges = [e["data"] for e in merged["elements"] if "source" in e["data"]]
        self.assertEqual(len(edges), 2)
        added = next(d for d in edges if d["id"] != "old")  # the existing edge keeps its id
        self.assertEqual(added["id"], edge_id_for(added["source"], added["target"]))
        self.assertFalse(added["id"].startswith("add_"))


if __name__ == "__main__":
    unittest.main()
