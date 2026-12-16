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


class NodeTypeTests(unittest.TestCase):
    @staticmethod
    def deploy(node_type):
        return f'hosts: {{ hall: "H" aisle: "A" rack: 1 shelf_u: 2 node_type: "{node_type}" host: "h" }}'

    @staticmethod
    def typed(node_type):
        s = shelf(0)
        s["data"]["shelf_node_type"] = node_type
        return graph(s)

    def test_different_hardware_is_rejected_and_nothing_is_modified(self):
        data = self.typed("BH_GALAXY_REV_C")
        with self.assertRaises(DeploymentApplyError) as ctx:
            apply_deployment(data, self.deploy("BH_GALAXY_REV_AB"))
        self.assertIn("different node types", str(ctx.exception))
        self.assertNotIn("hall", shelf_data(data, 0))

    def test_bare_bh_galaxy_is_rev_ab(self):
        self.assertEqual(apply_deployment(self.typed("BH_GALAXY_REV_AB"), self.deploy("BH_GALAXY")).updated_count, 1)

    def test_the_same_type_matches_ignoring_case_and_whitespace(self):
        data = self.typed("bh_galaxy_rev_ab ")
        self.assertEqual(apply_deployment(data, self.deploy("BH_GALAXY_REV_AB")).updated_count, 1)

    def test_suffixed_types_are_not_recognized_as_the_base_type(self):
        for shelf_type, deploy_type in [
            ("BH_GALAXY_REV_AB", "BH_GALAXY_REV_AB_XY_TORUS"),
            ("N300_LB", "N300_LB_DEFAULT"),
        ]:
            with self.subTest(shelf=shelf_type, deploy=deploy_type):
                with self.assertRaises(DeploymentApplyError):
                    apply_deployment(self.typed(shelf_type), self.deploy(deploy_type))

    def test_a_missing_node_type_on_either_side_is_not_checked(self):
        self.assertEqual(apply_deployment(graph(shelf(0)), self.deploy("BH_GALAXY_REV_C")).updated_count, 1)
        self.assertEqual(apply_deployment(self.typed("BH_GALAXY_REV_C"), self.deploy("")).updated_count, 1)


class SharedHostTests(unittest.TestCase):
    @staticmethod
    def hosts(*entries):
        return "\n".join(
            f'hosts: {{ hall: "{h}" aisle: "{a}" rack: {r} shelf_u: {u} host: "{name}" }}'
            for h, a, r, u, name in entries
        )

    def test_two_hosts_with_the_same_hostname_are_a_warning_in_the_editor(self):
        data = graph(shelf(0), shelf(1))
        report = apply_deployment(data, self.hosts(("H", "A", 1, 2, "same"), ("H", "A", 1, 4, "same")))
        self.assertEqual(report.updated_count, 2)
        self.assertEqual([(d["kind"], d["host_ids"]) for d in report.duplicates], [("hostname", [0, 1])])
        self.assertIn("share the same hostname (same)", "\n".join(report.warnings))

    def test_two_hosts_in_the_same_location_are_a_warning_in_the_editor(self):
        data = graph(shelf(0), shelf(1))
        report = apply_deployment(data, self.hosts(("H", "A", 1, 2, "a"), ("H", "A", 1, 2, "b")))
        self.assertEqual([(d["kind"], d["value"]) for d in report.duplicates], [("location", "H/A/1/2")])

    def test_strict_mode_rejects_duplicates_and_modifies_nothing(self):
        data = graph(shelf(0), shelf(1))
        with self.assertRaises(DeploymentApplyError) as ctx:
            apply_deployment(data, self.hosts(("H", "A", 1, 2, "same"), ("H", "A", 1, 4, "same")), strict=True)
        self.assertIn("share the same hostname", str(ctx.exception))
        self.assertNotIn("hall", shelf_data(data, 0))

    def test_hosts_the_shelves_do_not_use_are_not_compared(self):
        data = graph(shelf(0))
        report = apply_deployment(data, self.hosts(("H", "A", 1, 2, "a"), ("H", "A", 1, 2, "a")))
        self.assertEqual(report.duplicates, [])

    def test_markup_in_a_deployment_value_is_rejected(self):
        for field_value in ('host: "<img src=x>"', 'hall: "<b>"'):
            with self.subTest(field_value):
                text = f'hosts: {{ aisle: "A" rack: 1 shelf_u: 2 {field_value} }}'
                data = graph(shelf(0))
                with self.assertRaises(DeploymentApplyError) as ctx:
                    apply_deployment(data, text)
                self.assertIn("'<' or '>'", str(ctx.exception))
                self.assertNotIn("hall", shelf_data(data, 0))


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


class FormatIdsTests(unittest.TestCase):
    def test_lists_every_id_collapsing_runs(self):
        from descriptor_apply import format_ids
        self.assertEqual(format_ids(list(range(16, 36))), "16-35")
        self.assertEqual(format_ids([3, 1, 2, 7, 9, 10, 20, 21, 22]), "1-3, 7, 9, 10, 20-22")
        self.assertEqual(format_ids([5]), "5")
        self.assertEqual(format_ids([2, "x", 1]), "1, 2, x")
        self.assertEqual(format_ids([]), "")

    def test_a_long_scattered_list_is_cut_with_an_ellipsis(self):
        from descriptor_apply import format_ids
        text = format_ids(list(range(0, 60, 2)))
        self.assertTrue(text.endswith(", ... (30 total)"), text)
        self.assertTrue(text.startswith("0, 2, 4"), text)
