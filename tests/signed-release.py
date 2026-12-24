"""Add the release manifest and detached RSA/SHA-256 signature to a runtime ZIP."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from zipfile import ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output", type=Path)
parser.add_argument("--key", required=True, type=Path)
parser.add_argument("--min-installed", default="5.1.0")
parser.add_argument("--notes", type=Path, default=root / "CHANGELOG.md")
args = parser.parse_args()
version = json.loads((root / "version.json").read_text())["version"]
stable = r"(?:0|[1-9][0-9]{0,3})(?:\.(?:0|[1-9][0-9]{0,3})){2}"
if not re.fullmatch(stable, version) or not re.fullmatch(stable, args.min_installed):
    sys.exit("Die Versionen müssen Stable-Versionsnummern sein.")
public = subprocess.check_output(["openssl", "pkey", "-in", str(args.key), "-pubout"])
if public.decode().strip() not in (root / "update-trust.php").read_text():
    sys.exit("Der Signaturschlüssel passt nicht zu den mitgelieferten öffentlichen Schlüsseln.")

with tempfile.TemporaryDirectory() as work:
    package = Path(work) / "runtime.zip"
    subprocess.run([sys.executable, "-O", root / "tests/package.py", package], check=True)
    with ZipFile(package) as archive:
        files = {name: archive.read(name) for name in sorted(archive.namelist())}
    manifest = {
        "format": 1, "application": "malteser-keymanager", "channel": "stable",
        "version": version, "minInstalled": args.min_installed, "stateSchema": 1,
        "changes": args.notes.read_text().split("\n## ", 2)[1][:6000],
        "files": {name: {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()} for name, data in files.items()},
    }
    raw = json.dumps(manifest, ensure_ascii=False, sort_keys=True, indent=2).encode() + b"\n"
    sig = base64.b64encode(subprocess.check_output(
        ["openssl", "dgst", "-sha256", "-sign", str(args.key)], input=raw
    )) + b"\n"
    args.output.mkdir(parents=True, exist_ok=True)
    prefix = f"Malteser_KeyManager_{version}"
    (args.output / f"{prefix}_UpdateManifest.json").write_bytes(raw)
    (args.output / f"{prefix}_UpdateManifest.sig").write_bytes(sig)
    with ZipFile(args.output / f"{prefix}_Stable.zip", "w") as archive:
        files |= {"update-manifest.json": raw, "update-manifest.sig": sig}
        for name, data in sorted(files.items()):
            entry = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data)
