# Malteser KeyManager 5.0.3 – Dokumentation

Freigabeentscheidung des Projektverantwortlichen: **5.0.3 Stable**, 23.12.2026.

- [Installations- und Migrationsanleitung](INSTALLATION.md) – mit tatsächlichem KeyHelp-Praxisfall, privatem Speicher, gezielten Terminalbefehlen und Einstellungsübernahme.
- [Benutzerhandbuch](BENUTZERHANDBUCH.md) – täglicher Betrieb und Buchungen.
- [Administrations- und Sicherheitshandbuch](ADMINISTRATION.md) – Rollen, Speicher, Zugangsdaten, Journal und Sicherung.

Die Texte sind bereits auf GitHub lesbar. Die für diese Version vorgesehenen gestalteten PDFs und das Release-ZIP sind noch nicht hier abgelegt. Das bisherige veröffentlichte 5.0.2-Release wurde nicht verändert. Diese Redaktion konnte den aktuellen ZIP-Quellcode wegen eines Umgebungsfehlers nicht erneut öffnen.

## Übergabe für die Fertigstellung

- Als Grundlage exakt das Paket `Malteser_KeyManager_5.0.3_Pruefstand_Einrichtung.zip` verwenden. Der Eigentümer hat 5.0.3 ausdrücklich als Stable freigegeben und möchte keine weitere umfangreiche Sicherheitsprüfung oder Versionsrunde.
- Die drei vorhandenen Markdown-Handbücher mit den beigepackten Installations-/Migrationshinweisen abgleichen und als gestaltete deutsche PDF-Dokumente exportieren. Einheitliches Malteser-Design, Inhaltsverzeichnisse, Seitenzahlen, illustrative Ablaufgrafiken und möglichst KI-generierte Symbolbilder (als solche kennzeichnen). Keine echten Zugangsdaten, IP-Adressen, personenbezogenen Bestandsinformationen oder privaten Pfade in öffentlichen Bildern. PDFs auf Lesbarkeit und Layout prüfen.
- Dateien unter docs/5.0.3 ablegen und README im Hauptbranch sauber mit der Versionsdokumentation verbinden. Den bereits veröffentlichten 5.0.2-Stand und seine Release-Assets nicht löschen.
- Das vom Eigentümer freigegebene Installationspaket als 5.0.3 Stable veröffentlichen, wenn verfügbar; ZIP-Inhalt nicht ohne Anlass verändern. Prüfsumme erstellen. Titel der Anwendung bleibt ohne Versionsnummer; Version steht in der separaten Anzeige.
- Nur tatsächlich belegte Prüfergebnisse berichten. Kein Produktivdeployment, keine produktiven KleverKey-Schreibzugriffe.
- Die beim Öffnen über Werkzeuge beobachtete Statusabweichung als bekannten Bedienhinweis dokumentieren. Gemeinsames Öffnen über Arbeitsbereich funktionierte; keine zusätzliche Entwicklungsrunde ohne Auftrag.
