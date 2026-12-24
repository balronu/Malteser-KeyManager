"""Build the installable ZIP from an explicit runtime allowlist."""
from pathlib import Path
import json
import re
import sys
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_STORED

root = Path(__file__).resolve().parents[1]
subprocess.run([sys.executable,str(root / 'tests/worker-integrity.py')],check=True)
output = Path(sys.argv[1]).resolve()
items = (root / 'tests/package-files.txt').read_text().splitlines()
files = set(items)
if len(files) != len(items) or any(
    not n or n.startswith(('tests/','.github/')) or Path(n).is_absolute() or '..' in Path(n).parts for n in items
):
    sys.exit('Ungültige Paketdateiliste')
for folder in ('js', 'terminal', 'vendor'):
    for path in (root / folder).rglob('*'):
        if (path.is_symlink() or path.is_file()) and path.relative_to(root).as_posix() not in files:
            sys.exit(f'Unerwartete Betriebsdatei {path}')
for name in files:
    path = root / name
    if not path.is_file() or any(parent.is_symlink() for parent in [path, *path.parents] if parent != root.parent):
        sys.exit(f'Fehlende Datei oder symbolischer Link {name}')

def asset(container, value):
    path = (root / Path(container).parent / value).resolve()
    if path.is_dir():
        path /= 'index.html'
    if not path.is_relative_to(root) or path.relative_to(root).as_posix() not in files:
        sys.exit(f'Fehlende Ressource in {container} – {value}')

for worker in ('sw.js', 'terminal/sw.js'):
    source = (root / worker).read_text()
    if "CACHE_PREFIX+'5.0.4-arbeitsbereich'" not in source:
        sys.exit(f'Falsche Cache-Version in {worker}')
    for value in re.findall(r"'([.][.]?/[^']*)'", source.split('const ASSETS=')[1].split('];')[0]):
        asset(worker, value)
for name in files:
    if name.endswith('.webmanifest'):
        content = json.loads((root / name).read_text())
        if content['scope'] != './' or content['start_url'] != './':
            sys.exit(f'Ungültiger PWA-Geltungsbereich in {name}')
        for icon in content['icons']:
            asset(name, icon['src'])
    elif name.endswith('.html'):
        for value in re.findall(r'<script[^>]+\bsrc="([^"]+)"',(root/name).read_text()):
            asset(name, value)
    elif name.endswith('.mjs'):
        for value in re.findall(r"""(?:\bfrom\s+|\bimport\s*(?:\(\s*)?)['"](\.[^'"]+)['"]""",(root/name).read_text()):
            asset(name, value)
with ZipFile(output,'w',compression=ZIP_STORED) as archive:
    for name in sorted(files):
        entry=ZipInfo(name,(1980,1,1,0,0,0))
        entry.create_system=3
        entry.external_attr=0o100644 << 16
        archive.writestr(entry,(root/name).read_bytes())
with ZipFile(output) as archive:
    if archive.testzip() is not None or set(archive.namelist())!=files:
        sys.exit('Ungültiges ZIP')
    if any(archive.read(name)!=(root/name).read_bytes() for name in files):
        sys.exit('ZIP weicht von den Betriebsdateien ab')
print(f'{len(files)} geprüfte Paketdateien in {output}')
