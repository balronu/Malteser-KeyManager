# Malteser KeyManager 5.0.3 · Installation & Migration

**Stable – Freigabe durch den Projektverantwortlichen · 23.12.2026**

Diese Anleitung beschreibt Neuinstallation, Update und Ersteinrichtung ohne Datenbank. Die praktische Einrichtung wurde auf KeyHelp nachvollzogen. Die Anleitung wurde mit den mitgelieferten Installations- und Serveradministrationshinweisen des freigegebenen 5.0.3-Pakets abgeglichen. Die beschriebenen Praxisbeobachtungen und die gemeldeten Paketprüfungen sind keine neue vollständige technische Abnahme.

## 1. Was wird benötigt?

- Ein HTTPS-Webhosting, das die mitgelieferten PHP-Endpunkte ausführt. PHP ab 8.1 mit Sitzungsunterstützung und OpenSSL; für KleverKey zusätzlich PHP-cURL und einen gültigen TLS-Zertifikatsspeicher.
- Schreibzugriff auf den Anwendungsordner über Hosting-Dateimanager oder SFTP.
- Für Serverkonten, zentrale Einstellungen, KleverKey und geschützte serverseitige Dienste: ein **dauerhafter, privater, durch PHP beschreibbarer Ordner außerhalb sämtlicher öffentlich ausgelieferter Website-Verzeichnisse**.
- Aktueller Browser. Für mobil erfasste QR-Codes Kamera freigeben. Direkter Dateizugriff ist browserabhängig.
- Kein Datenbankserver, kein Composer- oder Node-Build für ein vollständiges Installationspaket. SSH ist beim automatischen Standardablauf nicht nötig.

Rein lokale Nutzung ist auch ohne Betreiberkonto möglich. Fehlender privater Speicher ist kein Anlass, die Schutzprüfungen zu umgehen.

## 2. Die Dateien unterscheiden

| Datei | Zweck |
|---|---|
| Installations-ZIP | Programm, PHP-Endpunkte, JS, Bibliotheken, Terminal und PWA |
| KeyManager-Einstellungen.json | Vollständiger Einstellungs-/Profil-Export |
| KeyManager-Profil.json | Einzelnes Gliederungsprofil |
| Projektdatei (.json) | Bestand, Personen, Medien und Historie |
| KleverKey_Organisation.api.json | Bisherige passwortgeschützte Zugangsdaten |
| storage-location.php | Konfigurierter privater Speicherpfad (nur bei manueller Einrichtung) |
| Einmalige Freigabedatei | Nachweis des Verwaltungszugriffs bei Ersteinrichtung |
| PDF | Eigenständiger Übergabenachweis; nicht automatisch durch die Projektverschlüsselung geschützt |

Echte Projekte, API-Dateien, Freigabedateien, Installationskonfigurationen, Sicherungen und Kennwörter niemals in das öffentliche GitHub-Repository hochladen.

## 3. Vorbereitung bei einem Update

1. Laufende Buchungen abschließen oder den Wiederaufnahmestand sichern. Andere Arbeitsplätze über das Update informieren.
2. Bestehende Programminstallation sichern.
3. In der alten Anwendung unter Einstellungen → Import/Export den **vollständigen Einstellungs-Export** erstellen.
4. Projektdateien, PDFs, verschlüsselte API-Dateien und offene Signaturaufträge gesondert sichern. Benötigte Passwörter geschützt getrennt aufbewahren.
5. Falls 5.0.3 schon eingerichtet wurde: den gesamten privaten Datenordner einschließlich Schlüsseln, Konten, Journal und Einstellungen konsistent sichern. Bestehenden Speicherpfad beibehalten; keinen zweiten leeren Datenordner als Ersatz anlegen.
6. Im Idealfall zuerst eine Kopie der Programmdateien unter einer separaten HTTPS-Testadresse und eine Projektkopie verwenden.

## 4. Programm hochladen

1. Das ausdrücklich benannte vollständige Installations-ZIP der Version 5.0.3 entpacken. Das automatisch erzeugte GitHub-Quellcode-Archiv ist kein Ersatz.
2. Alle Programmdateien einschließlich Unterordner hochladen. Beispiel: `www/schluesselverwaltung/`.
3. Prüfen, dass `index.html` direkt im Anwendungsordner liegt, nicht eine Ebene tiefer. Auch `js/`, `vendor/`, `terminal/`, PHP-Dateien und Service Worker müssen vollständig vorhanden sein.
4. Die eigene URL mit abschließendem Schrägstrich öffnen, z. B. `https://example.org/schluesselverwaltung/`.
5. Falls ein PWA-Update angeboten wird, nach Sicherung offener Vorgänge aktualisieren. In der Versionszeile muss 5.0.3 stehen. Fehlendes CSS oder Logo deutet auf unvollständige Dateien, fehlerhafte Pfade oder einen veralteten Cache hin.
6. Bestehende individuelle Pfadkonfiguration und private Daten beim Update nicht überschreiben oder löschen.

## 5. Serverbetrieb: automatischer Standardweg

In der Anwendung **Anmelden** beziehungsweise **Server einrichten** wählen. Der Assistent sucht nach geeignetem privatem Speicher. Wenn der Administratordialog erscheint, direkt mit Kapitel 7 fortfahren. Falls der Assistent meldet, dass kein geschützter Speicher verfügbar ist, Kapitel 6 verwenden.

```mermaid
flowchart TD
 A[ZIP entpacken und hochladen] --> B[Server einrichten]
 B --> C{Privater Speicher erkannt?}
 C -->|Ja| E[Einmalige Freigabedatei hochladen]
 C -->|Nein| D[Privaten Ordner bereitstellen und erneut prüfen]
 D --> C
 E --> F[Admin anlegen und Einstellungen importieren]
 F --> G[Projekt öffnen und KleverKey verbinden]
```

## 6. KeyHelp-Praxisfall: Speicher manuell bereitstellen

In der Praxis war ein Ordner im Bereich `files` geeignet, nicht im öffentlichen `www`. Das folgende Verzeichnisbeispiel verwendet absichtlich einen fiktiven Hosting-Benutzer `webuser`. Ersetzen Sie ihn durch Ihren tatsächlichen Hosting- und PHP-Benutzer. Der tatsächliche Pfad muss im Hosting geprüft werden.

```text
/home/users/webuser/
├── www/
│   └── schluesselverwaltung/
│       ├── index.html
│       ├── storage-location.php
│       ├── js/
│       ├── vendor/
│       └── terminal/
├── files/
│   └── keymanager/     ← privater dauerhafter Speicher
├── logs/
├── tmp/
└── cgi-bin/
```

### 6.1 Ordner anlegen und schützen

Im Hosting-Dateimanager `files/keymanager` anlegen. Nicht `tmp` verwenden. Der Ordner darf unter keiner Webadresse oder Alias öffentlich erreichbar sein. Bei einer vorhandenen Installation den bisherigen privaten Ordner verwenden.

Wenn die Einrichtung über den Dateimanager scheitert, kann ein berechtigter Serveradministrator die Rechte gezielt per SSH korrigieren. Vorher mit `id webuser` und dem Hosting-/PHP-FPM-Setup den tatsächlichen Benutzer prüfen.

```bash
id webuser
mkdir -p /home/users/webuser/files/keymanager
ls -ld /home/users/webuser/files/keymanager
chown webuser /home/users/webuser/files/keymanager
chmod 700 /home/users/webuser/files/keymanager
ls -ld /home/users/webuser/files/keymanager
```

Erwartet: `drwx------` und der tatsächliche PHP-Benutzer als Eigentümer. Keine rekursiven Rechteänderungen an der Website, keine Rechte 0777. Wenn bereits Daten darin liegen, zunächst die vorhandene Installation und Dateieigentümer prüfen. Kein pauschales chown über den gesamten Benutzerordner.

**Tatsächlich beobachteter Fehler:** Der angelegte Ordner gehörte root. Selbst nach chmod 700 war er für den PHP-Benutzer nicht zugänglich. Erst die Korrektur des Eigentümers auf den Hosting-Benutzer ermöglichte die Einrichtung.

### 6.2 Pfad hinterlegen

1. Im Dialog **Server einrichten – Privater Speicher** auf **Erweiterte Einrichtung** tippen.
2. Absoluten Ordnerpfad eingeben, im Beispiel `/home/users/webuser/files/keymanager`.
3. **Pfaddatei herunterladen** wählen.
4. Die erzeugte `storage-location.php` unverändert in den öffentlichen **Anwendungsordner**, neben `index.html`, hochladen. Keine privaten Daten in diesem Ordner ablegen.
5. Im weiterhin geöffneten Dialog **Erneut prüfen** wählen.
6. Der Dialog zur einmaligen Administratorfreigabe sollte folgen.

Falls der Hoster eine Variable `KM_PRIVATE_DIR` gesetzt hat, hat diese laut Assistent Vorrang. Bei weiterhin fehlendem Zugriff den tatsächlichen Pfad, Eigentümer, PHP-FPM-Betriebsidentität, übergeordnete Verzeichnisrechte und eine eventuelle open_basedir-Einschränkung prüfen lassen. Den privaten Pfad gezielt für PHP freigeben lassen; Einschränkungen nicht global deaktivieren. Bei nicht unterstütztem Hosting **Lokal weiterarbeiten** wählen.

## 7. Administrator anlegen, alte Einstellungen übernehmen

1. Im Dialog **Server einrichten** einen persönlichen Admin-Benutzernamen und ein eigenes starkes Passwort mit mindestens zwölf Zeichen wählen.
2. Unter **Vorhandene Einstellungen importieren (optional)** den vollständigen Einstellungs-Export auswählen. Nicht die Profil- oder API-Datei verwechseln. Die angezeigte Anzahl der Gliederungsprofile kontrollieren. Ohne Export kann die Anwendung vorhandene lokale Einstellungen zur Übernahme anbieten.
3. **Freigabedatei herunterladen** drücken. Diese neue Datei heißt normalerweise `KeyManager-Freigabe.txt` (bei älteren PHP-Ständen ggf. `setup-authorization.php`). Sie ist nicht `storage-location.php`.
4. Die einmalige Freigabedatei über den Hosting-Dateimanager unverändert neben index.html hochladen. Das Browserfenster offen lassen.
5. **Server einrichten** drücken.
6. Erfolgskriterien: Benutzername erscheint statt Anmelden; Meldung „Servereinstellungen geladen“; richtige Gliederung und Dienstbereiche; Warnung zum privaten Speicher verschwunden.
7. Einmalige Freigabedatei nicht archivieren oder weitergeben. Falls die Datei im Hosting-Dateimanager noch vorhanden ist, nach erfolgreicher Einrichtung entfernen. Kontrollieren, dass sie nicht erneut zur Einrichtung nutzbar ist.

Bei einer bereits eingerichteten Installation normal anmelden und keine zweite Ersteinrichtung erzwingen. Falls das Formular erneut eine Freigabe verlangt, vor weiteren Änderungen den ursprünglichen Speicherpfad prüfen.

## 8. KleverKey und Projekt übernehmen

1. Admin-Konto verwenden, passwortgeschützte bisherige API-Datei über die KleverKey-Einrichtung importieren und gegebenenfalls das API-Dateipasswort eingeben.
2. Richtige Organisation, Benutzer, Medien und Gruppen zunächst lesend kontrollieren. Im Serverbetrieb sind die zentralen Zugangsdaten vorgesehen; der API-Dateiimport ist eine administrative Einrichtung, nicht Teil jedes Vorgangs.
3. **Arbeitsbereich öffnen** wählen, die bestehende Projektdatei auswählen und gegebenenfalls entsperren. KleverKey über den Arbeitsbereich gemeinsam verbinden.
4. Erfolgsanzeige: Projektname, „Gespeichert“, KleverKey-Status, richtige Organisation und gewünschter Modus. Im Formular muss „Person aus Projekt wählen“ erscheinen.
5. Werkzeuge → Bestandsverwaltung für die Verwaltung des geöffneten Projekts benutzen. Beim separat geöffneten Bestand war im Praxislauf der Hauptfensterstatus zunächst nicht aktualisiert; Öffnen über den Arbeitsbereich funktionierte.
6. Eine Projektkopie verwenden, um lokale Buchung, PDF-Ablage und erneutes Öffnen zu prüfen. Produktive API-Schreibzugriffe nicht zu Testzwecken ohne Freigabe ausführen.

## 9. Weitere Geräte und Aktualisierungen

Am zweiten Gerät dieselbe HTTPS-Adresse öffnen und mit dem persönlichen Konto anmelden. Zentrale Einstellungen sollen geladen werden. Lokale Dateiberechtigungen, Projektdatei und PDF-Zielordner müssen browserabhängig pro Gerät erneut gewählt werden. Das Serverkonto ersetzt die lokale Projektsicherung nicht.

Bei einem Update dieselbe Installationsadresse und denselben privaten Speicher weiterverwenden. Vorher sichern, Programmdateien vollständig ersetzen, PWA aktualisieren und Versionsanzeige kontrollieren. Kein Browserprofil vorschnell löschen; dadurch gehen ggf. lokale Entwürfe und Dateiverknüpfungen verloren.

## 10. Kurze Fehlerdiagnose

| Meldung / Symptom | Vorgehen |
|---|---|
| Privater Speicher fehlt | Kapitel 6: Pfad, Eigentümer, Modus, PHP-Zugriff prüfen |
| Root als Eigentümer | Nur den vorgesehenen privaten Ordner der korrekten PHP-Identität zuordnen |
| Freigabedatei fehlt | Frische Datei herunterladen, unverändert neben index.html ablegen, Dialog offen lassen |
| Falsche Gliederung | Richtigen vollständigen Einstellungs-Export oder Profil wählen |
| Bestand nicht geöffnet | Über Arbeitsbereich öffnen, Projektstatus prüfen |
| KleverKey gesperrt | Separat neu verbinden; Projekt nicht unnötig schließen |
| Alte Version / fehlendes Design | Offene Vorgänge sichern, Upload und PWA-Aktualisierung prüfen |
| PDF wird nur heruntergeladen | Browser unterstützt ggf. keinen direkten Zielordner; Datei tatsächlich ablegen |

## 11. Abschluss und Sicherung

- [ ] Persönliche Anmeldung, Servereinstellungen und Rollen funktionieren.
- [ ] Privater Speicher außerhalb des Webbereichs eingerichtet und in Sicherung enthalten.
- [ ] Projekt und PDF-Ziel geprüft; alte Dateien gesichert.
- [ ] KleverKey-Organisation und Modus korrekt.
- [ ] Benutzerhandbuch und Administrationshinweise an Verantwortliche weitergegeben.

Die Freigabe durch den Projektverantwortlichen ersetzt nicht die standortspezifische Verantwortung für Zutrittsrechte, Datenschutz und Betrieb. Siehe auch [Benutzerhandbuch](BENUTZERHANDBUCH.md) und [Administration & Sicherheit](ADMINISTRATION.md).
