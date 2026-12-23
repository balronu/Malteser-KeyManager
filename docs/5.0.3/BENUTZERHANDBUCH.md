# Malteser KeyManager 5.0.3 · Benutzerhandbuch

**Stable – Freigabe durch den Projektverantwortlichen · 23.12.2026**

Schließmedien sicher verwalten. Übergaben einfach dokumentieren.

Dieses Handbuch baut auf dem Handbuch 5.0.2 und den dokumentierten Änderungen und Praxiserfahrungen zu 5.0.3 auf. Die mitgelieferten Installations- und Serveradministrationshinweise des freigegebenen 5.0.3-Pakets wurden abgeglichen. Nicht jede Funktion wurde auf dem realen Zielsystem erneut ausgeführt.

## 1. Schnellstart

1. Richtiges Gliederungsprofil auswählen. Für zentrale Funktionen persönlich anmelden.
2. **Arbeitsbereich öffnen**, Projektdatei auswählen, Passwort eingeben und bei Bedarf KleverKey verbinden. Projektname, Speicherstatus und Organisation kontrollieren.
3. Ausgabe, Rückgabe, Tausch oder Verlustmeldung wählen.
4. Person und tatsächlich bewegte Schließmedien erfassen; Berechtigungen prüfen.
5. Bestätigung und Nutzungsbedingungen vorlegen, alle erforderlichen Unterschriften einholen.
6. **Buchen und speichern** drücken. Bei KleverKey die angezeigten konkreten Änderungen und persönliche Freigabe prüfen.
7. Projekt, PDF und elektronische Buchung jeweils kontrollieren. Erst dann nächsten Vorgang beginnen.

```mermaid
flowchart LR
 A[Person] --> B[Medien und Rechte]
 B --> C[Unterschriften]
 C --> D[Buchen und speichern]
 D --> E[Bestand]
 D --> F[PDF]
 D --> G[KleverKey falls gewählt]
```

## 2. Anmeldung und Arbeitsbereich

Lokale Formulare, Projektdateien und PDFs können ohne Serverkonto verwendet werden. Zentrale Funktionen benötigen ein Betreiberkonto. Administratoren verwalten Konten, Einstellungen und API-Zugänge; Schlüsselverwalter bearbeiten freigegebene Vorgänge; Leser haben grundsätzlich keine Schreibrechte im Serverbetrieb.

Mit **Arbeitsbereich öffnen** Bestand und KleverKey gemeinsam aktivieren. Wenn KleverKey allein abgelaufen ist, separat neu verbinden. Projektpasswort, Betreiberpasswort und das Passwort einer importierten API-Datei haben unterschiedliche Zwecke. Arbeitsbereich sperren oder KleverKey sperren nach Abschluss bzw. bei Verlassen des Arbeitsplatzes.

Inaktivitätsoptionen aus der bisherigen Version: 5, 15, 30, 60 und 120 Minuten; dauerhaft nur beim Mobil-Terminal. Die zentrale Anmeldung ist davon zu unterscheiden.

## 3. Ausgabe, Rückgabe, Tausch und Verlust

**Ausgabe:** Person aus dem Projekt wählen oder neu erfassen. Dienstbereiche, ausgebende Person, Datum und Anlass prüfen. Schlüssel, Chip, Transponder oder weitere Schließmedien hinzufügen. Nummern und Schließsystem sorgfältig abgleichen.

**Rückgabe:** Nur tatsächlich zurückgegebene Medien markieren. Nicht zurückgegebene Medien bleiben im Bestand. Bei Teilrückgabe die Auswahl besonders prüfen.

**Tausch:** Alte Medien zur Rückgabe auswählen, neue Medien hinzufügen. Alte und neue Berechtigungen vergleichen. Beide Seiten unterschreiben lassen.

**Verlustmeldung:** Verlorenes Medium und Anlass dokumentieren; tatsächliche Sperrwirkung einer elektronischen Berechtigung vor Ort kontrollieren. Bei mechanischen Schlüsseln die zuständige Stelle informieren.

**Serienausgabe:** Wiederholte Ausgaben erleichtern. Vor jedem Abschluss Person, Medien, Rechte und Unterschriften separat kontrollieren.

## 4. KleverKey buchen

- Produktivmodus bedeutet echte Änderungen an Zutrittsrechten. Testmodus und rein lokaler Vorgang sind davon zu unterscheiden.
- Bei gesperrter API und elektronischem Vorgang kann die Rückfrage mit Ja (Verbindung aufbauen), Nein (nur lokal, keine KleverKey-Änderung) oder Abbruch beantwortet werden.
- Im Serverbetrieb wird die persönliche Freigabe des konkreten Vorgangs mit den vorgesehenen Schritten verlangt. Freigabe erst erteilen, wenn PDF, Rollen, Medium, Benutzer und Rechte korrekt geprüft wurden.
- Bereits derselben Person eindeutig zugeordnete Transponder werden seit 5.0.2 nicht erneut zugewiesen. Fremdzuordnungen nicht ungeprüft überschreiben. Bei Konflikten tatsächlichen Besitzer im Portal kontrollieren.
- Zutrittsgruppen gezielt auswählen. Seit 5.0.1 wird die Mitgliedschaft einzeln über PATCH geändert und kontrolliert. Zeitgesteuerte Gruppen nur gemäß freigegebenem Funktionsumfang bearbeiten.
- Bei einer teilweise erfolgreichen Buchung Status und bestehende Vorgangsnummer prüfen, über offene Vorgänge fortsetzen statt erneut buchen.
- API-Erfolg meldet den Serverzustand; die tatsächliche Wirksamkeit an der Schließanlage ist getrennt zu prüfen.

## 5. Unterschriften

Vor der Signatur müssen die Angaben stimmen. Auf dem Gerät unterschreiben, mit dem Mobil-Terminal unterschreiben oder einen externen Unterschriftslink erstellen. Geänderte unterschriftsrelevante Angaben erfordern neue Unterschriften. Gezeichnete Signaturen und technische Nachweise sind keine qualifizierten elektronischen Signaturen.

**Direkt:** Unterschriftsrolle wählen, mit Finger, Maus oder Stift zeichnen, übernehmen und kontrollieren.

**Mobil-Terminal:** Im Hauptfenster koppeln, Terminal unter der eigenen Anwendungsadresse /terminal/ öffnen, angezeigten Kopplungscode nutzen, Status prüfen. Unterschriften oder Scan-Aufträge zum Terminal senden. Nach Abschluss trennen, insbesondere bei gemeinsam genutzten Geräten.

**Externer Link:** Für die gewünschte Rolle Link erstellen, Gültigkeit (bisher 24, 48, 72 Stunden) wählen und den Auftrag speichern. Link ausschließlich der vorgesehenen Person über E-Mail, Teams oder einen anderen freigegebenen Kanal senden. Empfänger braucht kein Konto; der Betreiber benötigt im neuen Serverbetrieb eine Berechtigung. Unter offenen Unterschriften Status prüfen, Auftrag öffnen und empfangene Unterschrift übernehmen. Bei geänderten Angaben alten Link widerrufen und neuen erstellen. Eine empfangene Unterschrift löst nicht automatisch eine Buchung aus. Identität und Inhalt gesondert prüfen.

## 6. PDF speichern und erneut erstellen

Unter Einstellungen → PDF und Datenschutz Dateinamensvorlage, sichtbare Inhalte, Gegenstands-QR, Vorgangs-QR und JSON-Datenanhang einstellen. Beispiel: `{nachname}_{vorname}_{vorgang}_{datum}.pdf`.

Buchen und speichern legt das Dokument im gemerkten PDF-Ordner ab, sofern der Browser direkten Zugriff unterstützt; ansonsten Download. Unter iOS gegebenenfalls in Dateien sichern. Prüfen, ob die Datei wirklich vorhanden ist. PDFs sind separate Dateien, nicht automatisch verschlüsselt, nur weil das Projekt verschlüsselt ist.

**Fehlendes historisches PDF:** Werkzeuge → Bestandsverwaltung → Personen & Bestände → Person → Vorgangshistorie → PDF erneut erstellen. Historische Rückgaben und Ausgaben aus dem betreffenden Vorgang übernehmen, fehlende Angaben ergänzen, erneut unterschreiben und PDF speichern. Alte Angaben nicht erfinden; tatsächliches neues Unterschriftsdatum verwenden. Dieser Ablauf darf keine erneute Bestands- oder KleverKey-Buchung auslösen.

## 7. Bestandsverwaltung

Das Projekt umfasst Personen, Schließmedien und Vorgangshistorie. Über die Übersicht sind Fortschritt und offene Ausgaben/Rückgaben erkennbar. Kategorien können sich überschneiden; Fortschritt bezieht sich auf abgeschlossene Personen.

- Personen & Bestände: Person suchen, Medien und Historie prüfen.
- Bestand hinzufügen: vorhandene Medien nacherfassen, nicht als neue Übergabe ausgeben.
- Bestand korrigieren: falsche Bestandsdaten mit Grund korrigieren.
- Offene Vorgänge: ausstehende oder teilweise ausgeführte Vorgänge prüfen.
- Offene Unterschriften: Signaturaufträge verwalten.
- Import & Export: geeignete Listen und kompatible Dokumente importieren, Auswertungen erstellen.
- Projekt: Projektdatei verwalten und sichern.

Beim Öffnen eines bestehenden Projekts den Arbeitsbereich verwenden, damit die Personenauswahl und der Hauptstatus aktiv sind. Nicht mehrere Personen gleichzeitig unkoordiniert an derselben maßgeblichen Projektdatei arbeiten lassen.

## 8. Import und Export

CSV-Personallisten mit Vorname/Nachname und optionalen IDs nach Vorschau übernehmen; ähnlich benannte Personen nicht automatisch gleichsetzen. Kompatible PDFs mit strukturiertem Anhang bzw. vollständige mehrteilige Vorgangs-QR-Codes können zum strukturierten Import genutzt werden. Fremde Scans sind nicht automatisch auswertbar. Importdaten sind keine eigenständige Autorisierung für KleverKey-Schreibzugriffe. XLSX/CSV-Auswertungen ersetzen die Projektdatei nicht.

## 9. Einstellungen und Datenschutz

Profile pro Gliederung, Dienstbereiche, Schließsysteme, Medientypen, Vorlagen, Ansprechpartner, PDF- und Datenschutzoptionen passend konfigurieren. Im Serverbetrieb werden freigegebene zentrale Einstellungen nach Anmeldung geladen; lokale Dateiverknüpfungen können pro Gerät erneut nötig sein.

Online-Verbindung ist für Anmeldung, KleverKey, externe Signaturlinks und Terminal-Übertragung erforderlich. Nach vollständigem Online-Erststart können unterstützte lokale Funktionen offline weiter verfügbar sein. Keine API-Schlüssel, Projektdateien, personenbezogenen PDFs oder Signaturlinks öffentlich teilen.

## 10. Wenn etwas nicht funktioniert

| Situation | Maßnahme |
|---|---|
| API gesperrt | Separat neu verbinden |
| Projekt nicht im Hauptstatus | Arbeitsbereich öffnen |
| Fremdzuordnung eines Transponders | Stoppen und Besitzer verifizieren |
| Teilweise Buchung | Journal / offene Vorgänge prüfen; keine Doppelbuchung |
| PDF fehlt | Ablage kontrollieren oder historisches PDF erneut erstellen |
| Terminal nicht verbunden | Kopplung, Zeitlimit und Netzwerk kontrollieren |
| Link abgelaufen | Auftrag prüfen, neuen Link für unveränderten Inhalt erstellen |

Bei produktiven Berechtigungsänderungen stets die tatsächliche Ausführung und Zutrittswirkung prüfen. Für Einrichtung siehe [Installation](INSTALLATION.md); für Betreiberaufgaben [Administration & Sicherheit](ADMINISTRATION.md).
