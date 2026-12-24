# Prüfbericht für 5.0.4 Stable – Arbeitsbereich-Update

Die sichtbare Version bleibt 5.0.4. Beide Service Worker verwenden eine neue Cache-Kennung. Das Arbeitsbereich-Update ergänzt den bestehenden Release. Der ursprüngliche Tag und seine ursprünglichen Release-Dateien behalten ihren bisherigen Stand.

| Prüfung | Ergebnis |
| --- | --- |
| Identisches Anmelde- und Projektpasswort | Gemerkte verschlüsselte Datei ohne zweite Eingabe geöffnet, KleverKey lesend verbunden |
| Abweichendes Projektpasswort | Eingabedialog angezeigt und Datei mit dem separat eingegebenen Passwort geöffnet |
| Option deaktiviert | Projektpasswort auch bei identischen Passwörtern separat abgefragt |
| Passwortübertragung | Im Browser-Test erscheint das Anmeldepasswort nur im normalen Anmelde-POST. Das separat eingegebene Projektpasswort erscheint in keiner beobachteten Anfrage. Die Passwortfelder waren nach dem Öffnen leer. |
| Verschlüsselung | Bestehendes Dateiformat und Parameter bleiben gleich. Für Speichern und Wiederherstellung bleibt das nicht exportierbare PBKDF2-Schlüsselmaterial im Speicher der geöffneten Bestandsdatei. |
| Installationspaket | Zwei bytegleiche Builds mit 53 Dateien. ZIP-Integrität und vier negative Paketprüfungen erfolgreich. |

KleverKey wurde simuliert. Produktivhosting und physische Geräte waren nicht Teil der Prüfung.

Der gezielte Chromium-Lauf aus dem endgültigen ZIP bestand fünf Prüfungen, darunter das PWA-Update aus dem ursprünglichen 5.0.4-Paket. Unter Linux-WebKit bestanden drei gezielte Prüfungen zu PWA-Update, mobiler Dateiauswahl und Erkennung falscher Passwörter beziehungsweise veränderter verschlüsselter Daten. 22 separate PHP-Prüffälle bestanden.

Der vollständige Chromium- und Modelllauf aus dem endgültigen Installations-ZIP bestand **58 von 58 Prüfungen**.
