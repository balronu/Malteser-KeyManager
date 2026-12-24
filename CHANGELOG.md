# Änderungsübersicht

## 5.1.1 Stable – Hosting-Diagnose und Updateverwaltung

- Eine gesperrte PHP-Speicherplatzabfrage führt zu einer konkreten Meldung und lässt den Updatebereich sichtbar. Datei- und PHP-Prüfungen geben Hinweise zu Rechten, privatem Speicher und manuellem Update.
- Hintergrundabfragen nutzen eine Lesesperre und die GitHub-Suche eine separate Sperre.
- Die Versionsanzeige öffnet für Administratoren direkt die Updateverwaltung. Beide PWA-Caches wurden aktualisiert. Der vorhandene öffentliche Prüfschlüssel bleibt gültig.

## 5.1.0 – Integrierte Updateverwaltung

- Administratoren können Stable-ZIPs aus GitHub laden oder hochladen. Paketsignatur und Dateien werden vor Installation geprüft.
- Die Updateverwaltung bietet geschützte Sicherungen, Wiederherstellung und Informationen zum Hosting.
- Die bestehende Installation lässt sich durch vollständiges Hochladen des Anwendungsordners auf 5.1.0 aktualisieren.

## 5.0.6 Stable – Anmeldekorrektur und mobile Darstellung

- Browser- und PHP-Version können beim Aktualisieren auseinanderliegen. Der KeyManager erkennt die beiden geprüften Anfrageprotokolle der Vorversionen über eine reine Statusabfrage. Anmeldung, Sitzungsprüfung und Herkunftskontrolle gelten weiterhin für jede geschützte Anfrage.
- Serienausgabe und KleverKey-Produktivmodus stehen auf Smartphones untereinander. Der Terminalstatus verwendet dieselbe Darstellung wie die übrigen Statusanzeigen.
- Beide PWA-Caches, Installationshinweise und Gesamthandbuch aktualisiert.

## 5.0.5 Stable – Design- und Bedienungsupdate

- Einheitliche Schalter, animierte Register, kurze Dialogübergänge und Systemoption für reduzierte Bewegung.
- Kritische Aktionen mit Haltefortschritt und Tastatur-Alternative. Bestehende Rollen- und Freigabeprüfungen bleiben wirksam.
- Live-Suche, Ladeanzeigen für laufende I/O-Vorgänge und verständliche Zustandsanzeigen.
- Tatsächliche Buchungsschritte, Teilerfolge und Unterschied zwischen PDF-Datei und Download sichtbar gemacht.
- Installationshinweise und gemeinsames PDF-Handbuch aktualisiert.

## 5.0.4 Stable – Arbeitsbereich-Update

- Beim automatischen Öffnen einer gemerkten verschlüsselten Bestandsdatei wird das Anmeldepasswort standardmäßig einmal lokal versucht. Bei Bedarf folgt die separate Projektpasswortabfrage.
- Die Option lässt sich in den persönlichen Servereinstellungen abschalten. Dateiformat und Verschlüsselungsparameter bleiben gleich.

## 5.0.4 Stable

- Die persönliche Anmeldung lädt zentrale Einstellungen und öffnet den gemerkten Bestand sowie die lesende KleverKey-Verbindung. Beide Automatiken sind persönlich konfigurierbar.
- Der Hauptbereich zeigt den über alle Öffnungswege tatsächlich geladenen Bestand.
- Der Produktivmodus wird im Hauptfenster aktiviert. Die Freigabe ist an die aktuelle Betreibersitzung gebunden.
- Beide Service Worker, Installation und gemeinsames Handbuch aktualisiert.

## 5.0.3 – Vereinfachte Ersteinrichtung zur praktischen Abnahme

- Der Einrichtungsassistent sucht geschützten Speicher automatisch. Er berücksichtigt übliche Hosting-Webordner, darunter verschachtelte Dokumentenstämme und die typische private KeyHelp-Ablage.
- Der Browser erzeugt die einmalige Freigabedatei. Technische Pfade und Hosting-Hinweise stehen unter **Erweiterte Einrichtung**.
- Die sichtbare Version bleibt 5.0.3. Beide Service Worker verwenden Cache-Revision 5.0.3-r5.

## 5.0.3 – Hosting-Korrektur für die praktische Abnahme

- Der dauerhafte Datenordner lässt sich unter PHP-Shared-Hosting ohne Zugriff auf den System-Temp-Ordner einrichten. Ein bereits freigegebener privater Ordner benötigt keinen zusätzlichen PHP-Zugriff auf seinen übergeordneten Ordner.
- Kann PHP den Standardordner nicht anlegen, öffnet **Anmelden** eine konkrete Hosting-Anleitung und kann die nötige Pfaddatei erzeugen. Die bestehenden Konten, Einstellungen und Speicherpfade werden weiterhin verwendet.
- Cache-Revision 5.0.3-r4 aktualisiert die Einrichtungsoberfläche. Die sichtbare Version bleibt 5.0.3.

## 5.0.3 – Abschließender Prüfstand

- KleverKey-Schreibzugriffe verlangen beim ersten Ausführen eine persönliche, zeitlich begrenzte Bestätigung des PDF-Prüfwerts, der Unterschriftsrollen und des Buchungsplans.
- Vorgangserfassung weist Kopplungs- und Unterschriftslinks ab. KleverKey-Tags erlauben nur die erwartete HTTPS-Adresse mit eindeutiger UID. Altprotokolle geben keine KleverKey-Gruppen für einen neuen Vorgang vor.
- Cache-Revision 5.0.3-r3 überprüft die assetbezogenen SHA-256-Werte beider Service Worker. Geänderte Programmdateien lassen den Update-Cache scheitern.
- Anbieter-Simulation und vollständige private Dateirücksicherung für Buchung, PATCH und Wiederaufnahme ergänzt. Die offenen Stable-Bedingungen stehen im Prüfbericht.

## 5.0.3 – Freigabekandidat 2

- Persönliche Serverkonten, Rollen und eine einmalige gesicherte Einrichtung ergänzt. Lokales Arbeiten bleibt ohne Konto möglich.
- Gemeinsame und persönliche Einstellungen getrennt synchronisiert. Gemeinsame Revisionen und Benutzerrevisionen verhindern unbemerkte Konflikte.
- KleverKey-Zugangsdaten in den geschützten Serverbereich verlegt. Bestehende verschlüsselte API-Dateien bleiben für den administrativen Import nutzbar.
- Dauerhaftes, verschlüsseltes Buchungsjournal und verifizierbare Audit-Snapshots eingeführt. Serverkonfiguration ist verschlüsselt exportierbar.
- Relay-Nachweise mit Auftrags- und Rollenbindung ergänzt. Die Grenzen lokaler Unterschriftsnachweise und offenen Freigabepunkte bleiben dokumentiert.
- Neue Cache-Revision 5.0.3-r2 für Hauptanwendung und Terminal. Die sichtbare Version bleibt 5.0.3.

## 5.0.3 – Freigabekandidat 1

- KleverKey-Freigaben werden an Vorgang und genehmigte Einzelschritte gebunden. Benutzerlöschungen erfordern eine persönliche administrative Freigabe.
- Neue externe Unterschriftsaufträge und Terminalkopplungen erfordern ein persönliches Betreiberkonto. Empfänger können vorhandene Links weiterhin ohne Konto öffnen.
- Relay-Kontingente, absolute Laufzeiten, QR-Prüfungen, sitzungsschonende Service-Worker-Updates und optionale lokale Passwortsicherung ergänzt.
- Neue Projekte empfehlen Verschlüsselung. Bestehende Projekt- und API-Dateiformate bleiben lesbar.
- Reproduzierbares ZIP, Bibliotheksnachweise, Sicherheits-CI und Maßnahmenmatrix ergänzt. Die produktive Freigabe ist bis zur Bewertung der offenen P1-Befunde gesperrt.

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
