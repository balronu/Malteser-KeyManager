# Änderungsübersicht

## 5.0.2 Stable

- Bereits korrekte KleverKey-Medienzuordnungen werden anhand der Benutzer- und Medien-ID übernommen. Nach einem Zuweisungskonflikt prüft ein erneuter Abruf den tatsächlichen Besitzer.
- Ausgaben, bereits ausgeführte Tausche und offene Buchungen werden ohne wiederholte Medienzuweisung fortgesetzt. Fremde Zuordnungen bleiben gesperrt.
- Die bestehende PATCH-Gruppenverwaltung bleibt erhalten. Beide Service Worker verwenden die Revision 5.0.2.

## 5.0.1 Stable

- KleverKey-Gruppenmitgliedschaften verwenden `PATCH` mit `Add` oder `Remove`, dem Pfad `/userId` und einer einzelnen Benutzer-ID als JSON-String.
- Der Kontrollabruf bestätigt gezielt die betroffene Mitgliedschaft und prüft Schlosszuordnungen sowie Gruppenoptionen. Parallele Änderungen fremder Mitgliedschaften werden durch den einzelnen PATCH nicht überschrieben.
- Erneute Ausführung prüft zuerst den aktuellen Zustand. Bereits erreichte Mitgliedschaften erfordern keinen Schreibzugriff.
- Zeitgesteuerte Gruppen bleiben bis zur gesonderten Praxisprüfung von der Automatisierung ausgenommen.
- Service-Worker-Revisionen von Hauptanwendung und Terminal wurden auf 5.0.1 aktualisiert. Gespeicherte Browser-Einstellungen verwenden weiterhin dieselben Schlüssel.
