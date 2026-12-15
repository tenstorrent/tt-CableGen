"""Routes of the read-only viewer app."""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)

from viewer_app import create_app  # noqa: E402

CAB = os.path.join(ROOT, "defined_topologies/CablingDescriptors/cabling_descriptor_closetbox.textproto")
DEP = os.path.join(ROOT, "defined_topologies/DeploymentDescriptors/deployment_descriptor_closetbox.textproto")


def read(path):
    with open(path) as f:
        return f.read()


class ViewerAppTest(unittest.TestCase):
    def setUp(self):
        self.client = create_app().test_client()

    def test_render_returns_location_graph(self):
        r = self.client.post("/api/render", json={"cabling_descriptor": read(CAB), "deployment_descriptor": read(DEP)})
        self.assertEqual(r.status_code, 200)
        body = r.get_json()
        self.assertTrue(body["success"])
        types = [e["data"].get("type") for e in body["data"]["elements"]]
        self.assertEqual(types.count("shelf"), 16)
        self.assertEqual(types.count("rack"), 2)

    def test_render_requires_both_descriptors(self):
        for payload in ({}, {"cabling_descriptor": read(CAB)}, {"deployment_descriptor": read(DEP)},
                        {"cabling_descriptor": "", "deployment_descriptor": read(DEP)}):
            r = self.client.post("/api/render", json=payload)
            self.assertEqual(r.status_code, 400, payload.keys())
            self.assertFalse(r.get_json()["success"])

    def test_mismatched_descriptors_are_a_422_with_a_message(self):
        short = "hosts: { hall: \"H\" aisle: \"A\" rack: 1 shelf_u: 1 node_type: \"N300_LB_DEFAULT\" host: \"h\" }"
        r = self.client.post("/api/render", json={"cabling_descriptor": read(CAB), "deployment_descriptor": short})
        self.assertEqual(r.status_code, 422)
        self.assertIn("do not match", r.get_json()["error"])

    def test_garbage_is_a_422_not_a_500(self):
        r = self.client.post("/api/render", json={"cabling_descriptor": "not {{ textproto", "deployment_descriptor": read(DEP)})
        self.assertEqual(r.status_code, 422)

    def test_page_is_read_only_and_has_no_editor_sidebar(self):
        html = self.client.get("/view").get_data(as_text=True)
        self.assertIn("window.CABLEGEN_READ_ONLY = true", html)
        self.assertIn("js/viewer.js", html)
        self.assertNotIn('id="initializationSection"', html)
        self.assertNotIn("Add Node", html)

    def test_page_has_fold_and_filter_controls(self):
        html = self.client.get("/view").get_data(as_text=True)
        for control in ("vtCollapse", "vtExpand", "vtFit", "vtLayout", "vtUp", "vtDown", "vtGroupLabel", "vtFilterBtn", "vtTabLocation", "vtTabHierarchy", "vtReset"):
            self.assertIn(f'id="{control}"', html)

    def test_embed_flag_hides_the_standalone_bar(self):
        self.assertIn('class="embed"', self.client.get("/view?embed=1").get_data(as_text=True))
        self.assertNotIn('class="embed"', self.client.get("/view").get_data(as_text=True))

    def test_works_under_a_proxy_prefix(self):
        html = self.client.get("/view?embed=1", headers={"X-Forwarded-Prefix": "/cablegen"}).get_data(as_text=True)
        self.assertIn('window.CABLEGEN_BASE = "/cablegen"', html)
        self.assertIn('src="/cablegen/static/js/viewer.js', html)
        self.assertIn('"/cablegen/static/js/config/constants.js": "/cablegen/static/js/config/constants.js?v=', html)
        self.assertIn('href="/cablegen/static/img/favicon.ico"', html)

    def test_no_prefix_means_root_urls(self):
        html = self.client.get("/view").get_data(as_text=True)
        self.assertIn('window.CABLEGEN_BASE = ""', html)
        self.assertIn('src="/static/js/viewer.js', html)

    def test_a_hostile_prefix_header_is_ignored(self):
        for bad in ('//evil.example', '/a"b', '/<script>', 'http://x'):
            html = self.client.get("/view", headers={"X-Forwarded-Prefix": bad}).get_data(as_text=True)
            self.assertIn('window.CABLEGEN_BASE = ""', html, bad)

    def test_editor_routes_do_not_exist(self):
        for path in ("/upload_csv", "/apply_deployment_descriptor", "/export_cabling_descriptor", "/generate_cabling_guide"):
            self.assertEqual(self.client.post(path).status_code, 404, path)

    def test_oversized_body_is_rejected(self):
        r = self.client.post("/api/render", data=b"x" * (9 * 1024 * 1024), content_type="application/json")
        self.assertEqual(r.status_code, 413)


if __name__ == "__main__":
    unittest.main()
