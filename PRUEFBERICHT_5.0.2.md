# Prüfbericht Malteser KeyManager 5.0.2 Stable

Basis war der veröffentlichte Tag `v5.0.1`. Das Installations-ZIP umfasst 44 Betriebsdateien. ZIP-Integrität, 70 Modul- und Script-Verweise, beide Cache-Dateilisten sowie JavaScript- und PHP-Syntax wurden geprüft.

## Ergebnis

- 34 Fälle im vollständigen Chromium- und Modelllauf bestanden. Ein zusätzlicher Browsertest bestätigte die reguläre Ausgabe eines bereits lokal erfassten und in KleverKey korrekt zugeordneten Transponders. Er prüft Bestand, Projektdatei, PDF und das Ausbleiben einer erneuten Zuweisung. Der getrennte gezielte Lauf bestand mit vier Fällen, darunter drei bereits im Gesamtlauf geprüfte Modellfälle.
- Neun simulierte PHP-Gruppenfälle und fünf PHP-Medienfälle bestanden. Unter anderem wurden das Ausbleiben eines Schreibrequests bei bereits korrekter Zuordnung und der GET-Kontrollabruf nach einem simulierten API-Konflikt geprüft.
- Modelltests decken einen bereits vollzogenen Tausch, die Wiederaufnahme einer teilweise ausgeführten Buchung, eine zwischen Prüfung und Schreiben bestätigte Zuordnung, weitere Gruppenbuchung und die Ablehnung einer Fremdzuordnung ab.
- Zwölf gezielte Linux-WebKit-Prüfungen bestanden. Direkter Dateizugriff wurde in Chromium geprüft.
- Das PWA-Update von 5.0.1 auf 5.0.2 wurde für Hauptanwendung und Terminal einschließlich Offlinestart und Erhalt der Browser-Einstellungen geprüft.

Alle KleverKey-API-Tests wurden simuliert. Ein Test auf einem echten iPhone, iPad oder mit produktiven KleverKey-Daten war nicht Teil der Prüfung.

## Geänderte Betriebsdateien

`index.html`, `js/kk-plan.mjs`, `js/model-core.mjs`, `kleverkey.php`, `sw.js`, `terminal/sw.js`. Die Implementierung der PATCH-Gruppenverwaltung in `kleverkey-groups.php` ist bytegleich mit 5.0.1.

**SHA-256 des ZIPs** `6c9e5e40b8c1cd63cf4e5e52b8eaba331a673e12ab26fad1b708af27127d614b`
