"""Build the installable ZIP from the stable sources."""
from pathlib import Path
import json
import re
import sys
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1]).resolve()
files = {
    'index.html', 'style.css', 'sw.js', 'manifest.webmanifest', 'kleverkey.php',
    'schluessel-signatur.php', 'external-signature-relay.php', 'kleverkey-groups.php', 'icon-192.png',
    'icon-512.png', 'malteser-logo.jpg', 'schluessel-icon.png',
}
for folder in ('js', 'terminal', 'vendor'):
    for path in (root / folder).iterdir():
        if path.is_file():
            files.add(path.relative_to(root).as_posix())
for worker in ('sw.js', 'terminal/sw.js'):
    source = (root / worker).read_text()
    assert "CACHE_PREFIX+'5.0.1" in source
    for asset in re.findall(r"'([.][.]?/[^']*)'", source.split('const ASSETS=')[1].split('];')[0]):
        path = (root / Path(worker).parent / asset).resolve()
        target = path / 'index.html' if path.is_dir() else path
        assert target.relative_to(root).as_posix() in files, target
for manifest in ('manifest.webmanifest', 'terminal/manifest.webmanifest'):
    content = json.loads((root / manifest).read_text())
    assert content['scope'] == content['start_url'] == './'
    for icon in content['icons']:
        assert (root / Path(manifest).parent / icon['src']).resolve().relative_to(root).as_posix() in files
with ZipFile(output, 'w', compression=ZIP_DEFLATED, compresslevel=9) as archive:
    for name in sorted(files):
        archive.write(root / name, name)
with ZipFile(output) as archive:
    assert archive.testzip() is None
    assert set(archive.namelist()) == files
    assert all(archive.read(name) == (root / name).read_bytes() for name in files)
print(f'{len(files)} geprüfte Paketdateien in {output}')
