# Malteser KeyManager 5.1.1 installieren

Das vollständige Installationspaket herunterladen und entpacken. Eine vorhandene 5.1.0-Installation lässt sich durch Überschreiben des Anwendungsordners aktualisieren.

## In wenigen Schritten einrichten

1. **Ordner hochladen.** Entpacke die ZIP vollständig und lade alle enthaltenen Dateien in deinen Anwendungsordner hoch.
2. **KeyManager öffnen.** Öffne die Anwendung über HTTPS und wähle **Server einrichten**. Wenn du bereits Einstellungen hast, findest du den Einstieg unter **Anmelden**. Der KeyManager sucht automatisch einen geschützten Speicherort.
3. **Administrator freigeben.** Wähle **Freigabedatei herunterladen**. Lade diese Datei über den Dateimanager deines Hostings in denselben Ordner wie die KeyManager-Dateien hoch. Lass das Fenster im Browser geöffnet. Der einmalige Upload weist nach, dass du diese Installation verwalten darfst.
4. **Administrator und Einstellungen übernehmen.** Wähle deinen Benutzernamen und ein Passwort mit mindestens zwölf Zeichen. Prüfe die gefundenen Einstellungen oder wähle deine bisher exportierte Einstellungsdatei aus. Bestätige mit **Server einrichten**. Sollte die Freigabedatei danach noch im Hosting-Dateimanager angezeigt werden, entferne sie dort.
5. **Weiterarbeiten.** Auf einem anderen Gerät genügt danach **Anmelden**. Die Anmeldung öffnet bei gültigem Zugriff den gemerkten Bestand und verbindet zentral eingerichtetes KleverKey zunächst im Testmodus. Deine verschlüsselte API-Datei kannst du als Administrator unter **Einstellungen → Schnittstellen** importieren.

## Vorhandene Installation aktualisieren

Sichere den Anwendungsordner, Projekte und gegebenenfalls den privaten Serverdatenordner. Gleiche offene KleverKey-Teilbuchungen ab. Entpacke die ZIP und überschreibe den bisherigen Anwendungsordner mit allen enthaltenen Dateien. Lass den privaten Serverdatenordner an seinem bisherigen Ort.

Öffne die Anwendung unter HTTPS. Aktiviere ein angebotenes Update nach Abschluss des laufenden Vorgangs. Aktualisiere das Mobil-Terminal ebenfalls und kopple es bei Bedarf neu. Bereits eingerichtete Serverkonten bleiben erhalten. Bestehende Browsereinstellungen stehen am gleichen Installationsort weiterhin zur Verfügung. Beim Wechsel von Gerät oder Browser kann eine erneute Freigabe für Projektdatei oder PDF-Zielordner nötig sein. [Migration im Detail](MIGRATION_5.0.3.md)

## Künftige Updates im KeyManager installieren

1. Offene Vorgänge an allen Arbeitsplätzen abschließen, Bestände sichern und das Mobil-Terminal trennen. Bei einer kürzlich ausgeführten elektronischen Buchung drei Minuten warten.
2. Als Administrator **Einstellungen → Updates & Wiederherstellung** öffnen. Unter **Systeminformationen** werden die PHP- und Speicherbedingungen angezeigt.
3. **Nach Updates suchen** und **Update herunterladen** wählen. Alternativ ein offizielles ZIP auswählen oder den offiziellen GitHub-Release-Link eingeben. Die Prüfung kontrolliert die digitale Signatur und den Inhalt jeder Datei.
4. Einmal das Administratorpasswort eingeben, **Update installieren** wählen und die Aktion bestätigen.
5. Nach Erfolg versucht die Web-App, sich zu aktualisieren. Falls andere KeyManager-Fenster offen sind, diese schließen und **Web-App aktualisieren** wählen. Beim Mobil-Terminal das dort angebotene Update aktivieren.

Der Updater benötigt PHP-ZIP und OpenSSL, einen ausreichend großen privaten Speicher und PHP-Schreibzugriff auf die Programmdateien. Programm- und privater Zwischenordner müssen auf demselben Dateisystem liegen. Für Abruf von GitHub benötigt PHP zusätzlich cURL und ausgehendes HTTPS. Ohne cURL kann ein bereits heruntergeladenes offizielles ZIP hochgeladen werden. Lade den vollständigen Anwendungsordner manuell hoch, wenn das Hosting keine sicheren Schreibrechte bereitstellt. Keine pauschalen Rechte für alle Benutzer vergeben.

## Wenn die Updateverwaltung im Hosting eingeschränkt ist

Als Administrator lässt sich der Bereich über die Versionszeile öffnen. Zeigt 5.1.0 bereits beim Öffnen eine allgemeine Fehlermeldung, 5.1.1 einmalig als vollständiges ZIP manuell hochladen. Die Datei storage-location.php und den privaten Datenordner belassen.

Wenn PHP die Speicherplatzabfrage disk_free_space nicht zulässt, bleibt ein manuelles Update erforderlich. Bei fehlendem cURL kann ein bereits heruntergeladenes offizielles ZIP verwendet werden, sofern die übrigen Prüfungen erfolgreich sind. Für den privaten Update-Unterordner Eigentümer, PHP-Zugriff und Rechte 0700 prüfen lassen. Der Hoster kann technische Ursachen im privaten Protokoll update-diagnose.log nachsehen. Die Anwendung zeigt keine absoluten Serverpfade an.

## Wiederherstellung

Die integrierte Wiederherstellung ersetzt die Programmdateien einer verifizierten Sicherung. Die aktuellen Serverdaten bleiben erhalten. Sie funktioniert nur für dasselbe private Datenformat. Signierte Pakete und Hilfe zum Schlüsselschutz stehen in [SECURITY.md](SECURITY.md).

Scheitert die normale Oberfläche, öffne `update-recovery.php` relativ zum bisherigen KeyManager-Ordner direkt im Browser. Melde dich als Administrator an und setze das unterbrochene Update zurück oder wähle eine geprüfte Sicherung. Wenn auch PHP oder der private Speicher beschädigt ist, sichere zuerst den aktuellen privaten Ordner und lade das letzte verifizierte vollständige Programm-ZIP manuell hoch. Bestehende Buchungen prüfen, bevor ein privater Datenstand aus einer externen Sicherung eingesetzt wird.

## Wenn die Anmeldung nach dem Update fehlschlägt

Öffne die Anwendung direkt unter ihrer HTTPS-Adresse. Verwende dieselbe Adresse wie bisher, einschließlich Unterordner und gegebenenfalls `www`. Aktualisiere auch die installierte Web-App und das Mobil-Terminal, sobald ein Update angeboten wird.

Zeigt die Website bereits die neue Version und schlägt die Anmeldung weiterhin fehl, prüfe im Hosting-Dateimanager, ob auch die PHP-Dateien aus dem ZIP im Anwendungsordner angekommen sind. Bitte den Anbieter bei Bedarf, den PHP-Cache (OPcache) dieser Website zu aktualisieren. Der private Datenordner bleibt beim Aktualisieren an seinem bisherigen Ort.

## Wenn das Hosting keinen geschützten Speicher anbietet

Wähle **Lokal weiterarbeiten** für Projekte, Unterschriften am Gerät und PDFs. Wenn du Serverfunktionen brauchst, frage deinen Anbieter nach einem **privaten, dauerhaft für PHP beschreibbaren Ordner außerhalb des Webordners**. Sobald der Anbieter diesen bereitgestellt hat, hilft **Erweiterte Einrichtung** beim Einbinden. [Anleitung für Hosting und Sicherungen](SERVERADMIN.md)
