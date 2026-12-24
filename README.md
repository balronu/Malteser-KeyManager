# Malteser KeyManager

**Schließmedien sicher verwalten. Übergaben einfach dokumentieren.**

Im Rahmen der Schließanlagenumstellung bei den Maltesern in Saarbrücken entstand eine webbasierte Anwendung zur Verwaltung von Schlüsseln, Transpondern, Chips und Zutrittskarten. Ziel ist es, Verwaltungsaufwand und doppelte Dateneingaben zu reduzieren und Vorgänge digital nachvollziehbar zu dokumentieren.

## Download – aktuelle Stable-Version

**Version 5.1.1 Stable.** Die neueste Stable-Version und alle zugehörigen Dateien sind dauerhaft über die [aktuelle Veröffentlichung](https://github.com/balronu/Malteser-KeyManager/releases/latest) erreichbar.

| Datei | Download |
| --- | --- |
| Vollständiges Installationspaket inklusive Quellcode | [Malteser_KeyManager_5.1.1_Stable.zip](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.1.1/Malteser_KeyManager_5.1.1_Stable.zip) |
| Gesamthandbuch – Installation & Migration (inkl. KeyHelp), Bedienung, Administration & Sicherheit | [PDF](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.1.1/Malteser_KeyManager_5.1.1_Handbuch.pdf) · [Text](docs/5.1.1/HANDBUCH.md) |
| Signiertes Dateimanifest | [JSON](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.1.1/Malteser_KeyManager_5.1.1_UpdateManifest.json) · [Signatur](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.1.1/Malteser_KeyManager_5.1.1_UpdateManifest.sig) |
| SHA-256-Prüfsummen | [SHA256SUMS.txt](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.1.1/SHA256SUMS.txt) |

[Prüfbericht](PRUEFBERICHT_5.1.1.md) · [Aktuelles Release](https://github.com/balronu/Malteser-KeyManager/releases/latest)

Administratoren öffnen **Updates & Wiederherstellung** über die Versionszeile. 5.1.1 zeigt konkrete Hosting-Hinweise, wenn eine PHP-Prüfung gesperrt ist. Öffnet sich die Updateverwaltung in 5.1.0 nicht, das vollständige ZIP für 5.1.1 manuell in den bestehenden Anwendungsordner hochladen. Konten und der private Datenordner bleiben erhalten.

## Installation

1. Die aktuelle Release-Seite öffnen, unter „Assets“ das ausdrücklich benannte KeyManager-Installations-ZIP herunterladen und vollständig entpacken.
2. Alle enthaltenen Dateien und Ordner auf einen geeigneten HTTPS-Webserver übertragen. Die `index.html` muss direkt im Installationsordner liegen.
3. Für Serverbetrieb HTTPS und PHP ab 8.1 mit Sitzungsunterstützung und OpenSSL bereitstellen; für KleverKey zusätzlich PHP-cURL. Der Einrichtungsassistent sucht einen dauerhaften privaten Speicher außerhalb aller Webverzeichnisse.
4. Anwendung öffnen, **Server einrichten** bzw. **Anmelden** wählen. Die einmalige Freigabedatei gemäß [Gesamthandbuch, Teil A](docs/5.1.1/HANDBUCH.md) hochladen, Administrator anlegen, Einstellungen übernehmen. Bei ausschließlich lokaler Verwaltung ist kein Serverkonto erforderlich.
5. Persönlich anmelden und den angezeigten Arbeitsbereich prüfen. Den Produktivmodus bei Bedarf im Hauptfenster aktivieren.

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

Die aktuelle Stable-Version öffnet nach der Anmeldung den gemerkten Arbeitsbereich, sofern Browser und Einstellungen den Zugriff erlauben. KleverKey startet im Testmodus. Rechte für tatsächliche Buchungen werden im Hauptfenster aktiviert und serverseitig kontrolliert.

Vor einem produktiven Einsatz sind Datenschutz, Zugriffsschutz und die tatsächliche Wirksamkeit elektronischer Zutrittsberechtigungen vor Ort zu prüfen. Gezeichnete Unterschriften sind keine qualifizierten elektronischen Signaturen.

## Kontakt

Michael Dick – Malteser Stadtgliederung Saarbrücken

Eine digitale Lösung aus den eigenen Reihen – aus der Praxis für die Praxis, entwickelt mit künstlicher Intelligenz.
