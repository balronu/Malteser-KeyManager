# Malteser KeyManager

**Schließmedien sicher verwalten. Übergaben einfach dokumentieren.**

Im Rahmen der Schließanlagenumstellung bei den Maltesern in Saarbrücken entstand eine webbasierte Anwendung zur Verwaltung von Schlüsseln, Transpondern, Chips und Zutrittskarten. Ziel ist es, Verwaltungsaufwand und doppelte Dateneingaben zu reduzieren und Vorgänge digital nachvollziehbar zu dokumentieren.

## Download – aktuelle Stable-Version

**Stand 24.12.2026: Version 5.0.4 Stable (Arbeitsbereich-Update).** Die neueste Stable-Version und alle zugehörigen Dateien sind dauerhaft über die [aktuelle Veröffentlichung](https://github.com/balronu/Malteser-KeyManager/releases/latest) erreichbar.

| Datei | Download |
| --- | --- |
| Vollständiges Installationspaket inklusive Quellcode – Arbeitsbereich-Update | [Malteser_KeyManager_5.0.4_Stable_Arbeitsbereich.zip](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.0.4/Malteser_KeyManager_5.0.4_Stable_Arbeitsbereich.zip) |
| Gesamthandbuch – Installation & Migration (inkl. KeyHelp), Bedienung, Administration & Sicherheit | [Handbuch 5.0.4 (PDF, Arbeitsbereich-Update)](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.0.4/Malteser_KeyManager_5.0.4_Handbuch_Arbeitsbereich.pdf) |
| Prüfbericht | [PRUEFBERICHT_5.0.4_Arbeitsbereich.md](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.0.4/PRUEFBERICHT_5.0.4_Arbeitsbereich.md) |
| SHA-256-Prüfsummen | [SHA256SUMS_Arbeitsbereich.txt](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.0.4/SHA256SUMS_Arbeitsbereich.txt) |

Auch bei einer bereits installierten Version 5.0.4 ist das oben genannte Arbeitsbereich-Update die aktuelle Paketfassung. Die sichtbare Versionsnummer bleibt 5.0.4.

[Aktuelles Release](https://github.com/balronu/Malteser-KeyManager/releases/latest)

## Installation

1. Die aktuelle Release-Seite öffnen, unter „Assets“ das ausdrücklich benannte KeyManager-Installations-ZIP herunterladen und vollständig entpacken.
2. Alle enthaltenen Dateien und Ordner auf einen geeigneten HTTPS-Webserver übertragen. Die `index.html` muss direkt im Installationsordner liegen.
3. Für Serverbetrieb HTTPS und PHP ab 8.1 mit Sitzungsunterstützung und OpenSSL bereitstellen; für KleverKey zusätzlich PHP-cURL. Der Einrichtungsassistent sucht einen dauerhaften privaten Speicher außerhalb aller Webverzeichnisse.
4. Anwendung öffnen, **Server einrichten** bzw. **Anmelden** wählen. Die einmalige Freigabedatei gemäß [Gesamthandbuch 5.0.4](https://github.com/balronu/Malteser-KeyManager/releases/download/v5.0.4/Malteser_KeyManager_5.0.4_Handbuch_Arbeitsbereich.pdf) hochladen, Administrator anlegen, Einstellungen übernehmen. Bei ausschließlich lokaler Verwaltung ist kein Serverkonto erforderlich.
5. Bei persönlicher Anmeldung können der gemerkte Bestand bei gültiger Dateifreigabe und zentral eingerichtetes KleverKey lesend automatisch geöffnet werden. Beide Automatiken sind persönlich konfigurierbar. Bei Bedarf **Arbeitsbereich öffnen** verwenden; vor produktiven Buchungen Daten und Rechte kontrollieren.
6. Bei einem Update den bisherigen privaten Serverdatenordner beibehalten, laufende Vorgänge abschließen und die PWA-Updates in Hauptanwendung und Terminal aktivieren.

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

Die ursprüngliche Version **5.0.0 Stable** wurde nach Angaben des Entwicklers abgenommen. Version 5.0.3 vereinfacht die Server-Ersteinrichtung, sucht geschützten Speicher automatisch und ermöglicht die Übernahme vorhandener Einstellungen. Persönliche Serverkonten, geschützte zentrale Funktionen und konkrete Buchungsfreigaben sind im Gesamthandbuch beschrieben. Die Verbesserungen der Versionen 5.0.1 und 5.0.2 bleiben erhalten. Version 5.0.4 öffnet auf Wunsch bei der persönlichen Anmeldung den gemerkten Bestand und die zentral eingerichtete KleverKey-Verbindung (lesend). Das Arbeitsbereich-Update versucht das soeben eingegebene Anmeldepasswort lokal zum Entsperren einer gemerkten verschlüsselten Bestandsdatei. Bei einem abweichenden Passwort bleibt die separate Projektpasswortabfrage bestehen; diese Option ist standardmäßig aktiv und in den persönlichen Servereinstellungen abschaltbar. Das Passwort wird für diesen lokalen Versuch nicht gespeichert und nicht erneut an den Server übertragen. Der Produktivmodus ist im Hauptfenster umschaltbar; elektronische Schreibzugriffe erfordern eine berechtigte serverseitige Sitzung und die persönliche Freigabe der vorgesehenen Operationen. Die Version wurde am 24.12.2026 als Stable veröffentlicht. Der veröffentlichte Prüfbericht dokumentiert 58 bestandene Chromium-/Modellprüfungen, 22 PHP-Prüffälle und drei gezielte Linux-WebKit-Prüfungen; KleverKey wurde simuliert. Produktivhosting und physische Geräte waren nicht Teil dieser Prüfung. Automatisierte Tests sind im jeweiligen Release dokumentiert. Die Prüfung produktiver KleverKey-Buchungen und der Einsatzbedingungen vor Ort bleiben davon getrennt.

Das aktuelle Installationspaket einschließlich Quellcode steht unter [Releases](https://github.com/balronu/Malteser-KeyManager/releases/latest) zum Download bereit. Der Quellcode liegt derzeit im Installations-ZIP und nicht als einzelne Dateien im Hauptbranch vor. Weitere Praxiserfahrungen fließen in die Entwicklung ein.

Vor einem produktiven Einsatz sind Datenschutz, Zugriffsschutz und die tatsächliche Wirksamkeit elektronischer Zutrittsberechtigungen vor Ort zu prüfen. Gezeichnete Unterschriften sind keine qualifizierten elektronischen Signaturen.

## Kontakt

Michael Dick – Malteser Stadtgliederung Saarbrücken

Eine digitale Lösung aus den eigenen Reihen – aus der Praxis für die Praxis, entwickelt mit künstlicher Intelligenz.
