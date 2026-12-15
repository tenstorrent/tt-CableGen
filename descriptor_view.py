"""Build the location-view graph for the read-only viewer from a cabling descriptor
and a deployment descriptor.

The editor reaches location view in the browser: it draws the descriptor's logical
hierarchy, stamps locations onto the shelves, then rebuilds hall/aisle/rack containers
(``locationModule.rebuildLocationViewFromCurrentGraph``). The viewer has no hierarchy
view, so the server builds the finished location graph instead:

1. parse the cabling descriptor (hosts, connections, node descriptors);
2. join it with the deployment descriptor by host_id (``hosts[host_id]``), giving every
   cable the same endpoint records a cabling guide CSV row carries;
3. feed those records to the existing CSV/"hierarchical" builder, which creates
   hall -> aisle -> rack -> shelf -> tray -> port, with ``host_index_override`` keeping the
   descriptor's host_id as the host index (so ids match the other modes);
4. add what only the descriptor knows: within-shelf (node descriptor) connections and the
   logical hierarchy (template, instance path) on shelves and edges, for the popups.
"""

import os
import re
import tempfile
from typing import Any, Dict, List, Tuple

from descriptor_apply import DeploymentApplyError, parse_deployment_hosts
from import_cabling import NetworkCablingCytoscapeVisualizer, edge_id_for


class _LocationViewVisualizer(NetworkCablingCytoscapeVisualizer):
    """CSV-style location builder that also creates the node descriptors' internal edges."""

    def __init__(self):
        super().__init__()
        self.internal_edge_targets: List[Tuple[str, str, int]] = []  # (shelf_id, node_type, host_id)

    def create_connection_edges(self):
        super().create_connection_edges()
        for shelf_id, node_type, host_id in self.internal_edge_targets:
            self._create_node_descriptor_internal_connections(shelf_id, node_type, host_id)


def _location_fields(host: Dict[str, Any], host_id: int) -> Dict[str, Any]:
    # Rack and shelf U 0 are real positions (e.g. the bottom U of a rack), and a proto3 default
    # is indistinguishable from an explicit 0, so nothing is rejected as "unset" here.
    rack = NetworkCablingCytoscapeVisualizer.normalize_rack(str(host["rack_num"]))
    shelf_u = NetworkCablingCytoscapeVisualizer.normalize_shelf_u(str(host["shelf_u"]))
    hostname = host["hostname"] or f"{host['hall']}{host['aisle']}{int(rack):02d}U{int(shelf_u):02d}"
    return {"hostname": hostname, "hall": host["hall"], "aisle": host["aisle"], "rack_num": rack, "shelf_u": shelf_u}


def build_location_view(cabling_textproto: str, deployment_textproto: str) -> Dict[str, Any]:
    """Return the visualization payload (``elements`` + ``metadata``) in location layout.

    Raises DeploymentApplyError when the two descriptors do not describe the same hosts,
    or two hosts share a hostname or location.
    """
    hosts = parse_deployment_hosts(deployment_textproto)

    with tempfile.NamedTemporaryFile(mode="w", suffix=".textproto", delete=False) as f:
        f.write(cabling_textproto)
        cabling_path = f.name
    try:
        viz = _LocationViewVisualizer()
        viz.file_format = "descriptor"
        try:
            parsed = viz.parse_cabling_descriptor(cabling_path)
        except ValueError as e:
            raise DeploymentApplyError(f"Invalid cabling descriptor: {e}") from e
    finally:
        try:
            os.unlink(cabling_path)
        except OSError:
            pass
    if not parsed:
        raise DeploymentApplyError("Failed to parse the cabling descriptor.")

    node_info = {n["host_id"]: n for n in viz.graph_hierarchy}
    if set(node_info) != set(range(len(hosts))):
        raise DeploymentApplyError(
            f"Cabling and deployment descriptors do not match: the cabling descriptor has {len(node_info)} hosts "
            f"(host_ids {min(node_info, default=0)}..{max(node_info, default=0)}) but the deployment descriptor lists {len(hosts)}."
        )

    # Join: one location record per host_id (hosts[] index).
    located = {host_id: _location_fields(hosts[host_id], host_id) for host_id in node_info}
    seen_names: Dict[str, int] = {}
    seen_places: Dict[Tuple[str, str, str, str], int] = {}
    for host_id, loc in located.items():
        place = (loc["hall"], loc["aisle"], loc["rack_num"], loc["shelf_u"])
        for seen, key, what in ((seen_names, loc["hostname"], "hostname"), (seen_places, place, "location")):
            if key in seen:
                raise DeploymentApplyError(f"Hosts {seen[key]} and {host_id} share the same {what} ({key}).")
            seen[key] = host_id

    def endpoint(port: Dict[str, Any]) -> Dict[str, Any]:
        host_id, tray, number = port["host_id"], port["tray_id"], port["port_id"]
        loc = located[host_id]
        label = f"{loc['hall']}{loc['aisle']}{loc['rack_num']}U{loc['shelf_u']}-{tray}-{number}"
        return {**loc, "tray": tray, "port": number, "label": label, "node_type": node_info[host_id]["node_type"]}

    connections = []
    for conn in viz.descriptor_connections:
        connections.append(
            viz.create_connection_object(
                endpoint(conn["port_a"]), endpoint(conn["port_b"]),
                cable_length="Unknown", cable_type=conn.get("cable_type") or "400G_AEC",
            )
        )

    # Switch the same visualizer from "descriptor" to the CSV location pipeline.
    viz.file_format = "hierarchical"
    viz.connections = connections
    viz.rack_units = {}
    for c in connections:
        viz._track_hierarchical_location(c["source"], c["destination"])
    for node_type in sorted({viz.normalize_node_type(n["node_type"]) for n in node_info.values()}):
        if node_type not in viz.shelf_unit_configs:
            viz.analyze_and_create_dynamic_config(node_type, connections)
    viz.set_shelf_unit_type(viz.normalize_node_type(node_info[min(node_info)]["node_type"]) if node_info else None)
    viz.host_index_override = {loc["hostname"]: host_id for host_id, loc in located.items()}
    viz.internal_edge_targets = [(str(h), n["node_type"], h) for h, n in sorted(node_info.items())]

    try:
        payload = viz.generate_visualization_data()
    except ValueError as e:  # e.g. duplicate hostnames detected by the builder
        raise DeploymentApplyError(str(e)) from e

    _attach_hierarchy(payload["elements"], node_info, viz.descriptor_connections)
    _reject_markup(payload["elements"])
    payload["metadata"]["file_format"] = "hierarchical"
    payload["metadata"]["source"] = "cabling+deployment descriptors"
    payload["metadata"]["unknown_node_types"] = sorted(getattr(viz, "unknown_node_types", []) or [])
    return payload


_MARKUP = re.compile(r"[<>]")


def _reject_markup(elements: List[Dict[str, Any]]) -> None:
    """The popups render descriptor strings (hostnames, template names) as HTML, so refuse markup characters."""
    def walk(value: Any, where: str) -> None:
        if isinstance(value, str):
            if _MARKUP.search(value):
                raise DeploymentApplyError(f"Descriptor value {value!r} ({where}) contains '<' or '>', which is not allowed.")
        elif isinstance(value, dict):
            for k, v in value.items():
                walk(v, k)
        elif isinstance(value, (list, tuple)):
            for v in value:
                walk(v, where)

    for element in elements:
        walk(element.get("data", {}), "data")


def _port_name(port: Dict[str, Any]) -> str:
    return f"{port['host_id']}:t{port['tray_id']}:p{port['port_id']}"


def _attach_hierarchy(elements: List[Dict[str, Any]], node_info: Dict[int, Dict[str, Any]],
                      descriptor_connections: List[Dict[str, Any]]) -> None:
    """Copy the logical hierarchy (known only to the cabling descriptor) onto shelves and edges."""
    by_link = {}
    for conn in descriptor_connections:
        by_link[edge_id_for(_port_name(conn["port_a"]), _port_name(conn["port_b"]))] = conn

    for element in elements:
        data = element.get("data", {})
        if "source" in data:
            conn = by_link.get(data.get("id"))
            if conn:
                data["template_name"] = conn.get("template_name")
                if "depth" in conn:
                    data["depth"] = conn["depth"]
        elif data.get("type") == "shelf" and data.get("host_index") in node_info:
            info = node_info[data["host_index"]]
            data["child_name"] = info["child_name"]
            data["logical_path"] = list(info["path"][:-1])
            data["node_descriptor_type"] = info["node_type"]
            data["is_synthetic_root_child"] = False
