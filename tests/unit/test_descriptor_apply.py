"""Deployment descriptor application: shared by the editor and the viewer."""
import copy
import unittest

from descriptor_apply import DeploymentApplyError, apply_deployment, parse_deployment_hosts

TWO_HOSTS = """
hosts: { hall: "H1" aisle: "A" rack: 3 shelf_u: 10 node_type: "N300_LB_DEFAULT" host: "host-a" }
hosts: { hall: "H1" aisle: "B" rack: 4 shelf_u: 20 node_type: "N300_LB_DEFAULT" host: "host-b" }
"""


def shelf(host_id, hostname="", key="host_index"):
    return {"data": {"id": str(host_id), "type": "shelf", key: host_id, "hostname": hostname}}


def graph(*shelves):
    edge = {"data": {"id": "e", "source": "0:t1:p1", "target": "1:t1:p1"}}
    return {"elements": [*shelves, {"data": {"id": "0:t1", "type": "tray"}}, edge]}


def shelf_data(data, host_id):
    return next(e["data"] for e in data["elements"] if e["data"].get("id") == str(host_id))


class ParseTests(unittest.TestCase):
    def test_hosts_are_returned_in_file_order(self):
        hosts = parse_deployment_hosts(TWO_HOSTS)
        self.assertEqual([h["hostname"] for h in hosts], ["host-a", "host-b"])
        self.assertEqual(hosts[1]["aisle"], "B")
        self.assertEqual(hosts[1]["rack_num"], 4)

    def test_invalid_textproto_raises_apply_error(self):
        with self.assertRaises(DeploymentApplyError):
            parse_deployment_hosts("hosts: { not_a_field: 1 }")


class ApplyTests(unittest.TestCase):
    def test_matched_pair_stamps_location_and_hostname(self):
        data = graph(shelf(0), shelf(1))
        report = apply_deployment(data, TWO_HOSTS)
        self.assertEqual(report.updated_count, 2)
        self.assertEqual(report.warnings, [])
        s1 = shelf_data(data, 1)
        self.assertEqual(
            (s1["hall"], s1["aisle"], s1["rack_num"], s1["shelf_u"], s1["hostname"]),
            ("H1", "B", 4, 20, "host-b"),
        )

    def test_only_shelf_nodes_and_not_edges_are_touched(self):
        data = graph(shelf(0), shelf(1))
        before_edge = copy.deepcopy(data["elements"][-1])
        apply_deployment(data, TWO_HOSTS)
        self.assertEqual(data["elements"][-1], before_edge)
        self.assertNotIn("hall", data["elements"][2]["data"])

    def test_host_id_field_is_used_when_host_index_is_absent(self):
        data = graph(shelf(0, key="host_id"), shelf(1, key="host_id"))
        self.assertEqual(apply_deployment(data, TWO_HOSTS).updated_count, 2)

    def test_hostname_mismatch_is_a_warning_and_deployment_name_wins(self):
        data = graph(shelf(0, hostname="old-name"), shelf(1))
        report = apply_deployment(data, TWO_HOSTS)
        self.assertEqual(shelf_data(data, 0)["hostname"], "host-a")
        self.assertEqual(
            report.mismatches,
            [{"host_id": 0, "viz_hostname": "old-name", "deploy_hostname": "host-a"}],
        )
        self.assertTrue(any("hostname mismatches" in w for w in report.warnings))
        self.assertIn("Warnings", report.message())

    def test_lenient_mode_reports_shelves_missing_from_deployment(self):
        data = graph(shelf(0), shelf(1), shelf(2))
        report = apply_deployment(data, TWO_HOSTS)
        self.assertEqual(report.updated_count, 2)
        self.assertEqual(report.missing_host_ids, [2])
        self.assertNotIn("hall", shelf_data(data, 2))

    def test_invalid_cytoscape_data_raises(self):
        with self.assertRaises(DeploymentApplyError):
            apply_deployment({}, TWO_HOSTS)


class StrictModeTests(unittest.TestCase):
    def test_strict_accepts_a_matched_pair(self):
        data = graph(shelf(0), shelf(1))
        self.assertEqual(apply_deployment(data, TWO_HOSTS, strict=True).updated_count, 2)

    def test_strict_rejects_more_shelves_than_hosts_without_modifying_data(self):
        data = graph(shelf(0), shelf(1), shelf(2))
        snapshot = copy.deepcopy(data)
        with self.assertRaises(DeploymentApplyError) as ctx:
            apply_deployment(data, TWO_HOSTS, strict=True)
        self.assertIn("3 hosts", str(ctx.exception))
        self.assertIn("lists 2", str(ctx.exception))
        self.assertEqual(data, snapshot)

    def test_strict_rejects_fewer_shelves_than_hosts(self):
        with self.assertRaises(DeploymentApplyError):
            apply_deployment(graph(shelf(0)), TWO_HOSTS, strict=True)

    def test_strict_still_only_warns_on_hostname_mismatch(self):
        data = graph(shelf(0, hostname="old"), shelf(1))
        report = apply_deployment(data, TWO_HOSTS, strict=True)
        self.assertEqual(len(report.mismatches), 1)


if __name__ == "__main__":
    unittest.main()
