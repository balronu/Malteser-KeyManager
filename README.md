# Malteser KeyManager

**Schließmedien sicher verwalten. Übergaben einfach dokumentieren.**

Im Rahmen der Schließanlagenumstellung bei den Maltesern in Saarbrücken entstand eine webbasierte Anwendung zur Verwaltung von Schlüsseln, Transpondern, Chips und Zutrittskarten. Ziel ist es, Verwaltungsaufwand und doppelte Dateneingaben zu reduzieren und Vorgänge digital nachvollziehbar zu dokumentieren.

## Download – Version 5.0.1 Stable

| Datei | Download |
| --- | --- |
| Vollständiges Installationspaket inklusive Quellcode | [ZIP herunterladen](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.0.1/Malteser_KeyManager_5.0.1_Stable.zip) |
| Installations- und Benutzerhandbuch (22 Seiten) | [PDF herunterladen](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.0.1/Malteser_KeyManager_5.0.1_Handbuch.pdf) |

[Alle Releases und Versionsinformationen](https://github.com/balronu/Malteser-KeyManager/releases)

## Installation

1. Das oben verlinkte Installationspaket herunterladen und vollständig entpacken.
2. Alle enthaltenen Dateien und Ordner auf einen geeigneten HTTPS-Webserver übertragen. Die `index.html` muss direkt im Installationsordner liegen.
3. Für KleverKey und Mobil-Terminal die PHP-Voraussetzungen gemäß Handbuch beachten.
4. Anwendung im Browser öffnen, Profil einrichten und mit Testdaten prüfen.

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

Version **5.0.1 Stable** ändert KleverKey-Gruppenmitgliedschaften per PATCH. Der KeyManager liest vor und nach der Änderung den Gruppenstand. Zeitgesteuerte Gruppen werden bis zur praktischen Prüfung in einer freigegebenen KleverKey-Testorganisation weiterhin im Portal bearbeitet. Der Quellcode ist im Quellstand des Releases und im vollständigen Installationspaket enthalten.

[Änderungsübersicht](CHANGELOG.md) · [Prüfbericht](PRUEFBERICHT_5.0.1.md) · [Vorheriges Release 5.0.0](https://github.com/Balronu/Malteser-KeyManager/releases/tag/v5.0.0)

Vor einem produktiven Einsatz sind Datenschutz, Zugriffsschutz und die tatsächliche Wirksamkeit elektronischer Zutrittsberechtigungen vor Ort zu prüfen. Gezeichnete Unterschriften sind keine qualifizierten elektronischen Signaturen.

## Kontakt

Michael Dick – Malteser Stadtgliederung Saarbrücken

Eine digitale Lösung aus den eigenen Reihen – aus der Praxis für die Praxis, entwickelt mit künstlicher Intelligenz.
