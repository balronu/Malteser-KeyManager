# Malteser KeyManager 5.0.6 installieren

Das vollständige Installationspaket herunterladen und entpacken. Eine vorhandene 5.0.5-Installation lässt sich durch Überschreiben des Anwendungsordners aktualisieren.

## In wenigen Schritten einrichten

1. **Ordner hochladen.** Entpacke die ZIP vollständig und lade alle enthaltenen Dateien in deinen Anwendungsordner hoch.
2. **KeyManager öffnen.** Öffne die Anwendung über HTTPS und wähle **Server einrichten**. Wenn du bereits Einstellungen hast, findest du den Einstieg unter **Anmelden**. Der KeyManager sucht automatisch einen geschützten Speicherort.
3. **Administrator freigeben.** Wähle **Freigabedatei herunterladen**. Lade diese Datei über den Dateimanager deines Hostings in denselben Ordner wie die KeyManager-Dateien hoch. Lass das Fenster im Browser geöffnet. Der einmalige Upload weist nach, dass du diese Installation verwalten darfst.
4. **Administrator und Einstellungen übernehmen.** Wähle deinen Benutzernamen und ein Passwort mit mindestens zwölf Zeichen. Prüfe die gefundenen Einstellungen oder wähle deine bisher exportierte Einstellungsdatei aus. Bestätige mit **Server einrichten**. Sollte die Freigabedatei danach noch im Hosting-Dateimanager angezeigt werden, entferne sie dort.
5. **Weiterarbeiten.** Auf einem anderen Gerät genügt danach **Anmelden**. Die Anmeldung öffnet bei gültigem Zugriff den gemerkten Bestand und verbindet zentral eingerichtetes KleverKey zunächst im Testmodus. Deine verschlüsselte API-Datei kannst du als Administrator unter **Einstellungen → Schnittstellen** importieren.

## Vorhandene Installation aktualisieren

Sichere den Anwendungsordner, Projekte und gegebenenfalls den privaten Serverdatenordner. Gleiche offene KleverKey-Teilbuchungen ab. Entpacke die ZIP und überschreibe den bisherigen Anwendungsordner mit allen enthaltenen Dateien. Lass den privaten Serverdatenordner an seinem bisherigen Ort.

Öffne die Anwendung unter HTTPS. Aktiviere ein angebotenes Update nach Abschluss des laufenden Vorgangs. Aktualisiere das Mobil-Terminal ebenfalls und kopple es bei Bedarf neu. Bereits eingerichtete Serverkonten bleiben erhalten. Bestehende Browsereinstellungen stehen am gleichen Installationsort weiterhin zur Verfügung. Beim Wechsel von Gerät oder Browser kann eine erneute Freigabe für Projektdatei oder PDF-Zielordner nötig sein. [Migration im Detail](MIGRATION_5.0.3.md)

## Wenn die Anmeldung nach dem Update fehlschlägt

Öffne die Anwendung direkt unter ihrer HTTPS-Adresse. Verwende dieselbe Adresse wie bisher, einschließlich Unterordner und gegebenenfalls `www`. Aktualisiere auch die installierte Web-App und das Mobil-Terminal, sobald ein Update angeboten wird.

Zeigt die Website bereits die neue Version und schlägt die Anmeldung weiterhin fehl, prüfe im Hosting-Dateimanager, ob auch die PHP-Dateien aus dem ZIP im Anwendungsordner angekommen sind. Bitte den Anbieter bei Bedarf, den PHP-Cache (OPcache) dieser Website zu aktualisieren. Der private Datenordner bleibt beim Aktualisieren an seinem bisherigen Ort.

## Wenn das Hosting keinen geschützten Speicher anbietet

Wähle **Lokal weiterarbeiten** für Projekte, Unterschriften am Gerät und PDFs. Wenn du Serverfunktionen brauchst, frage deinen Anbieter nach einem **privaten, dauerhaft für PHP beschreibbaren Ordner außerhalb des Webordners**. Sobald der Anbieter diesen bereitgestellt hat, hilft **Erweiterte Einrichtung** beim Einbinden. [Anleitung für Hosting und Sicherungen](SERVERADMIN.md)
