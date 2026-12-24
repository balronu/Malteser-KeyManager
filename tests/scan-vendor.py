"""Check vendored file integrity and query OSV for the pinned upstream releases."""
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import Request, urlopen

root = Path(__file__).resolve().parents[1]
sbom = json.loads((root / "SBOM.cdx.json").read_text())
for component in sbom["components"]:
    for evidence in component["evidence"]["occurrences"]:
        name = evidence["location"]
        expected = next(item["value"] for item in component["properties"] if item["name"] == f"sha256:{name}")
        if sha256((root / name).read_bytes()).hexdigest() != expected:
            raise SystemExit(f"Integritätsprüfung fehlgeschlagen: {name}")
    data = {"package": {"ecosystem": "npm", "name": component["name"]}, "version": component["version"]}
    request = Request("https://api.osv.dev/v1/query", json.dumps(data).encode(), {"Content-Type": "application/json"})
    with urlopen(request, timeout=20) as response:
        findings = json.load(response).get("vulns", [])
    if findings:
        raise SystemExit(f"{component['name']}: " + ", ".join(item["id"] for item in findings))
    print(f"{component['name']} {component['version']}: Hashes bestätigt, keine OSV-Treffer")
