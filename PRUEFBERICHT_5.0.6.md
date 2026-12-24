# Prüfbericht für Malteser KeyManager 5.0.6 Stable

## Ursache der Anmeldeablehnung

Die öffentlich abrufbaren Dateien für Hauptseite, JavaScript und Service Worker wiesen 5.0.5 aus. Eine lesende Statusanfrage an PHP im tatsächlichen Installationsunterordner lieferte mit korrektem HTTPS-Origin und der Kennung `5.0.4` HTTP 200. Mit `5.0.3` und `5.0.5` lieferte sie HTTP 403 mit der gemeldeten Fehlermeldung. Damit war die Ablehnung auch außerhalb von Safari reproduzierbar.

Der Quellcodevergleich zeigte, dass 5.0.5 den erwarteten Header `X-KeyManager-Protocol` von `5.0.4` auf `5.0.5` geändert hatte. Die Bedingungen für HTTPS, exakten Origin und Fetch-Metadaten blieben gleich. Eine veraltete PHP-Datei oder ein älterer Stand im PHP-OPcache können den beobachteten Mix erzeugen. Welche Ursache im Hosting vorliegt, lässt sich per HTTP nicht unterscheiden.

5.0.6 verwaltet die Protokollkennung unabhängig von der sichtbaren Version. Der Browser verwendet zunächst die Kennung von 5.0.5. Antwortet ein älterer Server mit der bisherigen Sammelmeldung, wiederholt der Browser ausschließlich die lesende Statusanfrage mit der Kennung von 5.0.4. Nach Erfolg gilt die Kennung für den aktuellen Tab. Die neue PHP-Version akzeptiert beide bekannten Kennungen. Geschützte Aufrufe prüfen weiterhin HTTPS, Origin, Fetch-Metadaten, Sitzung und erforderliche Rolle. Ein Referer wird dafür weiterhin nicht benötigt. Pfade, Cookie-Eigenschaften und privater Datenspeicher bleiben unverändert.

## Prüfungen aus dem entpackten Installations-ZIP

| Bereich | Ergebnis |
| --- | --- |
| Chromium und ausgewählte Modellprüfung | 20 von 20 bestanden. Abgedeckt waren der gemischte PHP-Stand, lokale und simulierte KleverKey-Buchungen, Wiederaufnahme, PDF-Ablage, externe Unterschrift, Mobil-Terminal, zentrale Einstellungen, automatische Projektöffnung und mobile Darstellung. |
| Separater vollständiger Modelllauf | 21 von 21 bestanden. Die QR-Prüfung war bereits im gezielten Chromium-Lauf enthalten. |
| PHP | 22 separate Prüfungen bestanden. HTTP-Tests wiesen fremde, fehlende oder `null`-Origins, Cross-Site-Angaben, unzulässige Protokollkennungen und fehlendes HTTPS ab. JavaScript- und PHP-Syntaxprüfungen erfolgreich. |
| Installation und PWA | Unterordner, simuliertes Shared Hosting, Konten und Einstellungen aus 5.0.5, beide Service-Worker-Updates, Offline-Neustart und Ablehnung einer inkonsistenten Cache-Ressource geprüft. |
| Paket | 53 Dateien aus der expliziten Paketliste, zwei bytegleiche Builds, vier negative Paketprüfungen, ZIP-Integrität und Ressourcenprüfsummen erfolgreich. |
| Handbuch | 16-seitiges A4-PDF mit aktuellen Desktop- und Mobilansichten, Beispiel einer simulierten Buchung und überarbeiteter Anleitung zur Anmeldung und Aktualisierung. |

## Linux-WebKit und Prüfgrenzen

Im Linux-WebKit-Lauf über Loopback bestanden 14 von 20 Prüfungen. Die neu hinzugekommenen Transport- und Oberflächenprüfungen, der mobile Dateiauswahldialog, das Update beider Service Worker und der Offline-Neustart waren erfolgreich. Fünf Prüfungen mit simulierter direkter Dateisystemablage brachen beim Anlegen der OPFS-Testdatei oder beim Öffnen des Test-PDF-Zielordners ab. Eine weitere Prüfung für den automatischen Direktzugriff wurde für Loopback übersprungen. Der zusätzliche direkte HTTPS-Browserlauf war mangels TLS-Unterstützung der lokalen Linux-WebKit-Installation blockiert. Die HTTP-Anfragen an die PHP-Prüfendpunkte wurden separat über TLS ausgeführt.

Der Fehler beim Anlegen der OPFS-Testdatei war mit dem unveränderten 5.0.5-Installations-ZIP reproduzierbar. Im ergänzenden mobilen Ablauf ohne direkten Dateisystemzugriff waren beide Unterschrifts- und Downloadprüfungen erfolgreich.

Eine praktische Prüfung auf iPhone, iPad oder in der dort installierten PWA bleibt offen. Der öffentlich erreichbare Produktionsstand wurde für die Ursachenklärung nur lesend geprüft. KleverKey-Schreibzugriffe wurden simuliert.
