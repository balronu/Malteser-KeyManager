# Malteser KeyManager 5.0.3 · Administration & Sicherheit

**Stable – Freigabe durch den Projektverantwortlichen · 23.12.2026**

Die Dokumentation stützt sich auf die gemeldete 5.0.3-Implementierung, die Vorversion und die beobachtete KeyHelp-Ersteinrichtung. Die mitgelieferten Installations- und Serveradministrationshinweise des freigegebenen 5.0.3-Pakets wurden abgeglichen; es wurde keine zusätzliche vollständige technische Abnahme durchgeführt.

## 1. Betriebsmodell

Die Anwendung nutzt im Serverbetrieb geschützte Dateien statt einer Datenbank. Persönliche Betreiberkonten und serverseitige Rollen, zentrale Einstellungen und ein Buchungsjournal sollen reguläre elektronische Änderungen nachvollziehbar machen. Lokale Projekte und PDFs bleiben eigenständige Dateien; eine vorhandene Serveranmeldung bedeutet nicht, dass Bestand oder PDFs automatisch zentral gesichert werden.

```mermaid
flowchart TD
 A[Browser / lokales Projekt und PDF] <-->|HTTPS| B[PHP-Endpunkte]
 B --> C[Privater dauerhafter Speicher]
 C --> D[Konten, Einstellungen, Zugangsdaten, Journal]
 B <-->|Freigegebene API-Aufrufe| E[KleverKey]
 F[Empfänger ohne Konto] -->|Zeitlich begrenzter Link| B
```

## 2. Aufgaben und Rollen

| Rolle | Zweck |
|---|---|
| Administrator | Benutzer, Rollen, zentrale Einstellungen und KleverKey-Zugang verwalten |
| Schlüsselverwalter | Freigegebene Vorgänge und konkrete elektronische Buchungsschritte durchführen |
| Leser | Freigegebene Daten lesen, keine serverseitigen Buchungen veranlassen |

Konten pro Person, nicht als gemeinsames Dienstpasswort anlegen. Berechtigungen nach Aufgaben und Gliederung vergeben; eine lokale, konto-freie Nutzung bleibt vorgesehen und ersetzt keine Zugriffskontrolle auf gemeinsam genutzte lokale Projektdateien. Benutzer beim Aufgabenwechsel deaktivieren bzw. Rechte anpassen. Kontolöschungen bei KleverKey nur mit der vorgesehenen persönlichen Verwaltungsfreigabe.

## 3. Sichere Ersteinrichtung

Die [Installationsanleitung](INSTALLATION.md) beschreibt den automatischen und manuellen KeyHelp-Weg. Das erste Administratorkonto benötigt die einmalige Freigabedatei, die über Hosting-Zugriff hochgeladen wird. Der private Speicher muss dauerhaft, nicht öffentlich erreichbar und unter der PHP-Betriebsidentität beschreibbar sein. Bei einem vorhandenen Datenordner nie ungeprüft eine neue Instanz initialisieren.

HTTPS und PHP ab 8.1 mit Sitzungsunterstützung und OpenSSL verwenden; PHP-cURL für KleverKey. Private Ordner müssen der PHP-Betriebsidentität gehören (0700), private Dateien 0600. PHP-Endpunkte müssen tatsächlich ausgeführt und dürfen nicht als Quelltext ausgeliefert werden. Anwendungs- und private Datenverzeichnisse getrennt sichern. Zugangsdaten, echte Daten und Freigabedateien gehören niemals in ein öffentliches Repository.

## 4. Zentrale Konfiguration und KleverKey

Admin importiert bisherige Einstellungen und verschlüsselte API-Dateien einmalig. Zugangsdaten sollen ausschließlich serverseitig für berechtigte Nutzer verwendet werden. Clientseitige Exporte der allgemeinen Einstellungen dürfen nicht als Transport für ungeschützte API-Schlüssel dienen.

Richtigen Organisationsbezug, Konto und Modus prüfen. Persönliche Buchungsfreigabe muss an konkrete Schritte und Ziel-IDs gebunden sein. Erst nach fachlicher Überprüfung der Angaben freigeben. Die Einmalfreigabe gilt drei Minuten. Bei offener Buchung ohne bestätigten Nachweis nach Browserwechsel das ursprüngliche unterschriebene PDF erneut auswählen; fehlt es, Anbieterzustand administrativ prüfen. Bei Kompromittierungsverdacht Zugang sperren und den betroffenen API-Schlüssel im Herstellerportal widerrufen/ersetzen. Keine Passwörter oder API-Schlüssel in Support-Screenshots oder Logs teilen.

## 5. Journal, Wiederaufnahme und Signaturnachweis

Buchungen werden nach der beschriebenen Implementierung im Projekt und zusätzlich in einem geschützten Serverjournal dokumentiert. Bei Störungen tatsächliche KleverKey-Zuordnung, einzelnen Schrittstatus, Projektstand und PDF-Ablage abgleichen. Bereits bestätigte Schritte nicht blind wiederholen. Aufbewahrung der Sicherheits- und Buchungsprotokolle: vom Projektverantwortlichen festgelegter Standard 12 Monate, konfigurierbar; die tatsächlich konfigurierte Frist kontrollieren.

Der technische Nachweis bindet Prüfsumme, Vorgang, Unterschriftsrollen und persönliche Freigabe. **Grenze:** Der Server kann daraus nicht unabhängig ableiten, dass die gezeichnete Unterschrift tatsächlich von der vorgesehenen Person stammt oder dass diese genau das sichtbare PDF geprüft hat. Betreiber prüfen Inhalt und Identität, bei beaufsichtigten Übergaben auch die Unterschriftsleistung. Externe Links belegen nicht allein die Identität des Empfängers. Der Einsatz ist keine qualifizierte elektronische Signatur.

## 6. Datensicherung und Wiederherstellung

| Datenbestand | Sicherungsort |
|---|---|
| Vollständiges Installationspaket und individuelle Pfadkonfiguration | Gesicherter Administrationsbereich |
| Gesamter privater Serverdatenordner, einschließlich Schlüsselmaterial, Konten, zentraler Einstellungen, Journal und geschützter Aufträge | Konsistente, zugriffsgeschützte Hostingsicherung |
| Verschlüsselte Projekte und ggf. ältere API-Dateien | Geschützter Dateispeicher |
| PDFs und Auswertungen | Gesondertes geschütztes Dokumentenarchiv |

Serververwaltung → Konfiguration sichern erstellt eine verschlüsselte administrative Sicherung. Auf dem Zielsystem zunächst einen temporären Administrator anlegen, dann Sicherung einspielen und mit einem aus der Sicherung übernommenen Administratorkonto neu anmelden. Der Konfigurationsexport enthält weder lokale Projekte noch historische Audit-Daten und Journale. Für vollständige Wiederherstellung ist die separate Hostingsicherung notwendig. Sicherungsschlüssel und Kennwörter separat geschützt verwahren. Vor Update laufende Vorgänge abschließen oder dokumentieren. Rücksicherung auf isoliertem Pfad mit Testprojekt durchführen; ursprünglichen Speicherpfad bzw. gesicherte Schlüssel erhalten. Keine ungeprüfte Rücksicherung über laufende Buchungen. Nach Restore Kontoanmeldung, zentrale Einstellungen, Journal und bestätigte Buchungsschritte prüfen; API-Verbindung zunächst lesend testen.

## 7. Sicherheitsrelevante Betriebsregeln

- Kein öffentlicher Zugriff auf die private Datenablage, auch nicht über andere Domains oder Aliase.
- Keine pauschale Erweiterung von Dateirechten und keine globale Aufhebung der PHP-Beschränkungen, um eine Einrichtung zu erzwingen.
- Persönliche Anmeldung und Rolle prüfen, keine produktiven Buchungen mit Testdaten auslösen.
- Nicht benötigte Terminalverbindungen trennen und offene Signaturlinks widerrufen.
- Aufbewahrungsfristen für Projekte, PDFs und Protokolle getrennt festlegen.
- Bei Fehlern erst Zustand sichern; nicht die gleiche Übergabe als neuen Vorgang anlegen.
- Bei einer tatsächlichen Zutrittsänderung auch die Wirksamkeit vor Ort kontrollieren.

## 8. Dokumentierter Praxisstand

Am 23.12.2026 wurden in der realen KeyHelp-Installation die manuelle private Speichererkennung nach Eigentümerkorrektur, die einmalige Administrator-Ersteinrichtung, die Erkennung von drei alten Gliederungsprofilen, erfolgreiche Anmeldung am iPhone, Laden der Servereinstellungen, lesender KleverKey-Abruf sowie das gemeinsame Öffnen eines bestehenden Projekts und der API über den Arbeitsbereich beobachtet.

Die letzte gemeldete Paketprüfung nennt 51 Chromium-/Modellprüfungen, 22 PHP-Prüffälle und einen gezielten Linux-WebKit-Lauf; die Redaktion hat diese nicht erneut ausgeführt. Eine vollständige produktive Schreibprüfung, unabhängige Bestätigung lokaler Unterschriftsleistung und sämtliche Hardware-/Hostingfälle werden hier nicht als technisch nachgewiesen ausgegeben. Der Projektverantwortliche hat am 23.12.2026 die Kennzeichnung als Stable und die Beendigung weiterer Freigabetests entschieden.

## 9. Weiterführende Dokumente

- [Installation & Migration](INSTALLATION.md)
- [Benutzerhandbuch](BENUTZERHANDBUCH.md)
- [Versionsübersicht](README.md)
