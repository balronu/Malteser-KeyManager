# Prüfbericht für Malteser KeyManager 5.1.0 Stable

Ausgangspunkt war der tatsächlich veröffentlichte Stable-Stand 5.0.6. Es wurden synthetische Projekte und Betreiberkonten verwendet. Das Produktivhosting blieb unverändert. Elektronische Zutrittsbuchungen liefen ausschließlich gegen einen simulierten Anbieter.

## Ergebnisse

| Bereich | Tatsächlich geprüft |
| --- | --- |
| Bestehender Betrieb und PWA | Paket im lokalen PHP-Webhosting entpackt, Übergang von 5.0.6 mit erhaltenen Konten und Einstellungen, Service Worker von Hauptanwendung und Terminal, Offline-Neustart, mobile Dateiauswahl, aktuelle und alte PHP-Transportkennung. |
| Updateoberfläche | Administratorbereich, Ansicht mit iPhone- und iPad-Viewport, unabhängige Notfallseite, funktionierende Dialoge und reduzierte Bewegung. Die Bedienoberfläche zeigt bei fehlenden PHP-Voraussetzungen den manuellen Weg an. |
| Nachfolgeupdate | Ein signiertes, synthetisches ZIP für 5.1.1 über Multipart hochgeladen und über die PHP-Endpunkte installiert. Konten, zentrale Einstellungen und `storage-location.php` blieben erhalten. |
| GitHub | Öffentliche Stable-Metadaten über PHP-cURL tatsächlich gelesen. Offizielles ZIP von 5.0.6 über die erlaubte GitHub-Asset-Weiterleitung geladen und byteweise mit dem veröffentlichten Paket abgeglichen. Bekannte Links sind auf das offizielle Repository und Stable-Tags begrenzt. |
| Negative Tests | Fehlende Anmeldung, Leserrolle, falsche Origin, falsches Administratorpasswort, veraltete Paketkennung im Dialog, Downgrade, fremder Release-Link und Vorabversionslink, zusätzlicher Traversalpfad, ungültige Paketsignatur, manipulierte Programmdatei, ungeeignete Schreibrechte und gleichzeitiger Zugriff auf die Wartungssperre abgelehnt. |
| Sicherung und Wiederanlauf | Verschlüsselter Backup-Export mit unabhängiger Offline-Entschlüsselung, Wiederherstellung aus einer Programmsicherung nach absichtlich beschädigter Oberfläche, simulierte Unterbrechung nach Anlage des Wartungsjournals und automatisches Zurücksetzen beim nächsten Serverzugriff erfolgreich. Zwischenzeitliche Serverdaten wurden dabei beibehalten. |
| Installation und Abhängigkeiten | PHP-Integration in einem Unterordner mit aktivem `open_basedir`, JavaScript- und PHP-Syntax, vier negative Paketprüfungen, reproduzierbarer ZIP-Build, ZIP-Integrität und unabhängige OpenSSL-Prüfung der offiziellen Signatur. |
| Kernfunktionen | Mobilfunktionen und bestehender Safari-Transport geprüft. Ein offener externer Unterschriftsauftrag überstand das Schließen der Betreiberseite im Browserregressionstest. KleverKey-Buchung mit simuliertem Anbieter, Projekt und QR-Code-Validierung geprüft. |

## Gezielt ausgeführte Testläufe

- Chromium: 9 ausgewählte Prüfungen erfolgreich.
- Linux-WebKit: 8 ausgewählte Prüfungen erfolgreich, Browser über Loopback mit getrennten PHP-Transportprüfungen.
- Abschließender Lauf aus dem finalen ZIP: je 4 Prüfungen in Chromium und Linux-WebKit erfolgreich, darunter PWA-Update, mobile Updateansicht und isolierte Notfallseite.
- Modelltests: 21 von 21 erfolgreich.
- PHP: 22 bestehende KleverKey- und Freigabeprüfungen erfolgreich. Zusätzlich PHP-Integration des Updaters mit echten signierten ZIP-Dateien und HTTP-Anfragen.
- Paket: 62 Programm- und Dokumentationsdateien plus Manifest und Signatur. Zwei Builds waren bytegleich, alle vier negativen Paketprüfungen bestanden.

## Grenzen und offene Praxisprüfungen

Echte iPhones, iPads und das konkrete KeyHelp-Hosting wurden für 5.1.0 nicht praktisch geprüft. Der komplette Abruf und die Installation einer künftig tatsächlich auf GitHub veröffentlichten höheren Version standen noch nicht zur Verfügung. Transport und Installation wurden getrennt geprüft, der Download mit dem veröffentlichten 5.0.6-ZIP und die Installation mit dem synthetischen signierten 5.1.1-ZIP. Eine Trennung der Internetverbindung mitten in einem echten GitHub-Abruf und ein physisch vollständig belegtes Serverdateisystem wurden nicht erzwungen. Der Prozessabbruch wurde über ein realistisches Wartungsjournal mit teilweise ersetzten Dateien nachgestellt, nicht durch Abschalten eines Hosters.

Das Update erhält bestehende Relay-Pfade und Dateien. Eine offene externe Unterschrift über genau einen live laufenden Updatewechsel wurde nicht separat als Ende-zu-Ende-Fall ausgeführt. Lokale Dateiberechtigungen können je nach Browser erneut erforderlich sein. Es werden weder Projektdateien noch PDFs in die Update-Sicherung übertragen.

Der Freigabeschlüssel liegt als Secret im auf Release-Tags begrenzten GitHub-Environment `stable-signing`. Der aktuelle Build wurde mit diesem Schlüssel signiert. Die GitHub-Workflows liegen für zukünftige Versionen im Release-Zweig. Der dokumentierte manuelle Updateweg bleibt bei fehlenden PHP-Erweiterungen, ungeeignetem Speicher oder nicht kompatiblem Datenformat verfügbar.
