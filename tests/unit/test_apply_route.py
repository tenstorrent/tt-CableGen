"""The editor's /apply_deployment_descriptor route, now backed by descriptor_apply."""
import io
import json
import unittest

import server

DEPLOYMENT = """
hosts: { hall: "H1" aisle: "A" rack: 3 shelf_u: 10 node_type: "N300_LB_DEFAULT" host: "host-a" }
hosts: { hall: "H1" aisle: "B" rack: 4 shelf_u: 20 node_type: "N300_LB_DEFAULT" host: "host-b" }
"""


def cytoscape(*host_ids):
    return {"elements": [{"data": {"id": str(h), "type": "shelf", "host_index": h}} for h in host_ids]}


class ApplyRouteTests(unittest.TestCase):
    def setUp(self):
        self.client = server.app.test_client()

    def post(self, data, text=DEPLOYMENT, filename="d.textproto", with_data=True):
        form = {"deployment_file": (io.BytesIO(text.encode()), filename)}
        if with_data:
            form["cytoscape_data"] = json.dumps(data)
        return self.client.post("/apply_deployment_descriptor", data=form, content_type="multipart/form-data")

    def test_success_response_shape_is_unchanged(self):
        resp = self.post(cytoscape(0, 1))
        body = resp.get_json()
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(body["success"])
        self.assertEqual(body["updated_count"], 2)
        self.assertEqual(body["mismatches"], [])
        self.assertEqual(body["missing_host_ids"], [])
        self.assertIn("Successfully applied deployment descriptor to 2 hosts", body["message"])
        shelf = body["data"]["elements"][1]["data"]
        self.assertEqual((shelf["aisle"], shelf["rack_num"], shelf["hostname"]), ("B", 4, "host-b"))

    def test_editor_stays_lenient_about_extra_shelves(self):
        body = self.post(cytoscape(0, 1, 2)).get_json()
        self.assertTrue(body["success"])
        self.assertEqual(body["missing_host_ids"], [2])
        self.assertIn("Warnings", body["message"])

    def test_non_textproto_is_rejected(self):
        body = self.post(cytoscape(0), filename="d.csv").get_json()
        self.assertFalse(body["success"])

    def test_missing_cytoscape_data_is_400(self):
        resp = self.post(None, with_data=False)
        self.assertEqual(resp.status_code, 400)

    def test_unparseable_descriptor_reports_an_error(self):
        resp = self.post(cytoscape(0), text="hosts: { bogus: 1 }")
        body = resp.get_json()
        self.assertFalse(body["success"])
        self.assertIn("Error applying deployment descriptor", body["error"])


if __name__ == "__main__":
    unittest.main()
