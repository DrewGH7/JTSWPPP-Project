"""
mediamtx_rtsp.py
----------------
A simple Python interface for managing RTSP paths on a MediaMTX server
via its HTTP API (default port: 9997).

MediaMTX API docs: https://bluenviron.github.io/mediamtx/#tag/paths
"""

import requests
from typing import Optional


# ---------------------------------------------------------------------------
# Client
# ---------------------------------------------------------------------------

class MediaMTXClient:
    """
    Thin wrapper around the MediaMTX HTTP API.

    Args:
        host: Hostname or IP of the MediaMTX server (default: localhost).
        port: MediaMTX API port (default: 9997).
    """

    def __init__(self, host: str = "localhost", port: int = 9997):
        self.base_url = f"http://{host}:{port}/v3"

    def _url(self, *parts: str) -> str:
        """Build a full API URL from path parts."""
        return "/".join([self.base_url] + list(parts))

    def _handle(self, response: requests.Response) -> dict:
        """
        Raise an exception for 4xx/5xx responses, otherwise return JSON.
        Returns an empty dict when the server sends no body (e.g. 200 OK on delete).
        """
        response.raise_for_status()
        if response.content:
            return response.json()
        return {}


    # -----------------------------------------------------------------------
    # READ
    # -----------------------------------------------------------------------

    def list_paths(self) -> list[dict]:
        """
        Return a list of all configured paths.

        Each item contains the path name plus live stats such as
        whether a source is currently publishing.
        """
        resp = requests.get(self._url("paths", "list"))
        data = self._handle(resp)
        # The API returns {"items": [...], "pageCount": N}
        return data.get("items", [])

    def get_path(self, name: str) -> dict:
        """
        Fetch details for a single path by name.

        Args:
            name: The path name (e.g. "live/cam1").

        Returns:
            A dict with path configuration and live stats.
        """
        resp = requests.get(self._url("paths", "get", name))
        return self._handle(resp)


    # -----------------------------------------------------------------------
    # CREATE / UPDATE
    # -----------------------------------------------------------------------

    def add_path(self, name: str, config: Optional[dict] = None) -> dict:
        """
        Add a new path with optional configuration.

        Args:
            name:   The path name (e.g. "live/cam1").
            config: A dict of MediaMTX path settings.  Pass None (or omit)
                    to create a path with all defaults.

        Common config keys (all optional):
            source           – RTSP/RTMP/HLS URL for a pull source, or
                               "publisher" to accept a push source.
            sourceOnDemand   – bool; only connect to source when a reader arrives.
            record           – bool; enable recording for this path.
            maxReaders       – int; cap simultaneous readers (0 = unlimited).
            publishUser      – username required to publish to this path.
            publishPass      – password required to publish to this path.
            readUser         – username required to read from this path.
            readPass         – password required to read from this path.

        Returns:
            The created path configuration as returned by the server.
        """
        resp = requests.post(
            self._url("config", "paths", "add", name),
            json=config or {},
        )
        return self._handle(resp)

    def update_path(self, name: str, config: dict) -> dict:
        """
        Partially update an existing path's configuration (HTTP PATCH).

        Only the keys present in `config` are changed; everything else
        keeps its current value.

        Args:
            name:   The path name to update.
            config: Dict containing only the fields you want to change.

        Returns:
            The updated path configuration.
        """
        resp = requests.patch(
            self._url("config", "paths", "patch", name),
            json=config,
        )
        return self._handle(resp)

    def replace_path(self, name: str, config: dict) -> dict:
        """
        Fully replace an existing path's configuration (HTTP POST).

        All fields not present in `config` revert to their defaults.
        Use update_path() if you only want to change specific keys.

        Args:
            name:   The path name to replace.
            config: Complete configuration dict.

        Returns:
            The new path configuration.
        """
        resp = requests.post(
            self._url("config", "paths", "replace", name),
            json=config,
        )
        return self._handle(resp)


    # -----------------------------------------------------------------------
    # DELETE
    # -----------------------------------------------------------------------

    def remove_path(self, name: str) -> None:
        """
        Remove a path from the MediaMTX configuration.

        Args:
            name: The path name to delete (e.g. "live/cam1").
        """
        resp = requests.delete(self._url("config", "paths", "delete", name))
        self._handle(resp)  # raises on error, returns nothing on success


    # -----------------------------------------------------------------------
    # CONVENIENCE HELPERS
    # -----------------------------------------------------------------------

    def set_pull_source(self, name: str, rtsp_url: str,
                        on_demand: bool = True) -> dict:
        """
        Shortcut: configure a path to pull from an upstream RTSP URL.

        Args:
            name:      Path name (e.g. "cameras/entrance").
            rtsp_url:  Full RTSP URL to pull from
                       (e.g. "rtsp://192.168.1.10:554/stream").
            on_demand: If True, only connect when a reader is present.

        Returns:
            The updated path configuration.
        """
        return self.update_path(name, {
            "source": rtsp_url,
            "sourceOnDemand": on_demand,
        })

    def set_auth(self, name: str,
                 publish_user: str = "", publish_pass: str = "",
                 read_user: str = "",   read_pass: str = "") -> dict:
        """
        Shortcut: set publish and/or read credentials on a path.

        Pass empty strings for credentials you do not want to change.

        Args:
            name:         Path name.
            publish_user: Username required to publish (push a stream).
            publish_pass: Password required to publish.
            read_user:    Username required to read (pull a stream).
            read_pass:    Password required to read.

        Returns:
            The updated path configuration.
        """
        config = {}
        if publish_user:
            config["publishUser"] = publish_user
        if publish_pass:
            config["publishPass"] = publish_pass
        if read_user:
            config["readUser"] = read_user
        if read_pass:
            config["readPass"] = read_pass
        return self.update_path(name, config)

    def path_exists(self, name: str) -> bool:
        """
        Return True if a path with the given name is currently active.

        Uses list_paths() so no extra API call is made beyond listing.
        """
        names = {p.get("name") for p in self.list_paths()}
        return name in names


# ---------------------------------------------------------------------------
# Quick demo / manual test  (python mediamtx_rtsp.py)
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    client = MediaMTXClient(host="localhost", port=9997)

    # --- List all current paths ---
    print("=== Current paths ===")
    for path in client.list_paths():
        print(f"  {path.get('name')} — ready: {path.get('ready')}")

    # --- Add a new path that accepts a pushed stream ---
    print("\n=== Adding path 'live/cam1' ===")
    client.add_path("live/cam1", {
        "source": "publisher",   # someone will push to us
        "maxReaders": 10,
    })
    print("  Added.")

    # --- Update it to require a publish password ---
    print("\n=== Securing 'live/cam1' with publish credentials ===")
    client.set_auth("live/cam1", publish_user="admin", publish_pass="secret")
    print("  Credentials set.")

    # --- Add a path that pulls from an upstream camera ---
    print("\n=== Adding pull-source path 'cameras/entrance' ===")
    client.add_path("cameras/entrance")
    client.set_pull_source(
        "cameras/entrance",
        rtsp_url="rtsp://192.168.1.50:554/stream",
        on_demand=True,
    )
    print("  Pull source configured.")

    # --- Inspect a path ---
    print("\n=== Details for 'live/cam1' ===")
    info = client.get_path("live/cam1")
    print(f"  {info}")

    # --- Remove a path ---
    print("\n=== Removing 'live/cam1' ===")
    client.remove_path("live/cam1")
    print("  Removed.")
    print(f"  Still exists? {client.path_exists('live/cam1')}")
