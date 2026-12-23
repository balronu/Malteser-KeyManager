# Malteser KeyManager

**Schließmedien sicher verwalten. Übergaben einfach dokumentieren.**

Im Rahmen der Schließanlagenumstellung bei den Maltesern in Saarbrücken entstand eine webbasierte Anwendung zur Verwaltung von Schlüsseln, Transpondern, Chips und Zutrittskarten. Ziel ist es, Verwaltungsaufwand und doppelte Dateneingaben zu reduzieren und Vorgänge digital nachvollziehbar zu dokumentieren.

## Download – aktuelle Stable-Version

**Stand 23.12.2026: Version 5.0.3 Stable.** Die neueste Stable-Version und alle zugehörigen Dateien sind dauerhaft über die [aktuelle Veröffentlichung](https://github.com/balronu/Malteser-KeyManager/releases/latest) erreichbar.

| Datei | Download |
| --- | --- |
| Vollständiges Installationspaket inklusive Quellcode | [Malteser_KeyManager_5.0.3_Stable.zip](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.0.3/Malteser_KeyManager_5.0.3_Stable.zip) |
| Installation & Migration (inkl. KeyHelp) | [PDF](docs/5.0.3/Malteser_KeyManager_5.0.3_Installationsanleitung.pdf) · [Text](docs/5.0.3/INSTALLATION.md) |
| Benutzerhandbuch | [PDF](docs/5.0.3/Malteser_KeyManager_5.0.3_Benutzerhandbuch.pdf) · [Text](docs/5.0.3/BENUTZERHANDBUCH.md) |
| Administration & Sicherheit | [PDF](docs/5.0.3/Malteser_KeyManager_5.0.3_Administrationshandbuch.pdf) · [Text](docs/5.0.3/ADMINISTRATION.md) |
| SHA-256-Prüfsummen | [SHA256SUMS.txt](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.0.3/SHA256SUMS.txt) |

[Versionsdokumentation 5.0.3](docs/5.0.3/README.md) · [Alle Releases](https://github.com/balronu/Malteser-KeyManager/releases)

## Installation

1. Die aktuelle Release-Seite öffnen, unter „Assets“ das ausdrücklich benannte KeyManager-Installations-ZIP herunterladen und vollständig entpacken.
2. Alle enthaltenen Dateien und Ordner auf einen geeigneten HTTPS-Webserver übertragen. Die `index.html` muss direkt im Installationsordner liegen.
3. Für Serverbetrieb HTTPS und PHP ab 8.1 mit Sitzungsunterstützung und OpenSSL bereitstellen; für KleverKey zusätzlich PHP-cURL. Der Einrichtungsassistent sucht einen dauerhaften privaten Speicher außerhalb aller Webverzeichnisse.
4. Anwendung öffnen, **Server einrichten** bzw. **Anmelden** wählen. Die einmalige Freigabedatei gemäß [Installationsanleitung](docs/5.0.3/INSTALLATION.md) hochladen, Administrator anlegen, Einstellungen übernehmen. Bei ausschließlich lokaler Verwaltung ist kein Serverkonto erforderlich.
5. Projekt und KleverKey über **Arbeitsbereich öffnen** gemeinsam aktivieren; vor produktiven Buchungen Daten und Rechte kontrollieren.

**Wichtig:** Das automatisch von GitHub erzeugte „Source code (zip)“-Archiv ist nicht das Installationspaket. Bitte das ausdrücklich benannte ZIP verwenden.

## Funktionen

- Schließmedienverwaltung: Ausgabe, Rückgabe, Tausch und Verlustmeldungen
- Bestandsverwaltung: Personen, Dienstbereiche, Schließmedien und Vorgangshistorie
- KleverKey-Anbindung: Benutzeranlage, Transponderzuweisung und unterstützte Zutrittsgruppen
- Digitale Unterschriften am Gerät, über ein gekoppeltes Smartphone oder externe Unterschriftslinks
- PDF-Dokumentation unterschriebener Übergabeprotokolle
- QR-Code und NFC mit kompatiblen Endgeräten
- Auswertungen zum Fortschritt der Schließanlagenumstellung
- Import und Export von Personallisten, Bestandsdaten, Excel-Auswertungen und kompatiblen Übergabeprotokollen

## Arbeitsablauf

Person auswählen → Schließmedien und Berechtigungen erfassen → unterschreiben lassen → buchen und speichern.

## Technische Besonderheiten

- PC, Tablet und Smartphone; installierbare Web-App
- Keine zentrale Datenbank erforderlich
- Optional verschlüsselte Projektdateien und verschlüsselte API-Zugangsdaten
- Wesentliche Funktionen offline verfügbar
- Anpassbar an unterschiedliche Gliederungen, auch ohne KleverKey nutzbar
- Verknüpfung in der MalteserCloud möglich
- HTTPS; für serverseitige Schnittstellen PHP erforderlich

## Entwicklung mit künstlicher Intelligenz

Die gesamte Anwendung wurde mithilfe künstlicher Intelligenz entwickelt. Von der Konzeption über Programmierung, Benutzeroberfläche und API-Anbindung bis hin zu Fehleranalyse, automatisierten Softwaretests und Benutzerhandbuch kamen ChatGPT und Codex zum Einsatz. Fachliche Anforderungen, praktische Erfahrungen und Rückmeldungen aus dem Malteser-Alltag bildeten die Grundlage.

## Entwicklungsstand

Die ursprüngliche Version **5.0.0 Stable** wurde nach Angaben des Entwicklers abgenommen. Version 5.0.3 vereinfacht die Server-Ersteinrichtung, sucht geschützten Speicher automatisch und ermöglicht die Übernahme vorhandener Einstellungen. Persönliche Serverkonten, geschützte zentrale Funktionen und konkrete Buchungsfreigaben sind in den drei Handbüchern beschrieben. Die Verbesserungen der Versionen 5.0.1 und 5.0.2 bleiben erhalten. Die Stable-Freigabe für 5.0.3 erfolgte am 23.12.2026 durch den Projektverantwortlichen. Automatisierte Tests sind im jeweiligen Release dokumentiert. Die Prüfung produktiver KleverKey-Buchungen und der Einsatzbedingungen vor Ort bleiben davon getrennt.

Das aktuelle Installationspaket einschließlich Quellcode steht unter [Releases](https://github.com/balronu/Malteser-KeyManager/releases/latest) zum Download bereit. Der Quellcode liegt derzeit im Installations-ZIP und nicht als einzelne Dateien im Hauptbranch vor. Weitere Praxiserfahrungen fließen in die Entwicklung ein.

Vor einem produktiven Einsatz sind Datenschutz, Zugriffsschutz und die tatsächliche Wirksamkeit elektronischer Zutrittsberechtigungen vor Ort zu prüfen. Gezeichnete Unterschriften sind keine qualifizierten elektronischen Signaturen.

## Kontakt

Michael Dick – Malteser Stadtgliederung Saarbrücken

Eine digitale Lösung aus den eigenen Reihen – aus der Praxis für die Praxis, entwickelt mit künstlicher Intelligenz.
