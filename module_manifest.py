"""Versioned import map for the ES-module frontend, shared by the editor and the viewer."""
import hashlib
from pathlib import Path


def build_module_manifest(app):
    """Version the entire module graph, including relative imports.

    Production workers build this once; debug requests see local edits.
    """
    if not app.debug and hasattr(app, "_module_manifest"):
        return app._module_manifest
    root = Path(app.static_folder) / "js"
    files = sorted(root.rglob("*.js"))
    digest = hashlib.sha256()
    for path in files:
        digest.update(path.relative_to(root).as_posix().encode())
        digest.update(path.read_bytes())
    version = digest.hexdigest()[:20]
    imports = {
        "/static/js/" + path.relative_to(root).as_posix():
        "/static/js/" + path.relative_to(root).as_posix() + "?v=" + version
        for path in files
    }
    result = (version, imports)
    if not app.debug:
        app._module_manifest = result
    return result
