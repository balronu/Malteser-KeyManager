# Prüfbericht für Malteser KeyManager 5.0.5 Stable

Ausgangspunkt war der tatsächlich veröffentlichte Stand 5.0.4 Stable mit Arbeitsbereich-Update. Die Sitzungs- und Buchungsprüfungen liefen lokal mit synthetischen Testdaten. KleverKey-Schreibzugriffe wurden durch den Testanbieter simuliert.

| Bereich | Geprüft |
| --- | --- |
| Oberfläche | Desktop und mobile Viewports, Registerwechsel, Schalter, Fokus in Bestätigungsdialogen, sichtbarer Haltefortschritt, Abbruch beim frühen Loslassen, Bestätigen durch Halten und die Tastatur-Alternative |
| Suche und Laden | Live-Filter und Löschen des Suchbegriffs, vorübergehende KleverKey-Ladeanzeige bei erfolgreichem und fehlgeschlagenem Abruf |
| Buchung | Lokaler Vorgang ohne elektronische Schritte, direkte PDF-Ablage und Download, laufender Fortschritt, bestätigter KleverKey-Abschluss, teilweise ausgeführte simulierte elektronische Buchung mit offenem Kontrollschritt, keine Doppelzuordnung |
| Bestand und Rollen | Bestehende Projekt- und KleverKey-Berechtigungen, persönliche Freigaben, Projekt öffnen und speichern, automatische Anmeldung und Arbeitsbereich, Erkennen bereits zugeordneter Medien |
| Update | Update beider Service Worker von 5.0.4 mit Arbeitsbereich-Update, Browser-Einstellungen und parallele Caches erhalten, Offline-Neustart, private Serverdaten und Einstellungen beim Versionswechsel erhalten |
| Paket | 53 Paketdateien, deterministischer ZIP-Build, ZIP-Integrität, vier negative Paketprüfungen, Asset-Integritätswerte, JavaScript- und PHP-Syntax |
| Handbuch | PDF mit Titelblatt, Inhaltsverzeichnis, Seitenzahlen, neuen Screenshots der Testinstallation, Ablaufgrafiken, internem Kapitelaufbau und KeyHelp-Praxisanleitung |

## Prüfgrenzen

Digitale Mobilansichten wurden mit Browser-Viewports emuliert. Echte iPhone-, iPad- und Android-Hardware, produktive KleverKey-Schreibvorgänge und ein Deployment auf dem Produktivserver waren nicht Teil der Prüfung.

Ein zusätzlicher Linux-WebKit-Versuch mit direkter Dateisystemablage brach beim Erstellen der OPFS-Testdatei mit `UnknownError` ab. Der direkte Ablauf wurde in Chromium geprüft, der mobile Dateiauswahl- und Downloadablauf separat in Linux-WebKit.

## Ergebnisse aus dem endgültigen Installations-ZIP

- Chromium- und Modelllauf: **62 von 62 Prüfungen bestanden**.
- Linux-WebKit: **9 von 9 gezielten Browser- und Modellprüfungen bestanden**.
- PHP: **22 separate Szenarien bestanden**.
- Das Handbuch umfasst 16 Seiten.
