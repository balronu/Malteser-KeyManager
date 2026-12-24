# Prüfbericht Malteser KeyManager 5.0.1 Stable

## Ausgangspunkt und Lieferumfang

Die Hauptbranch-README stammt von Commit `6e90615`. Die Betriebsdateien stammen aus dem veröffentlichten Installations-ZIP des Tags `v5.0.0`; das angehängte ZIP war bytegleich. Die Distributionsprüfung umfasst 44 Betriebsdateien, 70 Modul- und Scriptverweise, beide Service-Worker-Assetlisten, Manifest und Icons sowie ZIP-CRC. Beide Titel sind „Malteser KeyManager“, die sichtbare Version ist 5.0.1. Das Handbuch hat weiterhin 22 Seiten; Deckblatt, Fußzeilen, Installationshinweis, KleverKey-Abschnitt und Prüfliste sind aktualisiert.

## Ergebnisse

- **Chromium und Modelltests:** Alle 31 Fälle am entpackten ZIP bestanden über den Gesamtlauf und gezielte Wiederholungen. Die erste PWA-Prüfung verwendete einen veralteten Modulnamen im Test. Nach Korrektur bestand der Update-Test. Der Nachtrag mit direkter Dateispeicherung erreichte in einem Paralleltest das Wartezeitlimit und bestand im gezielten Wiederholungslauf.
- **Linux-WebKit:** 12 gezielte Prüfungen einschließlich Update, Offline-Start und Dateiauswahl/Download bestanden über die Testläufe. Ein Ergänzungslauf bestand in drei Modellfällen. Sechs Browserfälle mit direktem Dateizugriff konnten im Linux-Testaufbau nicht erfolgreich ausgeführt werden. Der OPFS-Fehler ließ sich am unveränderten 5.0.0-ZIP reproduzieren. Direkter Dateizugriff wurde im Chromium-Lauf erfolgreich geprüft.
- **PHP und Syntax:** Neun simulierte KleverKey-Prüffälle bestanden. PHP-Syntax aller PHP-Betriebsdateien sowie JavaScript-Syntax aller Module und beider Service Worker bestanden.

**SHA-256 des ZIPs** `12f7367ab6304e828b0827839c39a514a351f445d3a1e68b31399ac250766b01`

## Prüfabdeckung und Grenzen

- Der echte PHP-Transport wurde mit einer lokalen cURL-Testdoppelung geprüft. Sie bestätigt Methode, Content-Type und die Nutzlast mit einem einzelnen String in `value`. Geprüft sind Add, Remove, mehrere Gruppen, bereits erreichter Zustand, parallele Änderungen fremder Mitglieder, Erhalt von Schlosszuordnungen und Gruppenoptionen, API-Ablehnung, fehlende Wirkung und Wiederaufnahme nach einem Verbindungsabbruch.
- Browser- und Modelltests decken Bestandsbuchung und Teilfortsetzung, Projekte, PDFs, historische Protokolle, QR-Codes, externe Signaturen, Mobil-Terminal und API-Wiederverbindung ab. Das PWA-Update verwendet das veröffentlichte 5.0.0-ZIP und prüft beide neuen Caches, Erhalt der Einstellungen, Isolation und Offline-Neuladen.
- Zeitprofilgruppen werden bei automatischen Änderungen abgewiesen. Auch bei der Benutzeranlage werden sie nicht an die API zur Gruppenzuweisung übermittelt. Ein bereits erreichter Zustand erfordert dort keinen Schreibzugriff. Zeitgesteuerte Gruppen bleiben bis zur gesonderten erfolgreichen Prüfung in einer freigegebenen KleverKey-Testorganisation manuell.
- Die am 22.12.2026 laut Betreiber in Swagger erfolgreiche PATCH-Syntax war die Vorgabe. Diese Prüfung verwendete ausschließlich synthetische Daten und simulierte KleverKey-Antworten. Es fanden keine produktiven Schreibtests und keine Hardwaretests auf einem echten iPhone oder iPad statt.

## Änderungen gegenüber dem 5.0.0-Installations-ZIP

`kleverkey-groups.php`, `kleverkey.php`, `index.html`, `js/model-core.mjs`, `sw.js`, `terminal/sw.js`. Die deutsche README, Änderungsübersicht, Prüfbericht und Regressionstests liegen im Quellstand des Releases; ZIP und PDF sind Release-Dateien.
