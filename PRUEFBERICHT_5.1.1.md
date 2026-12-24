# Prüfbericht für Malteser KeyManager 5.1.1 Stable

## Ursache und Korrektur

Im veröffentlichten 5.1.0-Paket ruft die Hosting-Diagnose die PHP-Funktion disk_free_space() ohne Verfügbarkeitsprüfung auf. Seit PHP 8 ist eine per disable_functions deaktivierte Funktion nicht definiert. Der Operator @ unterdrückt Warnungen, fängt aber keinen Aufruffehler ab. Bei allein deaktiviertem disk_free_space() lieferte das unveränderte 5.1.0-Paket im Test die gemeldete HTTP-503-Antwort mit der Originalfehlermeldung. Das Administratorkonto und der übrige Serverbetrieb waren erreichbar. Damit ist der Fehlerpfad reproduziert. Die konkrete PHP-Konfiguration des produktiven KeyHelp-Servers wurde nicht eingesehen.

5.1.1 prüft die verfügbaren PHP-Funktionen, freien Speicher, den geschützten Updateordner, Schreibrechte und gemeinsame Dateisysteme. Kann PHP den freien Speicher nicht bestätigen, bietet die Oberfläche den manuellen Updateweg an. Der automatische Schreibvorgang bleibt gesperrt. Diagnosecodes werden ohne Zugangsdaten, Anfragedaten oder absolute Pfade im privaten Serverdatenordner protokolliert. Die Signatur-, Rechte- und Installationsprüfungen bleiben wirksam.

## Gezielt ausgeführte Prüfungen

| Prüfung | Ergebnis |
| --- | --- |
| Originalpaket 5.1.0 mit deaktiviertem disk_free_space | Originalmeldung bei ansonsten erreichbarer Administratoranmeldung reproduziert. |
| 5.1.1 mit deaktivierten PHP-Funktionen | Konkrete Meldung statt Abbruch bei deaktivierten Speicher-, Datei-, cURL-, Signatur-, Zeit- und Hashfunktionen. Der geschützte Logeintrag hatte Modus 0600. Die Betreiberanmeldung blieb nutzbar. |
| Simuliertes Shared Hosting | Installationsunterordner, open_basedir, geschützter Updateordner, blockierte Programmschreibrechte und Rechte 0755 am privaten Update-Unterordner geprüft. |
| Sperren | Status konnte bei gehaltener gemeinsamer Lesesperre laden. Eine kurze exklusive Sperre wurde abgewartet. Gleichzeitig laufende GitHub-Prüfungen lieferten den vorhandenen Status über eine eigene Sperre. |
| Update und Rückfall | Signiertes Test-Folgeupdate, Konten und Einstellungen, verschlüsselter Sicherungsexport, Programm-Rollback und Wiederanlauf nach einem unterbrochenen Installationsvorgang geprüft. |
| Oberfläche und PWA | Klick auf die Versionsnummer als Administrator, Einstellungen in Mobil- und Tabletbreite, Notfallseite, Safari-Transport und Update beider Service Worker von 5.1.0 einschließlich Offline-Start. |
| Paket und Signatur | Offizielles ZIP und signiertes Manifest werden in GitHub Actions mit demselben Vertrauensschlüssel wie bei 5.1.0 erstellt. SHA-256-Prüfsummen liegen separat bei. |

Der gezielte Browserlauf umfasste je 9 Prüfungen in Chromium und Linux-WebKit. 22 bestehende PHP-Prüffälle für Medien, Gruppen und Freigaben liefen zusätzlich. Die Tests liefen lokal mit synthetischen Konten und Daten. Produktive KleverKey-Schreibzugriffe fanden nicht statt.

Nicht durchgeführt wurden ein Update auf dem produktiven KeyHelp-Server oder Tests mit echten iPhones und iPads. Wenn die gemeldete Installation nach vollständigem Upload von 5.1.1 weiterhin eingeschränkt ist, liefert der neue Updatebereich den zutreffenden Hinweis für dieses Hosting.
