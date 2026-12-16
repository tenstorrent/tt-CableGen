"""/load_external_descriptors (cabling + deployment by URL) and the shared fetch helpers behind /load_external_file."""
import os
import unittest
from unittest import mock

import server

HERE = os.path.dirname(__file__)
CABLING = os.path.join(HERE, "..", "..", "defined_topologies", "CablingDescriptors",
                       "BH_GALAXY_REV_AB_big_mesh_4x32_torus-2d.textproto")


def deployment(n):
    return "".join(
        f'hosts {{ host: "h{i}" hall: "H1" aisle: "A" rack: {i // 2 + 1} shelf_u: {(i % 2) * 10 + 10} }}\n'
        for i in range(n)
    )


def fake_fetch(files):
    """Stand-in for server._fetch_external: url -> (content, filename)."""
    def fetch(url, filename=None):
        if url not in files:
            raise server.ExternalFetchError("Failed to fetch file: 404", 500)
        content, name = files[url]
        return content, name, url
    return fetch


class ExternalDescriptorsTests(unittest.TestCase):
    def setUp(self):
        self.client = server.app.test_client()
        with open(CABLING, "rb") as f:
            self.cabling = f.read()

    def get(self, files, **args):
        with mock.patch.object(server, "_fetch_external", fake_fetch(files)):
            return self.client.get("/load_external_descriptors", query_string=args)

    def files(self, hosts=4):
        return {
            "http://x/c.textproto": (self.cabling, "c.textproto"),
            "http://x/d.textproto": (deployment(hosts).encode(), "d.textproto"),
        }

    def test_combines_the_pair_into_a_located_graph(self):
        resp = self.get(self.files(), cabling="http://x/c.textproto", deployment="http://x/d.textproto")
        body = resp.get_json()
        self.assertEqual(resp.status_code, 200, body)
        self.assertTrue(body["success"])
        self.assertEqual(body["updated_count"], 4)
        shelves = [e["data"] for e in body["data"]["elements"] if e["data"].get("type") == "shelf"]
        self.assertEqual(len(shelves), 4)
        self.assertTrue(all(s.get("hall") == "H1" and s.get("hostname") for s in shelves))
        self.assertIn("c.textproto", body["message"])

    def test_host_count_mismatch_is_an_error(self):
        for hosts in (3, 5):
            resp = self.get(self.files(hosts), cabling="http://x/c.textproto", deployment="http://x/d.textproto")
            body = resp.get_json()
            self.assertEqual(resp.status_code, 500, body)
            self.assertFalse(body["success"])
            self.assertIn("do not match", body["error"])
            self.assertIn("has 4 hosts but the deployment descriptor lists %d" % hosts, body["error"])

    def test_both_arguments_are_required(self):
        for args in ({"cabling": "http://x/c.textproto"}, {"deployment": "http://x/d.textproto"}, {}):
            self.assertEqual(self.get(self.files(), **args).status_code, 400)

    def test_a_fetch_failure_names_the_descriptor(self):
        resp = self.get({}, cabling="http://x/c.textproto", deployment="http://x/d.textproto")
        self.assertEqual(resp.status_code, 500)
        self.assertIn("Cabling descriptor", resp.get_json()["error"])

    def test_a_deployment_for_different_hardware_is_an_error(self):
        files = self.files()
        files["http://x/d.textproto"] = (
            deployment(4).replace('hall: "H1"', 'node_type: "BH_GALAXY_REV_C" hall: "H1"').encode(),
            "d.textproto",
        )
        resp = self.get(files, cabling="http://x/c.textproto", deployment="http://x/d.textproto")
        body = resp.get_json()
        self.assertFalse(body["success"])
        self.assertIn("different node types", body["error"])
        self.assertIn("BH_GALAXY_REV_AB", body["error"])

    def test_an_unreadable_deployment_descriptor_is_an_error(self):
        files = self.files()
        files["http://x/d.textproto"] = (b"hosts: { bogus: 1 }", "d.textproto")
        resp = self.get(files, cabling="http://x/c.textproto", deployment="http://x/d.textproto")
        body = resp.get_json()
        self.assertFalse(body["success"])
        self.assertIn("deployment descriptor", body["error"].lower())

    def test_a_csv_cabling_file_is_rejected(self):
        files = self.files()
        files["http://x/c.csv"] = (b"a,b", "c.csv")
        resp = self.get(files, cabling="http://x/c.csv", deployment="http://x/d.textproto")
        self.assertEqual(resp.status_code, 400)

    def test_load_external_file_still_loads_a_cabling_descriptor(self):
        files = {"http://x/c.textproto": (self.cabling, "c.textproto")}
        with mock.patch.object(server, "_fetch_external", fake_fetch(files)):
            body = self.client.get("/load_external_file", query_string={"url": "http://x/c.textproto"}).get_json()
        self.assertTrue(body["success"])
        self.assertEqual(body["file_type"], "textproto")

    def test_load_external_file_keeps_its_url_validation(self):
        self.assertEqual(self.client.get("/load_external_file").status_code, 400)
        resp = self.client.get("/load_external_file", query_string={"url": "ftp://x/c.textproto"})
        self.assertEqual(resp.status_code, 400)
        self.assertIn("http or https", resp.get_json()["error"])


if __name__ == "__main__":
    unittest.main()
