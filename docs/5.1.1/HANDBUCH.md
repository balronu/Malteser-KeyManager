# Malteser KeyManager 5.1.1 – Handbuch



## Teil A · Installation & Migration

Diese Anleitung beschreibt Neuinstallation, Update und Ersteinrichtung ohne Datenbank. Die praktische Einrichtung wurde auf KeyHelp nachvollzogen. Die KeyHelp-Praxisbeobachtungen stammen aus früheren Versionen. Die gezielten Prüfungen zu 5.1.1 stehen im Prüfbericht.

### A.1 Was wird benötigt?

- Ein HTTPS-Webhosting, das die mitgelieferten PHP-Endpunkte ausführt. PHP ab 8.1 mit Sitzungsunterstützung und OpenSSL; für KleverKey zusätzlich PHP-cURL und einen gültigen TLS-Zertifikatsspeicher.
- Schreibzugriff auf den Anwendungsordner über Hosting-Dateimanager oder SFTP.
- Für Serverkonten, zentrale Einstellungen, KleverKey und geschützte serverseitige Dienste: ein **dauerhafter, privater, durch PHP beschreibbarer Ordner außerhalb sämtlicher öffentlich ausgelieferter Website-Verzeichnisse**.
- Aktueller Browser. Für mobil erfasste QR-Codes Kamera freigeben. Direkter Dateizugriff ist browserabhängig.
- Kein Datenbankserver, kein Composer- oder Node-Build für ein vollständiges Installationspaket. SSH ist beim automatischen Standardablauf nicht nötig.

Rein lokale Nutzung ist auch ohne Betreiberkonto möglich. Fehlender privater Speicher ist kein Anlass, die Schutzprüfungen zu umgehen.

### A.2 Die Dateien unterscheiden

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

### A.3 Vorbereitung bei einem Update

1. Laufende Buchungen abschließen oder den Wiederaufnahmestand sichern. Andere Arbeitsplätze über das Update informieren.
2. Bestehende Programminstallation sichern.
3. In der alten Anwendung unter Einstellungen → Import/Export den **vollständigen Einstellungs-Export** erstellen.
4. Projektdateien, PDFs, verschlüsselte API-Dateien und offene Signaturaufträge gesondert sichern. Benötigte Passwörter geschützt getrennt aufbewahren.
5. Falls der Serverbetrieb in 5.0.3 oder 5.0.4 schon eingerichtet wurde: den gesamten privaten Datenordner einschließlich Schlüsseln, Konten, Journal und Einstellungen konsistent sichern. Bestehenden Speicherpfad beibehalten; keinen zweiten leeren Datenordner als Ersatz anlegen.
6. Im Idealfall zuerst eine Kopie der Programmdateien unter einer separaten HTTPS-Testadresse und eine Projektkopie verwenden.

### A.4 Programm hochladen

1. Das ausdrücklich benannte vollständige Installations-ZIP der Version 5.1.1 entpacken. Das automatisch erzeugte GitHub-Quellcode-Archiv ist kein Ersatz.
2. Alle Programmdateien einschließlich Unterordner hochladen. Beispiel: `www/schluesselverwaltung/`.
3. Prüfen, dass `index.html` direkt im Anwendungsordner liegt, nicht eine Ebene tiefer. Auch `js/`, `vendor/`, `terminal/`, PHP-Dateien und Service Worker müssen vollständig vorhanden sein.
4. Die eigene URL mit abschließendem Schrägstrich öffnen, z. B. `https://example.org/schluesselverwaltung/`.
5. Falls ein PWA-Update angeboten wird, nach Sicherung offener Vorgänge aktualisieren. In der Versionszeile muss 5.1.1 stehen. Fehlendes CSS oder Logo deutet auf unvollständige Dateien, fehlerhafte Pfade oder einen veralteten Cache hin.
6. Bestehende individuelle Pfadkonfiguration und private Daten beim Update nicht überschreiben oder löschen.

### A.5 Serverbetrieb: automatischer Standardweg

In der Anwendung **Anmelden** beziehungsweise **Server einrichten** wählen. Der Assistent sucht nach geeignetem privatem Speicher. Wenn der Administratordialog erscheint, direkt mit Kapitel A.7 fortfahren. Falls der Assistent meldet, dass kein geschützter Speicher verfügbar ist, Kapitel A.6 verwenden.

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

**Anmeldung nach dem Update:** Öffne den KeyManager direkt unter seiner bisherigen HTTPS-Adresse. Achte auf den richtigen Unterordner und den bisherigen Domainnamen. Aktualisiere die installierte Web-App und das Mobil-Terminal nach dem Abschluss laufender Vorgänge. Wenn die Anmeldung weiterhin fehlschlägt, prüfe, ob das gesamte Paket einschließlich PHP-Dateien hochgeladen wurde. Bei weiterhin altem PHP-Stand kann der Hostinganbieter den PHP-Cache (OPcache) der Website aktualisieren. Konten und Einstellungen verbleiben im privaten Datenordner.

### A.6 KeyHelp-Praxisfall: Speicher manuell bereitstellen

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

#### A.6.1 Ordner anlegen und schützen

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

#### A.6.2 Pfad hinterlegen

1. Im Dialog **Server einrichten – Privater Speicher** auf **Erweiterte Einrichtung** tippen.
2. Absoluten Ordnerpfad eingeben, im Beispiel `/home/users/webuser/files/keymanager`.
3. **Pfaddatei herunterladen** wählen.
4. Die erzeugte `storage-location.php` unverändert in den öffentlichen **Anwendungsordner**, neben `index.html`, hochladen. Keine privaten Daten in diesem Ordner ablegen.
5. Im weiterhin geöffneten Dialog **Erneut prüfen** wählen.
6. Der Dialog zur einmaligen Administratorfreigabe sollte folgen.

Falls der Hoster eine Variable `KM_PRIVATE_DIR` gesetzt hat, hat diese laut Assistent Vorrang. Bei weiterhin fehlendem Zugriff den tatsächlichen Pfad, Eigentümer, PHP-FPM-Betriebsidentität, übergeordnete Verzeichnisrechte und eine eventuelle open_basedir-Einschränkung prüfen lassen. Den privaten Pfad gezielt für PHP freigeben lassen; Einschränkungen nicht global deaktivieren. Bei nicht unterstütztem Hosting **Lokal weiterarbeiten** wählen.

### A.7 Administrator anlegen, alte Einstellungen übernehmen

1. Im Dialog **Server einrichten** einen persönlichen Admin-Benutzernamen und ein eigenes starkes Passwort mit mindestens zwölf Zeichen wählen.
2. Unter **Vorhandene Einstellungen importieren (optional)** den vollständigen Einstellungs-Export auswählen. Nicht die Profil- oder API-Datei verwechseln. Die angezeigte Anzahl der Gliederungsprofile kontrollieren. Ohne Export kann die Anwendung vorhandene lokale Einstellungen zur Übernahme anbieten.
3. **Freigabedatei herunterladen** drücken. Diese neue Datei heißt normalerweise `KeyManager-Freigabe.txt` (bei älteren PHP-Ständen ggf. `setup-authorization.php`). Sie ist nicht `storage-location.php`.
4. Die einmalige Freigabedatei über den Hosting-Dateimanager unverändert neben index.html hochladen. Das Browserfenster offen lassen.
5. **Server einrichten** drücken.
6. Erfolgskriterien: Benutzername erscheint statt Anmelden; Meldung „Servereinstellungen geladen“; richtige Gliederung und Dienstbereiche; Warnung zum privaten Speicher verschwunden.
7. Einmalige Freigabedatei nicht archivieren oder weitergeben. Falls die Datei im Hosting-Dateimanager noch vorhanden ist, nach erfolgreicher Einrichtung entfernen. Kontrollieren, dass sie nicht erneut zur Einrichtung nutzbar ist.

Bei einer bereits eingerichteten Installation normal anmelden und keine zweite Ersteinrichtung erzwingen. Falls das Formular erneut eine Freigabe verlangt, vor weiteren Änderungen den ursprünglichen Speicherpfad prüfen.

### A.8 KleverKey und Projekt übernehmen

1. Admin-Konto verwenden, passwortgeschützte bisherige API-Datei über die KleverKey-Einrichtung importieren und gegebenenfalls das API-Dateipasswort eingeben.
2. Richtige Organisation, Benutzer, Medien und Gruppen zunächst lesend kontrollieren. Im Serverbetrieb sind die zentralen Zugangsdaten vorgesehen; der API-Dateiimport ist eine administrative Einrichtung, nicht Teil jedes Vorgangs.
3. **Arbeitsbereich öffnen** wählen, die bestehende Projektdatei auswählen und gegebenenfalls entsperren. Die Anmeldung verbindet ein zentral eingerichtetes KleverKey automatisch lesend, sofern die persönliche Option aktiv ist.
4. Erfolgsanzeige: Projektname, „Gespeichert“, KleverKey-Status, richtige Organisation und gewünschter Modus. Im Formular muss „Person aus Projekt wählen“ erscheinen.
5. Werkzeuge → Bestandsverwaltung für die Verwaltung des geöffneten Projekts benutzen. Der geöffnete Bestand erscheint auch nach Öffnen in der Bestandsverwaltung im Status des Hauptfensters.
6. Eine Projektkopie verwenden, um lokale Buchung, PDF-Ablage und erneutes Öffnen zu prüfen. Produktive API-Schreibzugriffe nicht zu Testzwecken ohne Freigabe ausführen.

### A.9 Weitere Geräte und Aktualisierungen

Am zweiten Gerät dieselbe HTTPS-Adresse öffnen und mit dem persönlichen Konto anmelden. Zentrale Einstellungen sollen geladen werden. Lokale Dateiberechtigungen, Projektdatei und PDF-Zielordner müssen browserabhängig pro Gerät erneut gewählt werden. Das Serverkonto ersetzt die lokale Projektsicherung nicht.

Bei einem Update von 5.0.4 dieselbe Installationsadresse und denselben privaten Speicher weiterverwenden. Vorhandene Konten, die KleverKey-Konfiguration und die private Pfaddatei werden weiterverwendet. Vorher sichern, Programmdateien vollständig ersetzen, PWA aktualisieren und Versionsanzeige kontrollieren. Kein Browserprofil vorschnell löschen; dadurch gehen ggf. lokale Entwürfe und Dateiverknüpfungen verloren.

### A.10 Kurze Fehlerdiagnose

| Meldung / Symptom | Vorgehen |
|---|---|
| Privater Speicher fehlt | Kapitel A.6: Pfad, Eigentümer, Modus, PHP-Zugriff prüfen |
| Root als Eigentümer | Nur den vorgesehenen privaten Ordner der korrekten PHP-Identität zuordnen |
| Freigabedatei fehlt | Frische Datei herunterladen, unverändert neben index.html ablegen, Dialog offen lassen |
| Falsche Gliederung | Richtigen vollständigen Einstellungs-Export oder Profil wählen |
| Bestand nicht geöffnet | Über Arbeitsbereich öffnen, Projektstatus prüfen |
| KleverKey gesperrt | Separat neu verbinden; Projekt nicht unnötig schließen |
| Alte Version / fehlendes Design | Offene Vorgänge sichern, Upload und PWA-Aktualisierung prüfen |
| PDF wird nur heruntergeladen | Browser unterstützt ggf. keinen direkten Zielordner; Datei tatsächlich ablegen |

### A.11 Abschluss und Sicherung

- [ ] Persönliche Anmeldung, Servereinstellungen und Rollen funktionieren.
- [ ] Privater Speicher außerhalb des Webbereichs eingerichtet und in Sicherung enthalten.
- [ ] Projekt und PDF-Ziel geprüft; alte Dateien gesichert.
- [ ] KleverKey-Organisation und Modus korrekt.
- [ ] Benutzerhandbuch und Administrationshinweise an Verantwortliche weitergegeben.

Die Freigabe durch den Projektverantwortlichen ersetzt nicht die standortspezifische Verantwortung für Zutrittsrechte, Datenschutz und Betrieb. Siehe auch Benutzerhandbuch und Administration & Sicherheit.


## Teil B · Benutzerhandbuch

Schließmedien sicher verwalten. Übergaben einfach dokumentieren.

Dieses Handbuch baut auf dem Handbuch 5.0.2 und den dokumentierten Änderungen und Praxiserfahrungen zu 5.1.1 auf. Die mitgelieferten Installations- und Serveradministrationshinweise des freigegebenen 5.1.1-Pakets wurden abgeglichen. Nicht jede Funktion wurde auf dem realen Zielsystem erneut ausgeführt.

### B.1 Schnellstart

1. Richtiges Gliederungsprofil auswählen. Für zentrale Funktionen persönlich anmelden.
2. Den bei der Anmeldung geöffneten Arbeitsbereich prüfen. Bei Bedarf die Bestandsdatei auswählen oder ihr Projektpasswort eingeben. Projektname, Speicherstatus und Organisation kontrollieren.
3. Ausgabe, Rückgabe, Tausch oder Verlustmeldung wählen.
4. Person und tatsächlich bewegte Schließmedien erfassen; Berechtigungen prüfen.
5. Bestätigung und Nutzungsbedingungen vorlegen, alle erforderlichen Unterschriften einholen.
6. **Buchen und speichern** drücken. Bei KleverKey die angezeigten konkreten Änderungen und persönliche Freigabe prüfen.
7. Projekt, PDF und elektronische Buchung jeweils kontrollieren. Erst dann nächsten Vorgang beginnen.

```mermaid
flowchart LR
 A[Person] --> B[Medien und Rechte]
 B --> C[Unterschriften]
 C --> D[Buchen und speichern]
 D --> E[Bestand]
 D --> F[PDF]
 D --> G[KleverKey falls gewählt]
```

### B.2 Anmeldung und Arbeitsbereich

Lokale Formulare, Projektdateien und PDFs können ohne Serverkonto verwendet werden. Zentrale Funktionen benötigen ein Betreiberkonto. Administratoren verwalten Konten, Einstellungen und API-Zugänge; Schlüsselverwalter bearbeiten freigegebene Vorgänge; Leser haben grundsätzlich keine Schreibrechte im Serverbetrieb.

Nach der persönlichen Anmeldung lädt der KeyManager die zentralen Einstellungen und wählt das zuletzt gespeicherte Gliederungsprofil des Benutzers. Eine gemerkte Bestandsdatei mit gültigem Zugriff wird geöffnet. Bei einer verschlüsselten Bestandsdatei versucht der KeyManager zunächst das gerade eingegebene **Anmeldepasswort**. Stimmen beide Passwörter überein, öffnet sich die Datei ohne Rückfrage. Bei einem abweichenden Passwort fragt der KeyManager wie gewohnt das **Projektpasswort** ab. Wenn der Browser die Dateifreigabe erneut verlangt oder keinen dauerhaften Zugriff unterstützt, verwende **Arbeitsbereich öffnen**. Auf iPhone und iPad kannst du die Datei in der Dateien-App auswählen.

Unter deinem **Benutzernamen → Persönliche Servereinstellungen** findest du **Arbeitsbereich bei Anmeldung automatisch öffnen**, **Anmeldepasswort zum Öffnen der Bestandsdatei versuchen** und **KleverKey bei Anmeldung automatisch verbinden**. Alle drei Optionen sind standardmäßig aktiviert. Wenn du das Projektpasswort grundsätzlich getrennt eingeben möchtest, deaktiviere die mittlere Option. Dateiverknüpfungen bleiben auf dem Gerät. Der Entschlüsselungsversuch findet ausschließlich im Browser statt. Das Anmeldepasswort wird dafür weder gespeichert noch erneut an den Server übertragen. Für weitere Speichervorgänge bleibt nur das nicht exportierbare Schlüsselmaterial des geöffneten Projekts im Arbeitsspeicher.

Bestandsverwaltung und Hauptfenster nutzen denselben geöffneten Bestand. Wenn nur KleverKey gesperrt wurde, genügt **KleverKey neu verbinden**. **Arbeitsbereich sperren** schließt einen gespeicherten Bestand und sperrt KleverKey. Eine manuelle Sperre öffnet die gesperrten Komponenten im laufenden Tab erst nach einer bewussten Auswahl wieder.

![Hauptfenster mit Vorgangsregistern, Status und Serieneinstellungen.](bilder/arbeitsbereich.png)

Inaktivitätsoptionen aus der bisherigen Version: 5, 15, 30, 60 und 120 Minuten; dauerhaft nur beim Mobil-Terminal. Die zentrale Anmeldung ist davon zu unterscheiden.

### B.3 Oberfläche und Registerkarten

Die roten Register markieren den gewählten Vorgang oder Bereich. In einer Zeile gleitet die Markierung beim Wechsel zur Auswahl. Bei mehrzeiligen Registern wechselt die Markierung über eine kurze Überblendung. Auf schmalen Geräten hat die Einstellungsauswahl weiterhin ihr eigenes Auswahlfeld.

Schalter haben dieselbe Darstellung und bleiben per Tastatur bedienbar. Textstatus zeigen beispielsweise **Angemeldet**, **Gespeichert**, **Gesperrt** oder **Ungespeicherte Änderungen**. Grün kennzeichnet Verbindungen und Erfolg, Grau inaktive Zustände, Orange offene Punkte und Malteser-Rot besonders kritische Zustände.

![Mobiles Hauptfenster mit Vorgangsregistern und Schaltern in Version 5.1.1.](bilder/mobil.png)

### B.4 Ausgabe, Rückgabe, Tausch und Verlust

**Ausgabe:** Person aus dem Projekt wählen oder neu erfassen. Dienstbereiche, ausgebende Person, Datum und Anlass prüfen. Schlüssel, Chip, Transponder oder weitere Schließmedien hinzufügen. Nummern und Schließsystem sorgfältig abgleichen.

**Rückgabe:** Nur tatsächlich zurückgegebene Medien markieren. Nicht zurückgegebene Medien bleiben im Bestand. Bei Teilrückgabe die Auswahl besonders prüfen.

**Tausch:** Alte Medien zur Rückgabe auswählen, neue Medien hinzufügen. Alte und neue Berechtigungen vergleichen. Beide Seiten unterschreiben lassen.

**Verlustmeldung:** Verlorenes Medium und Anlass dokumentieren; tatsächliche Sperrwirkung einer elektronischen Berechtigung vor Ort kontrollieren. Bei mechanischen Schlüsseln die zuständige Stelle informieren.

**Serienausgabe:** Wiederholte Ausgaben erleichtern. Vor jedem Abschluss Person, Medien, Rechte und Unterschriften separat kontrollieren.

### B.5 KleverKey buchen und Fortschritt lesen

**Buchen und speichern** zeigt während der Verarbeitung den aktuellen Schritt an. Die Liste unterscheidet laufende, abgeschlossene, offene und fehlgeschlagene Schritte. Solange keine Dauer bekannt ist, erscheint ein unbestimmter Balken. Die Reihenfolge folgt der tatsächlichen Verarbeitung. Lokale Buchungen haben keine elektronischen Verarbeitungsschritte.

Nach erfolgreicher lokaler Ablage steht **PDF gespeichert**. Falls der Browser einen Download startet, steht **PDF zum Download bereitgestellt**. Bei einer Teilbuchung im Projekt den vorhandenen Eintrag unter **Offene Vorgänge** prüfen und fortsetzen. Bereits bestätigte Schritte werden durch die vorhandene Wiederaufnahmelogik berücksichtigt.


- Produktivmodus bedeutet echte Änderungen an Zutrittsrechten. Testmodus und rein lokaler Vorgang sind davon zu unterscheiden.
- **KleverKey-Produktivmodus** steht im Hauptfenster bei **Serienausgabe**. Auf Smartphones sind beide Schalter untereinander angeordnet. Die Verbindung startet im Testmodus. Beim Aktivieren muss ein Administrator oder Schlüsselverwalter die Warnung bestätigen. Der Status zeigt den aktiven Modus an.
- Während einer Buchung ist der Wechsel gesperrt. Abmelden oder Ablauf der autorisierten Sitzung beendet die Produktivfreigabe. Die nächste Verbindung startet im Testmodus.
- Bei der Rückfrage zur elektronischen Buchung zeigt **Ja** den nächsten Schritt an. KleverKey verbinden, im Hauptfenster den Produktivmodus aktivieren und erneut buchen. **Nein** speichert lokal.

![Buchungsanzeige nach bestätigter KleverKey-Aktualisierung mit synthetischen Testdaten.](bilder/buchungsstand.png)
- Im Serverbetrieb wird die persönliche Freigabe des konkreten Vorgangs mit den vorgesehenen Schritten verlangt. Freigabe erst erteilen, wenn PDF, Rollen, Medium, Benutzer und Rechte korrekt geprüft wurden.
- Bereits derselben Person eindeutig zugeordnete Transponder werden seit 5.0.2 nicht erneut zugewiesen. Fremdzuordnungen nicht ungeprüft überschreiben. Bei Konflikten tatsächlichen Besitzer im Portal kontrollieren.
- Zutrittsgruppen gezielt auswählen. Seit 5.0.1 wird die Mitgliedschaft einzeln über PATCH geändert und kontrolliert. Zeitgesteuerte Gruppen nur gemäß freigegebenem Funktionsumfang bearbeiten.
- Bei einer teilweise erfolgreichen Buchung Status und bestehende Vorgangsnummer prüfen, über offene Vorgänge fortsetzen statt erneut buchen.
- API-Erfolg meldet den Serverzustand; die tatsächliche Wirksamkeit an der Schließanlage ist getrennt zu prüfen.

### B.6 Unterschriften

Vor der Signatur müssen die Angaben stimmen. Auf dem Gerät unterschreiben, mit dem Mobil-Terminal unterschreiben oder einen externen Unterschriftslink erstellen. Geänderte unterschriftsrelevante Angaben erfordern neue Unterschriften. Gezeichnete Signaturen und technische Nachweise sind keine qualifizierten elektronischen Signaturen.

**Direkt:** Unterschriftsrolle wählen, mit Finger, Maus oder Stift zeichnen, übernehmen und kontrollieren.

**Mobil-Terminal:** Im Hauptfenster koppeln, Terminal unter der eigenen Anwendungsadresse /terminal/ öffnen, angezeigten Kopplungscode nutzen und den Terminalstatus als Status-Badge prüfen. Unterschriften oder Scan-Aufträge zum Terminal senden. Nach Abschluss trennen, insbesondere bei gemeinsam genutzten Geräten.

**Externer Link:** Für die gewünschte Rolle Link erstellen, Gültigkeit (bisher 24, 48, 72 Stunden) wählen und den Auftrag speichern. Link ausschließlich der vorgesehenen Person über E-Mail, Teams oder einen anderen freigegebenen Kanal senden. Empfänger braucht kein Konto; der Betreiber benötigt im neuen Serverbetrieb eine Berechtigung. Unter offenen Unterschriften Status prüfen, Auftrag öffnen und empfangene Unterschrift übernehmen. Bei geänderten Angaben alten Link widerrufen und neuen erstellen. Eine empfangene Unterschrift löst nicht automatisch eine Buchung aus. Identität und Inhalt gesondert prüfen.

### B.7 PDF speichern und erneut erstellen

Unter Einstellungen → PDF und Datenschutz Dateinamensvorlage, sichtbare Inhalte, Gegenstands-QR, Vorgangs-QR und JSON-Datenanhang einstellen. Beispiel: `{nachname}_{vorname}_{vorgang}_{datum}.pdf`.

Buchen und speichern legt das Dokument im gemerkten PDF-Ordner ab, sofern der Browser direkten Zugriff unterstützt; ansonsten Download. Unter iOS gegebenenfalls in Dateien sichern. Prüfen, ob die Datei wirklich vorhanden ist. PDFs sind separate Dateien, nicht automatisch verschlüsselt, nur weil das Projekt verschlüsselt ist.

**Fehlendes historisches PDF:** Werkzeuge → Bestandsverwaltung → Personen & Bestände → Person → Vorgangshistorie → PDF erneut erstellen. Historische Rückgaben und Ausgaben aus dem betreffenden Vorgang übernehmen, fehlende Angaben ergänzen, erneut unterschreiben und PDF speichern. Alte Angaben nicht erfinden; tatsächliches neues Unterschriftsdatum verwenden. Dieser Ablauf darf keine erneute Bestands- oder KleverKey-Buchung auslösen.

### B.8 Bestandsverwaltung und Suche

Die Suche filtert während der Eingabe. In der Bestandsverwaltung findet sie Personen, passende Nummern und Schließmedien. In den KleverKey-Listen, der Verwaltung und der Vorgangshistorie sucht sie innerhalb der jeweiligen Liste. In kurzen Listen lässt sie sich bei Bedarf ausklappen. **Suche leeren** zeigt wieder die ungefilterten Einträge. Vorhandene Status- und Dienstbereichsfilter bleiben verfügbar.

Bei **Person löschen**, **Konto löschen** und anderen kritischen Lösch- oder Rücksetzaktionen erscheint eine Bestätigung. **Zum Bestätigen halten** rund 1,5 Sekunden gedrückt halten. Der Balken zeigt die Dauer an. Vorzeitiges Loslassen bricht ab. Mit **Per Dialog bestätigen** steht eine Tastatur-Alternative zur Verfügung. Administratorpasswörter, Rollen und persönliche KleverKey-Freigaben werden weiterhin geprüft.


Das Projekt umfasst Personen, Schließmedien und Vorgangshistorie. Über die Übersicht sind Fortschritt und offene Ausgaben/Rückgaben erkennbar. Kategorien können sich überschneiden; Fortschritt bezieht sich auf abgeschlossene Personen.

- Personen & Bestände: Person suchen, Medien und Historie prüfen.
- Bestand hinzufügen: vorhandene Medien nacherfassen, nicht als neue Übergabe ausgeben.
- Bestand korrigieren: falsche Bestandsdaten mit Grund korrigieren.
- Offene Vorgänge: ausstehende oder teilweise ausgeführte Vorgänge prüfen.
- Offene Unterschriften: Signaturaufträge verwalten.
- Import & Export: geeignete Listen und kompatible Dokumente importieren, Auswertungen erstellen.
- Projekt: Projektdatei verwalten und sichern.

Beim Öffnen eines bestehenden Projekts den Arbeitsbereich verwenden, damit die Personenauswahl und der Hauptstatus aktiv sind. Nicht mehrere Personen gleichzeitig unkoordiniert an derselben maßgeblichen Projektdatei arbeiten lassen.

### B.9 Import und Export

CSV-Personallisten mit Vorname/Nachname und optionalen IDs nach Vorschau übernehmen; ähnlich benannte Personen nicht automatisch gleichsetzen. Kompatible PDFs mit strukturiertem Anhang bzw. vollständige mehrteilige Vorgangs-QR-Codes können zum strukturierten Import genutzt werden. Fremde Scans sind nicht automatisch auswertbar. Importdaten sind keine eigenständige Autorisierung für KleverKey-Schreibzugriffe. XLSX/CSV-Auswertungen ersetzen die Projektdatei nicht.

### B.10 Einstellungen, Bewegung und Datenschutz

Wenn im Betriebssystem oder im Browser **Bewegung reduzieren** aktiviert ist, deaktiviert der KeyManager dekorative Übergänge. Statusanzeigen, die Haltebestätigung und Tastaturbedienung bleiben verfügbar.

Dezente Ladeplatzhalter erscheinen beispielsweise während der Anmeldung, beim Öffnen einer Bestandsdatei oder beim Abrufen von Serverdaten. Sie enden, sobald der Vorgang abgeschlossen ist oder eine Fehlermeldung angezeigt wird.


Profile pro Gliederung, Dienstbereiche, Schließsysteme, Medientypen, Vorlagen, Ansprechpartner, PDF- und Datenschutzoptionen passend konfigurieren. Im Serverbetrieb werden freigegebene zentrale Einstellungen nach Anmeldung geladen; lokale Dateiverknüpfungen können pro Gerät erneut nötig sein.

Online-Verbindung ist für Anmeldung, KleverKey, externe Signaturlinks und Terminal-Übertragung erforderlich. Nach vollständigem Online-Erststart können unterstützte lokale Funktionen offline weiter verfügbar sein. Keine API-Schlüssel, Projektdateien, personenbezogenen PDFs oder Signaturlinks öffentlich teilen.

### B.11 Signierte Updates und Wiederherstellung

Wenn in 5.1.0 die Updateverwaltung nicht geladen wird, 5.1.1 einmalig als vollständiges ZIP über die vorhandene Installation hochladen. Der private Datenordner, Konten und vorhandene Gliederungen bleiben erhalten. Spätere kompatible Stable-Versionen lassen sich unter **Einstellungen → Updates & Wiederherstellung** installieren. Der Bereich ist nur als Administrator sichtbar. Ein Klick auf **Version 5.1.1** im Hauptfenster öffnet ihn direkt.

![Updateverwaltung in einem mobilen Test-Viewport.](bilder/updates-390.png)

1. Unter **Systeminformationen** die Updatefähigkeit prüfen. PNG, PDF und Bestandsdateien auf dem Gerät bleiben bei der Installation unangetastet.
2. **Nach Updates suchen** und **Änderungsübersicht anzeigen** wählen. Die automatische Suche prüft standardmäßig nach der Anmeldung. Das Intervall lässt sich auf wöchentlich oder manuell setzen. **Später erinnern** blendet den Hinweis für 24 Stunden aus.
3. **Update herunterladen** wählen. Für die Installation per Datei stattdessen das offizielle ZIP auswählen oder auf dem PC auf das Dateifeld ziehen. Auf iPhone und iPad das ZIP in der Dateien-App auswählen. Für die dritte Variante den offiziellen Release-Link oder ZIP-Link über **GitHub-Link laden** öffnen.
4. Vorgänge an allen Geräten abschließen, Bestände speichern und das Mobil-Terminal trennen. Aktuelles Administratorpasswort eingeben und **Update installieren** bestätigen. Der Fortschritt zeigt die tatsächlich ausgeführte Phase.
5. Wenn das Paket geprüft und installiert ist, versucht die Web-App, sich zu aktualisieren. Falls andere KeyManager-Fenster offen sind, diese schließen und **Web-App aktualisieren** wählen. Danach das Mobil-Terminal aktualisieren. Bei einer abgelaufenen Dateifreigabe die Bestandsdatei oder den PDF-Zielordner erneut auswählen.

**Voraussetzungen.** PHP-ZIP und OpenSSL, auf demselben Dateisystem liegende Programm- und private Datenordner, sichere PHP-Schreibrechte und ausreichend freier Platz. Für GitHub-Downloads zusätzlich PHP-cURL und ausgehendes HTTPS. Mit KeyHelp im Hosting-Dateimanager zuerst prüfen, welcher Benutzer für die Website Dateien besitzt. Sichere Rechte für diesen Benutzer festlegen lassen. Wenn `open_basedir` aktiv ist, muss PHP seinen privaten Ordner außerhalb des Webroots weiterhin erreichen können. Ohne cURL bleibt der ZIP-Upload möglich, sofern die übrigen Voraussetzungen erfüllt sind. Wenn der Server die Funktion disk_free_space sperrt, erklärt der KeyManager die Einschränkung und lässt die Updateverwaltung sichtbar. Eine automatische Installation erfordert weiterhin bestätigten freien Speicher. Nutze das manuelle Update oder bitte den Hoster, gezielt diese PHP-Funktion zu prüfen. Das private Protokoll update-diagnose.log enthält den Diagnosecode ohne vertrauliche Pfade oder Zugangsdaten.

**Sicherung.** Vor der Installation und vor einem Programm-Rollback wird eine verschlüsselte Sicherung angelegt. Standardmäßig bleiben drei Sicherungen erhalten. Für einen Download ein separates Sicherungspasswort mit mindestens zwölf Zeichen vergeben und getrennt verwahren.

**Wiederherstellung.** Als Administrator eine geprüfte Sicherung wählen und die Wiederherstellung bestätigen. Sie setzt nur Softwaredateien zurück. Später entstandene Buchungen und aktuelle Serverdaten bleiben erhalten. Ist die Oberfläche beschädigt, im bisherigen Anwendungsordner die Adresse `update-recovery.php` direkt öffnen. Ist auch diese Seite nicht erreichbar, im Hosting-Dateimanager den aktuellen privaten Ordner sichern und das zuletzt geprüfte vollständige ZIP für das Programm manuell hochladen. Vor Wiederherstellung eines privaten Datenstands spätere Buchungen abgleichen.

**Signatur oder Upload abgelehnt.** Das vollständige Stable-ZIP aus den Release-Dateien des offiziellen KeyManager-Repositories verwenden. GitHubs automatisch erzeugtes Quellcode-Archiv ist dafür ungeeignet. Bei einem abgebrochenen Upload erneut auswählen, und bei einem zu niedrigen Uploadlimit den Anbieter fragen oder manuell aktualisieren. Die Signaturprüfung bleibt eingeschaltet.

### B.12 Wenn etwas nicht funktioniert

| Situation | Maßnahme |
|---|---|
| API gesperrt | Separat neu verbinden |
| Projekt nicht im Hauptstatus | Arbeitsbereich öffnen |
| Fremdzuordnung eines Transponders | Stoppen und Besitzer verifizieren |
| Teilweise Buchung | Journal / offene Vorgänge prüfen; keine Doppelbuchung |
| PDF fehlt | Ablage kontrollieren oder historisches PDF erneut erstellen |
| Terminal nicht verbunden | Kopplung, Zeitlimit und Netzwerk kontrollieren |
| Link abgelaufen | Auftrag prüfen, neuen Link für unveränderten Inhalt erstellen |



## Teil C · Administration & Sicherheit

Die Dokumentation stützt sich auf die Version 5.1.1, die Vorversion und die beobachtete KeyHelp-Ersteinrichtung. Die gezielten Prüfungen stehen im Prüfbericht.

### C.1 Betriebsmodell

Die Anwendung nutzt im Serverbetrieb geschützte Dateien statt einer Datenbank. Persönliche Betreiberkonten und serverseitige Rollen, zentrale Einstellungen und ein Buchungsjournal sollen reguläre elektronische Änderungen nachvollziehbar machen. Lokale Projekte und PDFs bleiben eigenständige Dateien; eine vorhandene Serveranmeldung bedeutet nicht, dass Bestand oder PDFs automatisch zentral gesichert werden.

```mermaid
flowchart TD
 A[Browser / lokales Projekt und PDF] <-->|HTTPS| B[PHP-Endpunkte]
 B --> C[Privater dauerhafter Speicher]
 C --> D[Konten, Einstellungen, Zugangsdaten, Journal]
 B <-->|Freigegebene API-Aufrufe| E[KleverKey]
 F[Empfänger ohne Konto] -->|Zeitlich begrenzter Link| B
```

### C.2 Aufgaben und Rollen

| Rolle | Zweck |
|---|---|
| Administrator | Benutzer, Rollen, zentrale Einstellungen und KleverKey-Zugang verwalten |
| Schlüsselverwalter | Freigegebene Vorgänge und konkrete elektronische Buchungsschritte durchführen |
| Leser | Freigegebene Daten lesen, keine serverseitigen Buchungen veranlassen |

Konten pro Person, nicht als gemeinsames Dienstpasswort anlegen. Berechtigungen nach Aufgaben und Gliederung vergeben; eine lokale, konto-freie Nutzung bleibt vorgesehen und ersetzt keine Zugriffskontrolle auf gemeinsam genutzte lokale Projektdateien. Benutzer beim Aufgabenwechsel deaktivieren bzw. Rechte anpassen. Kontolöschungen bei KleverKey nur mit der vorgesehenen persönlichen Verwaltungsfreigabe.

### C.3 Sichere Ersteinrichtung

Die Installationsanleitung beschreibt den automatischen und manuellen KeyHelp-Weg. Das erste Administratorkonto benötigt die einmalige Freigabedatei, die über Hosting-Zugriff hochgeladen wird. Der private Speicher muss dauerhaft, nicht öffentlich erreichbar und unter der PHP-Betriebsidentität beschreibbar sein. Bei einem vorhandenen Datenordner nie ungeprüft eine neue Instanz initialisieren.

HTTPS und PHP ab 8.1 mit Sitzungsunterstützung und OpenSSL verwenden; PHP-cURL für KleverKey. Private Ordner müssen der PHP-Betriebsidentität gehören (0700), private Dateien 0600. PHP-Endpunkte müssen tatsächlich ausgeführt und dürfen nicht als Quelltext ausgeliefert werden. Anwendungs- und private Datenverzeichnisse getrennt sichern. Zugangsdaten, echte Daten und Freigabedateien gehören niemals in ein öffentliches Repository.

### C.4 Zentrale Konfiguration und KleverKey

Admin importiert bisherige Einstellungen und verschlüsselte API-Dateien einmalig. Zugangsdaten sollen ausschließlich serverseitig für berechtigte Nutzer verwendet werden. Clientseitige Exporte der allgemeinen Einstellungen dürfen nicht als Transport für ungeschützte API-Schlüssel dienen.

Richtigen Organisationsbezug, Konto und Modus prüfen. Persönliche Buchungsfreigabe muss an konkrete Schritte und Ziel-IDs gebunden sein. Erst nach fachlicher Überprüfung der Angaben freigeben. Die Einmalfreigabe gilt drei Minuten. Bei offener Buchung ohne bestätigten Nachweis nach Browserwechsel das ursprüngliche unterschriebene PDF erneut auswählen; fehlt es, Anbieterzustand administrativ prüfen. Bei Kompromittierungsverdacht Zugang sperren und den betroffenen API-Schlüssel im Herstellerportal widerrufen/ersetzen. Keine Passwörter oder API-Schlüssel in Support-Screenshots oder Logs teilen.

### C.5 Journal, Wiederaufnahme und Signaturnachweis

Buchungen werden nach der beschriebenen Implementierung im Projekt und zusätzlich in einem geschützten Serverjournal dokumentiert. Bei Störungen tatsächliche KleverKey-Zuordnung, einzelnen Schrittstatus, Projektstand und PDF-Ablage abgleichen. Bereits bestätigte Schritte nicht blind wiederholen. Aufbewahrung der Sicherheits- und Buchungsprotokolle: vom Projektverantwortlichen festgelegter Standard 12 Monate, konfigurierbar; die tatsächlich konfigurierte Frist kontrollieren.

Der technische Nachweis bindet Prüfsumme, Vorgang, Unterschriftsrollen und persönliche Freigabe. **Grenze:** Der Server kann daraus nicht unabhängig ableiten, dass die gezeichnete Unterschrift tatsächlich von der vorgesehenen Person stammt oder dass diese genau das sichtbare PDF geprüft hat. Betreiber prüfen Inhalt und Identität, bei beaufsichtigten Übergaben auch die Unterschriftsleistung. Externe Links belegen nicht allein die Identität des Empfängers. Der Einsatz ist keine qualifizierte elektronische Signatur.

### C.6 Datensicherung und Wiederherstellung

| Datenbestand | Sicherungsort |
|---|---|
| Vollständiges Installationspaket und individuelle Pfadkonfiguration | Gesicherter Administrationsbereich |
| Gesamter privater Serverdatenordner, einschließlich Schlüsselmaterial, Konten, zentraler Einstellungen, Journal und geschützter Aufträge | Konsistente, zugriffsgeschützte Hostingsicherung |
| Verschlüsselte Projekte und ggf. ältere API-Dateien | Geschützter Dateispeicher |
| PDFs und Auswertungen | Gesondertes geschütztes Dokumentenarchiv |

Serververwaltung → Konfiguration sichern erstellt eine verschlüsselte administrative Sicherung. Auf dem Zielsystem zunächst einen temporären Administrator anlegen, dann Sicherung einspielen und mit einem aus der Sicherung übernommenen Administratorkonto neu anmelden. Der Konfigurationsexport enthält weder lokale Projekte noch historische Audit-Daten und Journale. Für vollständige Wiederherstellung ist die separate Hostingsicherung notwendig. Sicherungsschlüssel und Kennwörter separat geschützt verwahren. Vor Update laufende Vorgänge abschließen oder dokumentieren. Rücksicherung auf isoliertem Pfad mit Testprojekt durchführen; ursprünglichen Speicherpfad bzw. gesicherte Schlüssel erhalten. Keine ungeprüfte Rücksicherung über laufende Buchungen. Nach Restore Kontoanmeldung, zentrale Einstellungen, Journal und bestätigte Buchungsschritte prüfen; API-Verbindung zunächst lesend testen.

### C.7 Sicherheitsrelevante Betriebsregeln

- Kein öffentlicher Zugriff auf die private Datenablage, auch nicht über andere Domains oder Aliase.
- Keine pauschale Erweiterung von Dateirechten und keine globale Aufhebung der PHP-Beschränkungen, um eine Einrichtung zu erzwingen.
- Persönliche Anmeldung und Rolle prüfen, keine produktiven Buchungen mit Testdaten auslösen.
- Nicht benötigte Terminalverbindungen trennen und offene Signaturlinks widerrufen.
- Aufbewahrungsfristen für Projekte, PDFs und Protokolle getrennt festlegen.
- Bei Fehlern erst Zustand sichern; nicht die gleiche Übergabe als neuen Vorgang anlegen.
- Bei einer tatsächlichen Zutrittsänderung auch die Wirksamkeit vor Ort kontrollieren.

### C.8 Praxiserfahrung und Prüfgrenzen

In der KeyHelp-Praxis mit 5.0.3 war der private Speicher zunächst für PHP nicht erreichbar. Die Einrichtung gelang nach Korrektur des Eigentümers im privaten Bereich. Beobachtet wurden außerdem die Übernahme mehrerer Gliederungsprofile, die Anmeldung am iPhone, der lesende KleverKey-Abruf und das Öffnen des vorhandenen Bestands. Die Kapitel zur Einrichtung übertragen die daraus gewonnenen Hinweise auf 5.1.1.

Die Ergebnisse der automatisierten Prüfungen zu 5.1.1 stehen im Prüfbericht des Releases. Für den produktiven Einsatz prüfen Verantwortliche den privaten Speicher, die Gerätezulassungen und die tatsächliche Zutrittswirkung vor Ort.
