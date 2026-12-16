"""Apply a deployment descriptor to cabling-descriptor Cytoscape data.

The cabling descriptor and the deployment descriptor are coupled by index:
host_id N in the cabling descriptor (stored on each shelf node as
``host_index`` / ``host_id``) is ``hosts[N]`` in the deployment descriptor.

This module is shared by the editor (``/apply_deployment_descriptor``) and the
read-only viewer. It deliberately does not import ``export_descriptors``, which
exits the process at import time when ``TT_METAL_HOME`` is unset; the
deployment protobuf is loaded lazily here and failures raise normal errors.
"""

import os
import sys
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

_deployment_pb2 = None
_text_format = None


class DeploymentApplyError(ValueError):
    """The deployment descriptor cannot be parsed or applied."""


@dataclass
class ApplyReport:
    updated_count: int = 0
    # {"host_id", "viz_hostname", "deploy_hostname"} for each differing hostname
    mismatches: List[Dict[str, Any]] = field(default_factory=list)
    # shelf host_ids that have no entry in the deployment descriptor
    missing_host_ids: List[Any] = field(default_factory=list)
    # {"kind": "hostname" | "location", "value", "host_ids"} for hosts that share a hostname or a location
    duplicates: List[Dict[str, Any]] = field(default_factory=list)
    # hosts in the deployment descriptor / shelf nodes carrying a host id
    deployment_host_count: int = 0
    shelf_host_count: int = 0

    @property
    def warnings(self) -> List[str]:
        warnings = []
        if self.missing_host_ids:
            warnings.append(
                f"{len(self.missing_host_ids)} host_id(s) from visualization not found in "
                f"deployment descriptor: {format_ids(self.missing_host_ids)}"
            )
        for duplicate in self.duplicates[:3]:
            warnings.append(
                f"Hosts {duplicate['host_ids']} share the same {duplicate['kind']} ({duplicate['value']})"
            )
        if len(self.duplicates) > 3:
            warnings.append(f"  ...and {len(self.duplicates) - 3} more shared hostnames or locations")
        if self.mismatches:
            warnings.append(
                f"{len(self.mismatches)} hostname mismatches detected "
                f"(host_id mapping used, but hostnames differ)"
            )
            for mismatch in self.mismatches[:3]:
                warnings.append(
                    f"  host_id={mismatch['host_id']}: viz='{mismatch['viz_hostname']}' "
                    f"vs deploy='{mismatch['deploy_hostname']}'"
                )
        return warnings

    def message(self) -> str:
        message = f"Successfully applied deployment descriptor to {self.updated_count} hosts"
        warnings = self.warnings
        if warnings:
            message += "<br><strong>⚠️ Warnings:</strong><br>" + "<br>".join(warnings)
        return message


def format_ids(ids, max_parts: int = 8) -> str:
    """Collapse runs of consecutive integers (3, 16-35, 40); past max_parts entries, end with "..." and the total."""
    ints = sorted({i for i in ids if isinstance(i, int)})
    others = sorted({str(i) for i in ids if not isinstance(i, int)})
    parts, start = [], None
    for i, value in enumerate(ints):
        if start is None:
            start = prev = value
        elif value == prev + 1:
            prev = value
        else:
            parts.append(str(start) if start == prev else f"{start}-{prev}" if prev > start + 1 else f"{start}, {prev}")
            start = prev = value
        if i == len(ints) - 1:
            parts.append(str(start) if start == prev else f"{start}-{prev}" if prev > start + 1 else f"{start}, {prev}")
    parts += others
    if len(parts) > max_parts:
        return ", ".join(parts[:max_parts]) + f", ... ({len(set(ids))} total)"
    return ", ".join(parts)


def _load_protobuf():
    """Import deployment_pb2 / text_format on first use."""
    global _deployment_pb2, _text_format
    if _deployment_pb2 is not None:
        return _deployment_pb2, _text_format

    tt_metal_home = os.environ.get("TT_METAL_HOME")
    if tt_metal_home:
        protobuf_dir = os.path.join(tt_metal_home, "build", "tools", "scaleout", "protobuf")
        if os.path.isdir(protobuf_dir) and protobuf_dir not in sys.path:
            sys.path.insert(0, protobuf_dir)
    try:
        import deployment_pb2
        from google.protobuf import text_format
    except ImportError as e:
        raise DeploymentApplyError(
            f"deployment_pb2 is not available ({e}). Set TT_METAL_HOME to a tt-metal "
            f"build that contains build/tools/scaleout/protobuf."
        ) from e
    _deployment_pb2, _text_format = deployment_pb2, text_format
    return _deployment_pb2, _text_format


def parse_deployment_hosts(deployment_textproto: str) -> List[Dict[str, Any]]:
    """Parse a deployment descriptor into per-host location dicts, in ``hosts[]`` order.

    The list index is the host_id.
    """
    deployment_pb2, text_format = _load_protobuf()
    deployment_desc = deployment_pb2.DeploymentDescriptor()
    try:
        text_format.Parse(deployment_textproto, deployment_desc)
    except text_format.ParseError as e:
        raise DeploymentApplyError(f"Invalid deployment descriptor: {e}") from e

    hosts = []
    for host in deployment_desc.hosts:
        hosts.append(
            {
                "hall": host.hall if host.hall else "",
                "aisle": host.aisle if host.aisle else "",
                "rack_num": host.rack if host.rack else 0,
                "shelf_u": host.shelf_u if host.shelf_u else 0,
                "hostname": host.host.strip() if host.host else "",
                "node_type": host.node_type.strip() if host.node_type else "",
            }
        )
    return hosts


def _hardware_type(node_type: Optional[str]) -> str:
    """A node type as written, for comparing a shelf with a deployment host.

    The only aliasing is the importer's ``BH_GALAXY`` -> ``BH_GALAXY_REV_AB``. There is no suffix
    handling: ``..._TORUS`` and ``..._DEFAULT`` types only match themselves.
    """
    t = (node_type or "").strip().upper()
    return "BH_GALAXY_REV_AB" if t == "BH_GALAXY" else t


_MARKUP = re.compile(r"[<>]")


def _reject_markup(hosts: List[Dict[str, Any]]) -> None:
    """Popups render hostnames and locations as HTML, so refuse markup characters in them."""
    for host_id, host in enumerate(hosts):
        for key in ("hostname", "hall", "aisle", "node_type"):
            value = host.get(key)
            if isinstance(value, str) and _MARKUP.search(value):
                raise DeploymentApplyError(
                    f"Deployment descriptor host {host_id}: {key} {value!r} contains '<' or '>', which is not allowed."
                )


def _find_duplicates(shelves: List[Dict[str, Any]], hosts: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Hosts that would share a hostname or a hall/aisle/rack/shelf U, among the hosts the shelves map to."""
    seen: Dict[Any, List[Any]] = {}
    for shelf in shelves:
        host_id = _shelf_host_id(shelf)
        if not (isinstance(host_id, int) and 0 <= host_id < len(hosts)):
            continue
        host = hosts[host_id]
        if host["hostname"]:
            seen.setdefault(("hostname", host["hostname"]), []).append(host_id)
        place = (host["hall"], host["aisle"], host["rack_num"], host["shelf_u"])
        seen.setdefault(("location", place), []).append(host_id)
    duplicates = []
    for (kind, key), ids in seen.items():
        if len(ids) > 1:
            value = key if kind == "hostname" else "/".join(str(part) for part in key)
            duplicates.append({"kind": kind, "value": value, "host_ids": sorted(ids)})
    return sorted(duplicates, key=lambda d: d["host_ids"])


def _check_node_types(shelves: List[Dict[str, Any]], hosts: List[Dict[str, Any]]) -> None:
    """Raise when a deployment host is different hardware than the shelf mapped to it."""
    bad = []
    for shelf in shelves:
        host_id = _shelf_host_id(shelf)
        if not (isinstance(host_id, int) and 0 <= host_id < len(hosts)):
            continue
        want = _hardware_type(shelf.get("shelf_node_type") or shelf.get("node_type"))
        have = _hardware_type(hosts[host_id]["node_type"])
        if want and have and want != have:
            bad.append((host_id, want, have))
    if bad:
        pairs = sorted({(w, h) for _, w, h in bad})
        kinds = ", ".join(f"cabling {w} vs deployment {h}" for w, h in pairs[:3])
        raise DeploymentApplyError(
            f"Cabling and deployment descriptors are for different node types ({kinds}); "
            f"{len(bad)} of {len(hosts)} hosts differ."
        )


def _shelf_host_id(node_data: Dict[str, Any]) -> Optional[Any]:
    host_id = node_data.get("host_index")
    if host_id is None:
        host_id = node_data.get("host_id")
    return host_id


def apply_deployment(
    cytoscape_data: Dict[str, Any],
    deployment_textproto: str,
    strict: bool = False,
) -> ApplyReport:
    """Stamp location and hostname from the deployment descriptor onto shelf nodes.

    ``cytoscape_data`` is modified in place. The hostname always comes from the
    deployment descriptor (it is a deployment property, not a logical one); a
    differing existing hostname is only reported.

    With ``strict=False`` (the editor) shelves missing from the deployment
    descriptor are reported as warnings. With ``strict=True`` (the viewer) any
    host-count mismatch or unmatched shelf raises ``DeploymentApplyError``
    before anything is modified.
    """
    if not cytoscape_data or "elements" not in cytoscape_data:
        raise DeploymentApplyError("Invalid cytoscape data")

    hosts = parse_deployment_hosts(deployment_textproto)
    report = ApplyReport(deployment_host_count=len(hosts))

    shelves = []
    for element in cytoscape_data.get("elements", []):
        data = element.get("data", {})
        if "source" in data:  # edge
            continue
        if data.get("type") == "shelf":
            shelves.append(data)
            if _shelf_host_id(data) is not None:
                report.shelf_host_count += 1

    _reject_markup(hosts)
    _check_node_types(shelves, hosts)
    report.duplicates = _find_duplicates(shelves, hosts)

    if strict:
        if report.duplicates:
            first = report.duplicates[0]
            raise DeploymentApplyError(
                f"Hosts {first['host_ids']} share the same {first['kind']} ({first['value']})."
            )
        unmatched = sorted(
            {
                h
                for h in (_shelf_host_id(s) for s in shelves)
                if h is not None and not (isinstance(h, int) and 0 <= h < len(hosts))
            },
            key=str,
        )
        if report.shelf_host_count != len(hosts) or unmatched:
            detail = f"the cabling descriptor has {report.shelf_host_count} hosts but the deployment descriptor lists {len(hosts)}"
            if unmatched:
                detail += f"; {len(unmatched)} host_id(s) with no deployment entry: {format_ids(unmatched)}"
            raise DeploymentApplyError(
                f"Cabling and deployment descriptors do not match: {detail}."
            )

    for node_data in shelves:
        host_id = _shelf_host_id(node_data)
        if host_id is None:
            continue
        if not (isinstance(host_id, int) and 0 <= host_id < len(hosts)):
            report.missing_host_ids.append(host_id)
            continue

        location = hosts[host_id]
        node_data["hall"] = location["hall"]
        node_data["aisle"] = location["aisle"]
        node_data["rack_num"] = location["rack_num"]
        node_data["shelf_u"] = location["shelf_u"]

        deploy_hostname = location["hostname"]
        if deploy_hostname:
            viz_hostname = (node_data.get("hostname") or "").strip()
            if viz_hostname and viz_hostname != deploy_hostname:
                report.mismatches.append(
                    {
                        "host_id": host_id,
                        "viz_hostname": viz_hostname,
                        "deploy_hostname": deploy_hostname,
                    }
                )
            node_data["hostname"] = deploy_hostname

        report.updated_count += 1

    return report
