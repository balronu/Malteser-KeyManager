"""Isolated test installs with deliberately disposable signing and operator keys."""
import base64
import concurrent.futures
import fcntl
import hashlib
import http.client
import json
import os
from pathlib import Path
import shlex
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from zipfile import ZipFile

repo = Path(__file__).resolve().parents[1]
legacy = os.environ.get("KM_UPDATER_LEGACY")
restriction = os.environ.get("KM_UPDATER_DISABLED","")
fixture = Path(legacy) if legacy else repo
installed_version = json.loads((fixture / "version.json").read_text())["version"]
parts = installed_version.split(".")
next_version = ".".join([*parts[:2],str(int(parts[2])+1)])
php = shlex.split(os.environ.get("KM_UPDATER_PHP", "php"))
files = (repo / "tests/package-files.txt").read_text().splitlines()
with tempfile.TemporaryDirectory(prefix="updater-", dir=repo / ".verification") as workspace:
    home = Path(workspace)
    web = home / "www"
    install = web / "nested"
    private = home / "private"
    temp = home / "temporary"
    for folder in (install, private, temp):
        folder.mkdir(parents=True, mode=0o700)
    for name in files:
        dest = install / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(fixture / name, dest)
    key = home / "test-signing.pem"
    subprocess.run(["openssl", "genpkey", "-quiet", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:3072",
                    "-out", key], check=True)
    public = subprocess.check_output(["openssl", "pkey", "-in", key, "-pubout"]).decode().strip()
    (install / "update-trust.php").write_text("<?php\nconst KM_UPDATE_PUBLIC_KEYS = [<<<'PEM'\n"+public+"\nPEM];\n")
    (install / "storage-location.php").write_text(
        "<?php /* KM-PRIVATE-DIR:"+base64.b64encode(str(private).encode()).decode()+" */\n")
    def signed(version):
        manifest = {"format": 1, "application": "malteser-keymanager", "channel": "stable",
                    "version": version, "minInstalled": "5.1.0", "stateSchema": 1}
        compiled = {name: (install / name).read_bytes() for name in files}
        compiled["version.json"] = json.dumps({"version": version}).encode()
        compiled["index.html"] = compiled["index.html"].replace(f"Version {installed_version}".encode(), f"Version {version}".encode())
        manifest["files"] = {name: {"sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
                             for name, data in compiled.items()}
        raw = json.dumps(manifest).encode()
        signature = base64.b64encode(subprocess.check_output(
            ["openssl", "dgst", "-sha256", "-sign", key], input=raw))
        return compiled | {"update-manifest.json": raw, "update-manifest.sig": signature}
    original, future = signed(installed_version), signed(next_version)
    for name, content in original.items():
        (install / name).write_bytes(content)
    def archive(content):
        path = home / "future.zip"
        with ZipFile(path, "w") as bundle:
            for name, data in content.items():
                bundle.writestr(name, data)
        return path.read_bytes()
    proof, password = "a"*64, "Synthetic-Password-510"
    (install / "KeyManager-Freigabe.txt").write_text("KM-SETUP:"+hashlib.sha256(proof.encode()).hexdigest()+"\n")
    router = home / "router.php"
    router.write_text("<?php $_SERVER['HTTPS']='on'; return false;")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port = sock.getsockname()[1]
    origin = f"https://127.0.0.1:{port}"
    with (home / "php.log").open("w+") as log:
        proc = subprocess.Popen([*php,"-d",f"disable_functions={restriction}","-d",f"open_basedir={home}","-d",f"upload_tmp_dir={temp}","-d","upload_max_filesize=24M",
                                 "-d","post_max_size=25M","-S",f"127.0.0.1:{port}","-t",str(web),str(router)],
                                env=os.environ | {"TMPDIR":str(temp)},stdout=log,stderr=log)
        def request(endpoint, body, cookie="", expect=200, headers=None, raw=None):
            conn = http.client.HTTPConnection("127.0.0.1",port,timeout=25)
            common = {"Origin":origin,"X-KeyManager-Protocol":"5.0.5",
                      "Content-Type":"application/json","Cookie":cookie}
            conn.request("POST","/nested/"+endpoint,raw if raw is not None else json.dumps(body),
                         common | (headers or {}))
            response=conn.getresponse()
            data=response.read()
            assert response.status==expect,(body,response.status,data)
            return json.loads(data), response.getheader("Set-Cookie")
        def update(action,expect=200,**fields):
            return request("update.php",{"action":action}|fields,cookie,expect)[0]
        def upload(content,expect=200):
            boundary="fixture-boundary-510-4242"
            body=(f'--{boundary}\r\nContent-Disposition: form-data; name="package"; filename="official.zip"\r\n'
                  'Content-Type: application/zip\r\n\r\n').encode()+archive(content)+f"\r\n--{boundary}--\r\n".encode()
            return request("update.php",{},cookie,expect,{"Content-Type":f"multipart/form-data; boundary={boundary}"},body)[0]
        try:
            for i in range(60):
                try:
                    request("update.php",{"action":"status"},expect=401)
                    break
                except ConnectionRefusedError:
                    time.sleep(.05)
            else:
                raise RuntimeError("PHP fixture did not start")
            settings={"active":"p","profiles":[{"id":"p","name":"Synthetische Gliederung","types":[],"operations":[]}]}
            _,header=request("server-settings.php",{"action":"setup","user":"synthetic","password":password,
                                                   "code":proof,"shared":settings,"personal":{}})
            cookie=header.split(";",1)[0]
            assert "path=/nested/" in header.lower()
            request("server-settings.php",{"action":"account","user":"reader-fixture","role":"reader","enabled":True,
                                           "confirmPassword":password,"password":password},cookie)
            _,reader=request("server-settings.php",{"action":"login","user":"reader-fixture","password":password})
            request("update.php",{"action":"status"},reader.split(";",1)[0],403)
            request("update.php",{"action":"status"},cookie,403,{"Origin":"https://example.invalid"})
            if legacy:
                error=update("status",503)["error"]
                assert error=="Die Updateverwaltung konnte den Vorgang nicht abschließen. Bitte Status und Sicherungen prüfen."
                print("5.1.0: Originalmeldung mit allein deaktiviertem disk_free_space reproduziert")
                sys.exit(0)
            if restriction:
                info=update("status")["info"]
                assert info["restricted"] and not info["ready"] and info["free"] is None
                assert "disk_free_space" in info["spaceIssue"]
                assert str(home) not in str(info)
                diagnostic=private/"update-diagnose.log"
                assert diagnostic.stat().st_mode & 0o777==0o600 and "disk-free-space-disabled" in diagnostic.read_text()
                assert update("summary")["settings"]["interval"]=="daily"
                assert request("server-settings.php",{"action":"status"},cookie)[0]["settings"]["role"]=="admin"
                print("5.1.1: konkrete Speicherdiagnose und privates Fehlerprotokoll bei deaktivierten PHP-Funktionen geprüft")
                sys.exit(0)
            if os.environ.get("KM_UPDATER_GITHUB")=="1":
                release=update("check")["release"]
                assert release["url"].endswith("_Stable.zip")
                print("Offizielle öffentliche Stable-Metadaten erfolgreich über PHP-cURL gelesen")
            folder=private/"updates"
            folder.mkdir(mode=0o755)
            folder.chmod(0o755)
            assert "0700" in update("status")["info"]["storageIssue"]
            folder.chmod(0o700)
            print("Administration, Unterordner, Cookie-Pfad, Leserrolle und Origin geprüft")
            status=update("status")
            assert status["version"]==installed_version and status["info"]["ready"] and status["info"]["restricted"],status
            stored_profile=request("server-settings.php",{"action":"status"},cookie)[0]["settings"]["shared"]
            install.chmod(0o500)
            try:
                assert not update("status")["info"]["ready"]
            finally:
                install.chmod(0o700)
            update("download",409,link="https://github.com@127.0.0.1/")
            update("download",409,link="https://github.com/balronu/Malteser-KeyManager/releases/tag/v5.1.1-beta.1")
            upload(future | {"../storage-location.php":b"invalid"},409)
            upload(future | {"update-manifest.sig":b"invalid"},409)
            upload(future | {"index.html":future["index.html"]+b"x"},409)
            upload(original,409)
            candidate=upload(future)["candidate"]
            assert candidate["version"]==next_version
            update("install",403,password="Incorrect-password",digest=candidate["digest"])
            update("install",409,password=password,digest="0"*64)
            print("Offizielle Linkgrenzen, Zip-Slip, Signatur, Inhaltsänderung, Downgrade und Bestätigung geprüft")
            lock_path=private/"update-install.lock"
            with lock_path.open("r+") as lock:
                fcntl.flock(lock,fcntl.LOCK_SH)
                update("install",503,password=password,digest=candidate["digest"])
            atomic=update("install",password=password,digest=candidate["digest"])
            assert atomic["installed"]==next_version
            assert (install/"index.html").read_bytes()==future["index.html"]
            assert (install/"storage-location.php").exists()
            with (private/"state.lock").open("r+") as locked:
                fcntl.flock(locked,fcntl.LOCK_SH)
                assert update("summary")["settings"]["interval"]=="daily"
                assert request("server-settings.php",{"action":"status"},cookie)[0]["settings"]["role"]=="admin"
            with (private/"state.lock").open("r+") as locked:
                fcntl.flock(locked,fcntl.LOCK_EX)
                with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                    response=pool.submit(update,"summary")
                    time.sleep(.10)
                    assert not response.done()
                    fcntl.flock(locked,fcntl.LOCK_UN)
                    assert response.result(timeout=3)["settings"]["interval"]=="daily"
            updates=private/"updates"
            with (updates/"actions.lock").open("r+") as action_lock, (updates/"release-check.lock").open("a+") as check_lock:
                (updates/"release-check.lock").chmod(0o600)
                fcntl.flock(action_lock,fcntl.LOCK_EX)
                fcntl.flock(check_lock,fcntl.LOCK_EX)
                assert update("check")["pending"]
            print("Status-Lesesperren und vom Installationslock getrennte Updateprüfung geprüft")
            state=update("status")
            assert len(state["backups"])==1 and state["backups"][0]["integrity"]
            assert request("server-settings.php",{"action":"status"},cookie)[0]["settings"]["shared"]==stored_profile
            print("Exklusive Sperre, echtes ZIP-Folgeupdate, Konten, Einstellungen und Hostingdatei geprüft")
            backup=state["backups"][0]["id"]
            exported=update("export",id=backup,password=password,backupPassword="Backup-Password-510")
            assert exported["format"]=="km-update-backup" and len(exported["data"])>100
            exported_file=home/"encrypted-export.json"
            exported_file.write_text(json.dumps(exported))
            recovery=home/"recovered"
            node=os.environ.get("KM_UPDATER_NODE","node")
            subprocess.run([node,repo/"tests/recover-update-backup.mjs",exported_file,recovery],
                           input=b"Backup-Password-510\n",check=True)
            assert (recovery/"private/master.key").read_bytes()==(private/"master.key").read_bytes()
            assert (recovery/"program/index.html").read_bytes()==original["index.html"]
            (install/"index.html").write_bytes(b"damaged frontend")
            restored=update("restore",id=backup,password=password)
            assert (install/"index.html").read_bytes()==original["index.html"]
            assert restored["restored"]==installed_version
            assert request("server-settings.php",{"action":"status"},cookie)[0]["settings"]["shared"]==stored_profile
            # Recreate an interrupted deployment after persisting its real rollback journal.
            update("backup",password=password)
            cutoff=update("status")["backups"][0]["id"]
            journal=private/"update-active.json"
            journal.write_text(json.dumps({"backup":cutoff,"new":[],"actor":"synthetic"}))
            journal.chmod(0o600)
            (install/"index.html").write_bytes(future["index.html"])
            request("server-settings.php",{"action":"status"},cookie)
            assert not journal.exists()
            assert (install/"index.html").read_bytes()==original["index.html"]
            print("Geschützter Export, Wiederherstellung nach beschädigter Oberfläche, Datenerhalt und Wiederanlauf nach Abbruch geprüft")
        except Exception:
            log.seek(0)
            print(log.read(),file=sys.stderr)
            raise
        finally:
            proc.terminate()
            proc.wait(timeout=10)
