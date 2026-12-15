"""Server-side location view built from a cabling descriptor + deployment descriptor."""
import os
import re
import unittest
from collections import Counter

from descriptor_apply import DeploymentApplyError
from descriptor_view import build_location_view

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CABLING = os.path.join(ROOT, "defined_topologies/CablingDescriptors/cabling_descriptor_closetbox.textproto")
DEPLOY = os.path.join(ROOT, "defined_topologies/DeploymentDescriptors/deployment_descriptor_closetbox.textproto")


def read(path):
    with open(path) as f:
        return f.read()


def data(payload, kind):
    return [e["data"] for e in payload["elements"] if e["data"].get("type") == kind]


def edges(payload):
    return [e["data"] for e in payload["elements"] if "source" in e["data"]]


class BuildLocationViewTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cabling, cls.deploy = read(CABLING), read(DEPLOY)
        cls.payload = build_location_view(cls.cabling, cls.deploy)

    def test_shelves_sit_in_racks_and_ids_are_host_ids(self):
        shelves = data(self.payload, "shelf")
        self.assertEqual(sorted(int(s["id"]) for s in shelves), list(range(16)))
        rack_ids = {r["id"] for r in data(self.payload, "rack")}
        self.assertEqual(len(rack_ids), 2)
        for s in shelves:
            self.assertEqual(s["host_index"], int(s["id"]))
            self.assertIn(s["parent"], rack_ids)

    def test_deployment_hostnames_are_applied(self):
        names = {s["hostname"] for s in data(self.payload, "shelf")}
        self.assertIn("metal-wh-18", names)
        self.assertEqual(len(names), 16)

    def test_port_ids_are_host_keyed_and_edges_use_port_pair_ids(self):
        port_ids = {p["id"] for p in data(self.payload, "port")}
        es = edges(self.payload)
        self.assertEqual(len(es), 62)
        for e in es:
            self.assertRegex(e["id"], r"^\d+:t\d+:p\d+~\d+:t\d+:p\d+")
            self.assertNotIn("connection_", e["id"])
            self.assertIn(e["source"], port_ids)
            self.assertIn(e["target"], port_ids)
        self.assertEqual(len({e["id"] for e in es}), len(es))

    def test_hierarchy_data_is_attached_for_popups(self):
        shelf7 = next(s for s in data(self.payload, "shelf") if s["host_index"] == 7)
        self.assertEqual(shelf7["child_name"], "n300_lb")
        self.assertEqual(shelf7["logical_path"], ["pod_2", "mesh_4"])
        self.assertEqual(shelf7["node_descriptor_type"], "N300_LB")
        self.assertTrue(any(e.get("template_name") for e in edges(self.payload)))

    def test_metadata_marks_location_layout(self):
        self.assertEqual(self.payload["metadata"]["file_format"], "hierarchical")

    def test_host_count_mismatch_raises(self):
        short = "\n".join(re.findall(r"hosts: \{.*?\n\}", self.deploy, re.S)[:15])
        with self.assertRaisesRegex(DeploymentApplyError, "do not match"):
            build_location_view(self.cabling, short)

    def test_duplicate_hostname_raises(self):
        dup = self.deploy.replace("metal-wh-08", "metal-wh-18")
        with self.assertRaisesRegex(DeploymentApplyError, "hostname"):
            build_location_view(self.cabling, dup)

    def test_duplicate_location_raises(self):
        dup = self.deploy.replace("shelf_u: 28", "shelf_u: 32", 1)
        with self.assertRaisesRegex(DeploymentApplyError, "location"):
            build_location_view(self.cabling, dup)

    def test_markup_in_a_hostname_is_rejected(self):
        bad = self.deploy.replace("metal-wh-18", "<img src=x onerror=alert(1)>", 1)
        with self.assertRaisesRegex(DeploymentApplyError, "not allowed"):
            build_location_view(self.cabling, bad)

    def test_invalid_cabling_raises(self):
        with self.assertRaises(DeploymentApplyError):
            build_location_view("this is not a descriptor {", self.deploy)


if __name__ == "__main__":
    unittest.main()
