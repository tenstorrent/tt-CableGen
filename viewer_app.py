#!/usr/bin/env python3
"""Read-only CableGen viewer: a separate Flask app (own entry point, no editing routes).

Input is a cabling descriptor + deployment descriptor, supplied by value to ``POST /api/render``
(or later by postMessage from an embedding page). Nothing is stored. It deliberately does not import
``server.py`` or ``export_descriptors.py``, so it never needs the export toolchain.
"""
import argparse
import os
import re

from flask import Flask, jsonify, make_response, render_template, request

from descriptor_apply import DeploymentApplyError
from descriptor_view import build_location_view
from import_cabling import NetworkCablingCytoscapeVisualizer
from module_manifest import build_module_manifest

MAX_BODY_BYTES = 8 * 1024 * 1024
_PREFIX = re.compile(r"^/[A-Za-z0-9._~-]+(/[A-Za-z0-9._~-]+)*$")


class ForwardedPrefix:
    """Serve under a path prefix (e.g. SCM's /cablegen/): the proxy strips it and sends X-Forwarded-Prefix."""

    def __init__(self, wsgi_app):
        self.wsgi_app = wsgi_app

    def __call__(self, environ, start_response):
        prefix = environ.get("HTTP_X_FORWARDED_PREFIX", "").rstrip("/")
        if prefix and _PREFIX.match(prefix):
            environ["SCRIPT_NAME"] = prefix
        return self.wsgi_app(environ, start_response)


def create_app():
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = MAX_BODY_BYTES
    app.wsgi_app = ForwardedPrefix(app.wsgi_app)

    @app.after_request
    def headers(response):
        if request.path.startswith("/static/"):
            response.headers["Cache-Control"] = "private, no-cache"
        return response

    def node_configs():
        viz = NetworkCablingCytoscapeVisualizer()
        return {
            name.upper(): {
                "tray_count": cfg["tray_count"],
                "ports_per_tray": cfg["port_count"],
                "tray_layout": cfg["tray_layout"],
                "shelf_u_height": cfg.get("shelf_u_height", 1),
            }
            for name, cfg in viz.shelf_unit_configs.items()
        }

    @app.route("/")
    @app.route("/view")
    def view():
        version, imports = build_module_manifest(app)
        base = request.script_root  # "" or the proxy's prefix
        imports = {base + k: base + v for k, v in imports.items()}
        page = make_response(
            render_template(
                "viewer.html",
                node_configs=node_configs(),
                cache_version=version,
                module_imports=imports,
                base=base,
                embed=request.args.get("embed") == "1",
            )
        )
        page.cache_control.no_store = True
        return page

    @app.route("/api/render", methods=["POST"])
    def render():
        body = request.get_json(silent=True) or {}
        cabling, deployment = body.get("cabling_descriptor"), body.get("deployment_descriptor")
        if not isinstance(cabling, str) or not isinstance(deployment, str) or not cabling.strip() or not deployment.strip():
            return jsonify({"success": False, "error": "Both cabling_descriptor and deployment_descriptor (textproto strings) are required."}), 400
        try:
            data = build_location_view(cabling, deployment)
        except DeploymentApplyError as e:
            return jsonify({"success": False, "error": str(e)}), 422
        except Exception as e:  # malformed input must not 500 the pane
            return jsonify({"success": False, "error": f"Could not build the view: {e}"}), 422
        return jsonify({"success": True, "data": data})

    @app.route("/healthz")
    def healthz():
        return "ok"

    return app


app = create_app()

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="CableGen read-only viewer")
    parser.add_argument("-p", "--port", type=int, default=int(os.environ.get("PORT", 5002)))
    parser.add_argument("--host", default="0.0.0.0")
    args = parser.parse_args()
    app.run(host=args.host, port=args.port)
