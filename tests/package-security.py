"""Check under python -O that packaging fails closed on unexpected files."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from shutil import copyfile
import sys

source = Path(__file__).resolve().parent
with TemporaryDirectory() as work:
    root = Path(work)
    with ZipFile(sys.argv[1]) as archive:
        archive.extractall(root)
    (root / "tests").mkdir()
    for name in ("package.py", "package-files.txt", "worker-integrity.py"):
        copyfile(source / name, root / "tests" / name)
    def build():
        return run([sys.executable, "-O", str(root/"tests/package.py"), str(root/"out.zip")], capture_output=True)
    if build().returncode:
        raise SystemExit("Kontrollbuild scheiterte.")
    test_file=root/"js/not-allowed.mjs"
    test_file.write_text("export {};")
    if build().returncode==0:
        raise SystemExit("Unerwartete Datei wurde akzeptiert.")
    test_file.unlink()
    test_file.symlink_to(root/"js/model-core.mjs")
    if build().returncode==0:
        raise SystemExit("Symbolischer Link wurde akzeptiert.")
    test_file.unlink()
    app=root/"js/app-core.mjs"
    original=app.read_bytes()
    app.write_bytes(original+b'\n// changed fixture')
    if build().returncode==0:
        raise SystemExit("Nicht übereinstimmender Ressourcenhash wurde akzeptiert.")
    app.write_bytes(original)
    worker=root/"sw.js"
    worker.write_text(worker.read_text().replace("./js/app-core.mjs","./js/missing.mjs"))
    if build().returncode==0:
        raise SystemExit("Fehlende Service-Worker-Ressource wurde akzeptiert.")
print("4 negative Paketprüfungen bestanden.")
