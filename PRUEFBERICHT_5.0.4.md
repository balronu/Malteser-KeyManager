# Prüfbericht für Malteser KeyManager 5.0.4

Die Ausgangsversion stammt aus dem veröffentlichten 5.0.3-Installationspaket. Dessen Programminhalt und Prüfsumme wurden mit dem Entwicklungsstand abgeglichen. Der Release-Branch übernimmt außerdem den Dokumentationsstand des GitHub-Hauptbranches.

## Ergebnisse

- Vollständiger Chromium- und Modelllauf aus dem endgültigen Installations-ZIP mit **56 von 56 Prüfungen** bestanden. Der zusätzliche Chromium-Fall prüfte die Anmeldung ohne gemerkte Datei und die Inaktivitätssperre mit simulierter Zeit. Er wurde separat erfolgreich ausgeführt.
- Gezielter Linux-WebKit-Lauf mit **7 von 7 Prüfungen** bestanden.
- Separate PHP-Suite mit **22 von 22 Prüfungen** bestanden.
- Paketprüfung und Ressourcenkontrolle bestanden. Die abschließende Gitleaks-Prüfung meldete keine Funde im Paket oder im Entwicklungsdiff.

## Funktionsprüfung

| Bereich | Geprüft |
| --- | --- |
| Start nach Anmeldung | Automatische Rückkehr zur gemerkten unverschlüsselten Bestandsdatei, lesender Verbindungsaufbau mit simuliertem Anbieter, kein aktiver Produktivmodus nach Anmeldung |
| Datei und Arbeitsbereich | Verschlüsselte Projekte mit eigenständigem Projektpasswort, mobile Dateiauswahl bei fehlender Dateiverknüpfung, korrekter Hauptfensterstatus nach Öffnen in der Bestandsverwaltung, separat sperren und wiederverbinden |
| Produktivmodus | Rollenprüfung, Anmeldebindung der Freigabe, Abschaltung über den Moduswechsel, Ablehnung unautorisierter Produktivoperationen und persönliche Freigabe des einzelnen Vorgangs |
| Migration | Vergleich der 5.0.3- und 5.0.4-Serverantworten bei gleichem privaten Zustand, Erhalt von Konto, Rolle, Organisationsbezug und Einstellungen, Speichern der persönlichen Automatikoptionen |
| Bestand und Dokumente | Lokale Buchung, Ablage und historische PDF-Erstellung, Nachtrags-QR-Codes und Datenanhang, externe Unterschriften und Terminal |
| PWA | Update beider Geltungsbereiche vom veröffentlichten 5.0.3-Paket, Erhalt von Browsereinstellungen und fremden Caches, Offline-Neustart |
| Paket | 53 Dateien gemäß Freigabeliste, zwei bytegleiche ZIP-Builds, ZIP-Integrität, vier negative Paketprüfungen, Asset-Integrität, JavaScript- und PHP-Syntax |

## Prüfgrenzen

KleverKey-Schreibzugriffe wurden ausschließlich mit simuliertem Anbieter geprüft. Es gab kein Deployment auf dem Produktivserver. Die Mobilansichten wurden im Browser mit emulierten Viewports geprüft. Eine erneute Abnahme auf physischen Geräten oder auf dem Produktivhosting fand nicht statt. Die Zeitgrenzen sind Bestandteil der bestehenden Inaktivitätslogik und der serverseitigen Freigabe. Ein Ablauf über sämtliche realen Inaktivitätsintervalle wurde für diesen Release nicht separat gewartet.

Linux-WebKit lief über den lokalen Testproxy. Zwei zusätzliche Desktop-Buchungstests konnten in diesem Aufbau den gemerkten PDF-Zielordner nicht einrichten. Die gleiche direkte Ablage und Buchung liefen erfolgreich in Chromium. Für WebKit wurde der separate mobile Dateiablauf ohne dauerhaften Dateisystemzugriff geprüft. Browserabhängige Schreib- und Ordnerzugriffe müssen beim Einsatz bestätigt werden.

Das Handbuch verwendet Screenshots aus der synthetischen Testinstallation sowie KI-generierte Symbolbilder. Die KeyHelp-Praxiserfahrung wurde aus der Dokumentation der Vorversion übernommen und als solche gekennzeichnet.
