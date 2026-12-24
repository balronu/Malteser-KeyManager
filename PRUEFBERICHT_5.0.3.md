# Prüfbericht Malteser KeyManager 5.0.3 – abschließender Prüfstand

Basis ist Freigabekandidat 2, Commit `ae37f2d48e50`. Geprüft wurde die Cache-Revision `5.0.3-r3`. Der Paketinhalt wurde aus dem ZIP entpackt und in lokalen Testinstallationen ausgeführt. Alle Bestands-, Personen- und Anbieterwerte waren synthetisch. Die PHP-Schnittstellen liefen tatsächlich. KleverKey wurde ausschließlich simuliert.

## Automatisierte Ergebnisse

| Prüfung | Ergebnis |
| --- | --- |
| Vollständiger Chromium- und Modelllauf | 47 von 47 Prüfungen bestanden. Chromium nutzte lokales TLS mit isoliertem Testzertifikat. |
| Lokaler Paket-Gegencheck | 6 gezielte Fälle bestanden. Darunter Einmalfreigabe, PWA-Schutz vor abweichenden Assets, QR-Import ohne neue elektronische Rechte und Start im Unterordner. |
| Linux-WebKit | 15 ausgewählte Fälle im ersten Lauf, 14 bestanden. Ein nach einer Rücksicherung im Test wiederverwendeter, absichtlich widerrufener Login führte zu einem Fehler im Testaufbau. Nach Neuanmeldung im Test liefen alle acht gezielt wiederholten bzw. ergänzten Fälle erfolgreich. Insgesamt 16 verschiedene ausgewählte Fälle bestanden. Für diese Browserengine lief die lokale Browserseite über einen isolierten HTTP-Loopback-Testproxy, weil deren TLS-Aufbau in der Testumgebung nicht verfügbar war. Direkte PHP-Prüfungen liefen weiter über TLS. |
| Firefox | Ein ausgewählter Modellfall bestanden. Zwei ausgewählte Browserfälle blieben beim Start der mitgelieferten Engine wegen `Could not find profile folder` blockiert. |
| PHP-Gruppen, Medien und Freigabe | 22 separate PHP-Prüffälle bestanden. Zusätzliche HTTP-Tests verwendeten die tatsächlichen Endpunkte mit einem lokalen Anbieter-Double. |
| Service Worker | Beide Scopes von 5.0.2 und separat von beiden bisherigen 5.0.3-Kandidaten aktualisiert. Alte Caches ersetzt, Einstellungen und Parallelcache erhalten, Offline-Start überprüft. Browser lehnte den Update-Cache mit veränderter JavaScript-Datei ab. |
| Paket und Syntax | 52 Dateien. Zwei Builds bytegleich. Vier negative Paketprüfungen, ZIP-Integrität, Dateireferenzen, Asset-Prüfwerte und SHA-256 bestätigt. JavaScript- und PHP-Syntax geprüft. |
| Abhängigkeiten und Geheimnisse | Beide Laufzeitbibliotheken gegen SBOM-Prüfsummen geprüft, keine OSV-Treffer. `npm audit` ohne Treffer für Testabhängigkeiten. Gitleaks ohne Funde am entpackten Paket und im neuen Quellcode-Diff. GitHub Actions sind lokal aktualisiert. Remote-CI und öffentliche Release-Provenienz sind für diesen Stand ausstehend. |

## Nachweise zu den P1-Befunden

- **002** Die erneute Bestätigung bindet eine unveränderliche Kombination aus Sitzung, Betreiber, Organisation, Vorgang, technischer Anweisung und PDF-Prüfwert. Der HTTP-Test erkennt geänderte Buchungspläne, fehlende Pflichtrollen, falsche Passwörter, fremde oder ersetzte Einmalfreigaben und abweichende Relay-Zuordnungen. Der Operator bestätigt die Prüfung des lokalen PDF. Der Server bestätigt dadurch weder eine lokal gezeichnete Unterschrift noch den tatsächlich dargestellten PDF-Inhalt. Diese unabhängige Beweiskette bleibt offen.
- **024** Terminal und Import trennen Kopplungs- und Unterschriftslinks, UID und Vorgangsdatensätze. Negativfälle decken falsche KleverKey-Origins und doppelte UIDs, falsche Protokollversion, Rollenwechsel, fehlerhafte Umschläge und Wiederholung ab. Der Browser importiert bei elektronischen Medien keine Gruppenzuordnungen als neue Freigabe. Vollcodes wurden tatsächlich aus erzeugten PDF-Seiten decodiert. Reales NFC und Kamera-Hardware waren nicht verfügbar.
- **026** Die reale PHP-Kette mit simuliertem Anbieter erfasst Medienzuweisung, PATCH und Wiederholschutz nach Rücksicherung des kompletten privaten Dateibestands einschließlich Schlüssel, Audit und Journal in einem anderen lokalen Datenordner. Erneute elektronische Anmeldung und Wiederaufnahme schreiben einen bestätigten Schritt nicht erneut. Die Browserregression prüft externe Unterschriften ohne Empfängerkonto, Wiederaufnahme, historische PDFs, zentrale Einstellungen und Schreibkonflikte. Eine Prüfung am tatsächlichen Zielhosting und mit einer ausdrücklich freigegebenen KleverKey-Testorganisation fehlt.

## Kompatibilität und Freigabe

Der vorhandene Migrationsweg wurde beibehalten. Beim zweiten Kandidaten wurden Modell-Exporte und Browsereinstellungsdaten aus 4.0.0, 5.0 Beta 5, 5.0.0 bis 5.0.2 und dem ersten 5.0.3-Kandidaten direkt geprüft. Ein eigenständig identifizierbares Original von 4.1.6 war im Arbeitsbereich und als GitHub-Tag nicht verfügbar. Einstellungen sind vom Cache getrennt. Gerätebezogene Datei- und Ordnerzugriffe müssen gegebenenfalls neu bestätigt werden. [Migration](MIGRATION_5.0.3.md)

Die [Maßnahmenmatrix](MASSNAHMENMATRIX_5.0.3.md) umfasst 34 Punkte. Elf sind behoben und nachgewiesen, 19 durch überprüfte alternative Maßnahmen abgesichert, vier bleiben offen. Die **Stable-Freigabe bleibt gesperrt**. Benötigt werden eine überprüfbare, vom signierenden Browser unabhängige lokale Bestätigung des tatsächlich geprüften Dokuments und die ausstehende Praxisabnahme für Zielhosting und KleverKey. Die Freigabe per Passwort ist technisch wirksam für Betreiber- und Vorgangsbindung, aber keine unabhängige Bestätigung der handschriftlichen Zeichnung. Geprüft wurden Linux-Browser und synthetische Anbieterfälle. Es gab keinen produktiven Schreibzugriff, Push, Stable-Tag oder Deployment.

## Praktische Abnahme

Für beaufsichtigte Schlüsselübergaben liegt eine [einsatzbezogene Bewertung zu Befund 002](BEWERTUNG_002_5.0.3.md) vor. Der Betreiber dokumentiert die Ergebnisse und die Entscheidung über das Restrisiko mit der [Checkliste zu Befund 026](ABNAHME_5.0.3.md). Die automatisierte Prüfung ersetzt diese Abnahme nicht.

## Hosting-Korrektur für die praktische Abnahme

Cache-Revision `5.0.3-r4`. Die Versionszeile bleibt bei 5.0.3. Die vorherige Speicherprüfung verlangte den aufgelösten PHP-Temp-Pfad und Schreibzugriff auf den Elternordner. Auf einem Shared Host konnte sie deshalb auch bei einem vorhandenen sicheren Datenordner abbrechen. Die Anmeldung hat den Serverstatus vor dem Öffnen des Assistenten abgefragt und den Fehler nur ausgegeben. Welcher Pfad beim tatsächlichen Webhost gesperrt war, wurde mangels Serverzugriff nicht direkt festgestellt.

Die dauerhafte Ablage prüft nun den tatsächlichen Zielordner und erzeugt ihre Schreibprobe darin. Fehlt der Standardordner und erlaubt PHP den Elternordner, wird er mit `0700` automatisch angelegt. Bei einem blockierten Pfad erklärt der Assistent die Einrichtung eines privaten, für PHP freigegebenen Ordners. Die optional hochgeladene `storage-location.php` enthält nur den Pfad und wird vom Backend als Daten gelesen. Bestehende Pfade haben weiter Bestand, falls keine neue Konfiguration ausdrücklich bereitgestellt wird. Die Datei enthält keine Schlüssel oder Anmeldedaten. Das ZIP enthält keine installationsspezifische Pfaddatei.

Die lokale Testinstallation setzte echte PHP-`open_basedir`-Beschränkungen pro Testbereich. Sie prüfte automatische Einrichtung ohne Zugriff auf das PHP-System-Temp-Verzeichnis, eine vom Assistenten erzeugte Pfaddatei für einen bereits gezielt freigegebenen privaten Ordner ohne Elternzugriff, Einrichtung und erneutes Laden des Administratorkontos sowie sichere Ablehnung eines öffentlichen oder gesperrten Pfads. Der Stand wurde nicht auf den betroffenen Webserver übertragen.

**Ergebnis der Hosting-Korrektur:** 50 von 50 Chromium- und Modellprüfungen, 22 separate PHP-Prüffälle und vier negative Paketprüfungen bestanden. Aus dem endgültigen ZIP wurden die drei Shared-Hosting-Fälle und der Unterordner-Test nochmals erfolgreich ausgeführt. Der gezielte Linux-WebKit-Lauf bestätigte automatische Einrichtung, Ablehnung unzulässiger Pfade, die getrennte Unterordnerinstallation und das Update von 5.0.2. Chromium bestätigte zusätzlich das Cache-Update von `5.0.3-r3`. Zwei ZIP-Builds waren bytegleich. SHA-256, ZIP-Integrität und Zuordnung aller 52 Einträge geprüft. Die lokale Gitleaks-Prüfung meldete keine Funde.

## Vereinfachte Ersteinrichtung zur praktischen Abnahme

Die sichtbare Version bleibt 5.0.3. Beide Service Worker verwenden Cache-Revision `5.0.3-r5`. Der normale Ablauf braucht keine Pfadeingabe. Die einmalige, durch den Betreiber hochgeladene Prüfwertdatei bindet die Administration weiterhin an den Besitz des Hosting-Zugangs. Die bestehende Migration und der administrative Import bleiben verfügbar.

Die Testinstallation erzwang PHP-`open_basedir`. Chromium hat den normalen Assistenten aus einer frischen Browserkonfiguration geöffnet, eine Freigabedatei erzeugt, eine ungültige Freigabe zurückgewiesen, exportierte Einstellungen übernommen und die erneute Kontoerstellung abgelehnt. Geprüft wurden auch die private Ablage bei verschachteltem Dokumentenstamm, die erweiterte Einrichtung für ein einzeln freigegebenes Verzeichnis, Ordnerrechte `0700`, Dateirechte `0600` und die Ablehnung öffentlicher oder gesperrter Pfade. Fünf zusätzliche PHP-Pfaderkennungsfälle prüften die Erkennung der KeyHelp-Webwurzel und weiterer Verzeichnisstrukturen.

Der gezielte Linux-WebKit-Lauf umfasste vier Browser- beziehungsweise HTTP-Prüfungen und einen Modelllauf. Alle bestanden. Ein gezielter Chromium-Update-Lauf von `5.0.3-r4` bestätigte den Wechsel beider Service Worker und den Erhalt der Browsereinstellungen. Die WebKit-Seite lief über den lokalen Testproxy. Keine dieser Prüfungen ersetzt die Ersteinrichtung auf dem tatsächlichen KeyHelp-Hosting oder einen Test auf einem realen iPhone oder iPad.

Zwei Builds mit je 53 Dateien waren bytegleich. ZIP-Integrität, Asset-Prüfwerte, Paketprüfsumme, vier negative Paketprüfungen und JavaScript- sowie PHP-Syntax wurden geprüft. Gitleaks meldete im entpackten Paket und im Entwicklungsdiff keine Funde. Offene Freigabepunkte der Maßnahmenmatrix behalten ihren Status.

**Vollständiger Lauf aus dem Installationspaket:** 51 von 51 Chromium- und Modellprüfungen sowie 22 von 22 separaten PHP-Prüffällen bestanden. Der vollständige Lauf enthielt das PWA-Update von 5.0.2 und den Offline-Start. KleverKey-Schreibzugriffe wurden nur mit simuliertem Anbieter geprüft.
