# Praktische Abnahme von Malteser KeyManager 5.0.3

**Prüfstand** 5.0.3 mit Hosting-Korrektur, Cache-Revision `5.0.3-r5`

**Abnahme durch** ____________________

**Datum und Geräteversionen** ________________________________________

**Testadresse und freigegebene KleverKey-Testorganisation** ________________________________________

Jeden Fall als **bestanden**, **fehlgeschlagen** oder **nicht geprüft** markieren. Bei Abweichungen Gerät, Vorgangsnummer, sichtbare Meldung und beobachteten Zustand im Testportal festhalten. Keine Kennwörter, API-Schlüssel, Unterschriftslinks, echten Unterschriften oder Personenlisten mitschicken. Bei einer Änderung in der falschen Organisation, fehlender Rollenprüfung, offen zugänglichen privaten Dateien oder einem doppelten Buchungsschritt den Test stoppen und den Befund melden.

## 1. Webserver und sichere Einrichtung

1. [ ] Einen separaten HTTPS-Testordner, möglichst auf einer Test-Subdomain, anlegen. Den bisherigen produktiven Ordner und dessen Datenbereich in Ruhe lassen. Das bereitgestellte ZIP komplett entpacken und den gesamten Inhalt hochladen. Im Browser steht **Malteser KeyManager** mit **Version 5.0.3** in der Versionszeile.
2. [ ] **Server einrichten** oder **Anmelden** wählen. Prüfen, ob der private Speicher automatisch gefunden wird. **Freigabedatei herunterladen** wählen und vor dem Upload prüfen, dass sich kein Konto anlegen lässt. `KeyManager-Freigabe.txt` im Hosting-Dateimanager in den Testordner neben `index.html` hochladen und im ursprünglichen Browser das Administratorkonto anlegen. Ein zweiter Browser darf die Ersteinrichtung danach nicht erneut starten. Prüfen, ob die Freigabedatei entfernt wurde. Falls der Speicher vorher nicht gefunden wurde, die Hilfe unter **Erweiterte Einrichtung** prüfen. [Installationsanleitung](INSTALLATION.md)
3. [ ] Im Hosting-Dateimanager oder mit dem Hoster bestätigen, dass der von PHP genutzte Datenordner außerhalb des öffentlich ausgelieferten Ordners liegt. Ordnerrechte `0700`, Dateirechte `0600`, passender PHP-Eigentümer und keine öffentliche Alias-Adresse bestätigen. Die Testseite muss per gültigem HTTPS erreichbar sein. Eine öffentliche HTTP-Adresse muss zu HTTPS umleiten oder abgewiesen werden. Für die spätere Produktivinstallation den HTTP-Header `Content-Security-Policy` mit einem passenden `frame-ancestors` und die HSTS-Einstellung vom Hoster prüfen lassen. Eine fehlerfreie Setup-Anzeige allein belegt diese Hosting-Eigenschaften nicht.
4. [ ] Ein Testkonto als **Schlüsselverwalter** und eines als **Leser** anlegen. Leser darf im Serverbetrieb abrufen, aber keine KleverKey-Buchung oder Relay-Erstellung starten. Schlüsselverwalter darf keine Benutzerverwaltung oder Änderung des API-Zugangs ausführen. Nach Abmeldung muss lokales Arbeiten weiterhin möglich sein. Die Serverrollen gelten für geschützte Serverfunktionen und ändern keine Berechtigung an einer unabhängig vorhandenen lokalen Projektdatei.

## 2. PC mit vorhandenen Einstellungen

1. [ ] Falls der Test eine andere Adresse als die bisherige Installation verwendet, dort zuerst **Einstellungen → Import und Export → Alle Einstellungen exportieren**. Die Datei während der Testeinrichtung auswählen oder über die Importvorschau übernehmen. Für einen Update-Test unter der Adresse eines bestehenden **Testsystems** den bisherigen Stand desselben Browserprofils öffnen und danach die Testdateien überschreiben. Die bisherigen Einstellungen müssen dort ohne vorherigen Export erkannt werden.
2. [ ] Stichproben vergleichen. Gliederung, Ansprechpartner, Dienstbereiche, Schließsysteme, eigene Schließmedien, Berechtigungsgruppen, PDF-Dateiname und Serienausgabe. Eine zweite Anmeldung mit demselben Testkonto in einem anderen Browser muss die zentral gespeicherten Werte laden. Dort für den PDF-Zielordner und die Projektdatei bei Bedarf den Zugriff erneut erlauben.
3. [ ] Eine Kopie eines vorhandenen Projekts öffnen und lokal je einen Schlüssel ausgeben und zurücknehmen. Am Gerät unterschreiben, **Buchen und speichern** verwenden und das gespeicherte PDF öffnen. Person, Schlüsselkennung, Vorgangsnummer, Unterschrift und Dateiname vergleichen. Ohne elektronische Verbindung bleibt die Testorganisation unverändert.
4. [ ] Ein älteres Protokoll aus der Historie erneut erstellen. Die Datei muss als Nachtrag erkennbar sein und den ursprünglichen Vorgang dokumentieren. Eine neue Unterschrift wird erfasst. Nachtrag und Import dürfen keine zweite Buchung erzeugen. Einen gedruckten oder angezeigten Vorgangs-QR aus einem Test-PDF scannen und die importierten Angaben vergleichen.
5. [ ] Hauptanwendung auf dem Testsystem aktualisieren und einmal online laden. Danach die Verbindung trennen. Lokales Projekt öffnen oder weiterbearbeiten und ein PDF erzeugen. Serverfunktionen müssen bei fehlender Verbindung verständlich reagieren. Nach Wiederverbindung muss die Anmeldung funktionieren. Eine abgebrochene Buchung kann als offen erscheinen und ist vor einem erneuten Versuch in der Historie zu prüfen.

## 3. iPhone und iPad

1. [ ] Auf dem **iPhone in Safari** und getrennt auf dem **iPad in Safari** die HTTPS-Testadresse öffnen. Hauptanwendung und, soweit eingesetzt, `terminal/` über **Teilen → Zum Home-Bildschirm** installieren. Beide im installierten Modus öffnen. Keine Verwechslung mit der produktiven PWA. [Apple, iPhone](https://support.apple.com/de-ch/guide/iphone/iphea86e5236/27/ios/27) · [Apple, iPad](https://support.apple.com/de-at/guide/ipad/ipad8f1f7a29/27/ipados/27)
2. [ ] **iPhone als Mobil-Terminal** über den Kopplungs-QR vom PC verbinden. Einen harmlosen Gegenstands-QR erfassen und den angezeigten Wert am PC bestätigen. Anschließend eine mobile Unterschrift übertragen. Ein Kopplungs- oder Unterschriftslink darf nicht als Gegenstandskennung übernommen werden. Auf unterstützter Hardware zusätzlich einen Testtransponder per NFC lesen. Fehlende NFC-Unterstützung mit Gerät und Browser dokumentieren.
3. [ ] **iPad als Arbeitsgerät** im Hoch- und Querformat nutzen. Vorgang und Unterschriftsvorschau müssen vollständig erreichbar sein. Person, Medium und Rolle vor der Unterzeichnung prüfen. Lokal zeichnen, PDF erzeugen und es aus **Dateien** erneut öffnen. Wenn Safari keinen direkten Ordnerzugriff bereitstellt, den angebotenen Download prüfen.
4. [ ] **Externer Unterschriftslink**. Einen Testauftrag am PC erstellen und den Link kopieren. Betreiber-Tab schließen. Link am iPhone ohne Betreiberkonto öffnen, Daten ansehen und einmal unterschreiben. Erneutes Öffnen muss die Zweitverwendung blockieren. Am PC nach erneuter Anmeldung den Auftrag übernehmen und das Protokoll prüfen. Einen weiteren Link widerrufen und auf dem iPad bestätigen, dass er nicht mehr angenommen wird. Die Übermittlung allein darf keine KleverKey-Buchung auslösen.
5. [ ] Nach erfolgreichem Online-Start beide installierten Apps erneut öffnen und das Netz trennen. Hauptanwendung muss im Offlinebetrieb für lokale Arbeit erreichbar bleiben. Terminal muss den fehlenden Serverkontakt verständlich melden. Nach Wiederverbindung neu koppeln und einen Testscan übertragen.

## 4. Freigegebene KleverKey-Testorganisation

1. [ ] Ausschließlich die verschlüsselte API-Datei der **freigegebenen Testorganisation** über **Einstellungen → Schnittstellen** importieren und **Verbinden und prüfen** wählen. Vor dem ersten Schreibzugriff die angezeigte Organisations-ID mit dem Testportal abgleichen. Im Portal den Anfangsstand des Testbenutzers, Testmediums und der Testgruppe notieren. Nur dafür freigegebene Testmedien und -gruppen verwenden. Falls keine freigegebene Testorganisation verfügbar ist, diesen Abschnitt als offen markieren.
2. [ ] Eine Testausgabe mit Gruppe vorbereiten und unterschreiben. **Buchen und speichern** wählen. **Unterschriebenes PDF ansehen** und Person, Medium, Unterschrift sowie die vorgesehenen Gruppen prüfen. Einmal **Abbrechen** wählen oder ein falsches Betreiberpasswort verwenden. Im Testportal darf kein elektronischer Schritt erscheinen. Ein als offen gespeicherter lokaler Vorgang wird über die Bestandsverwaltung weitergeführt und nicht neu angelegt.
3. [ ] Den offenen Vorgang mit dem Original-PDF wieder aufnehmen, sofern der Dialog die Datei anfordert. Eine andere Test-PDF-Datei muss abgewiesen werden. Dann das richtige PDF auswählen, die angezeigten Schritte erneut prüfen und persönlich freigeben. Im Testportal stimmen Benutzer, Medium und Gruppe. Projektdatei, PDF und Audit zeigen den Vorgang mit derselben Vorgangsnummer. Für die Bestätigung desselben gespeicherten Vorgangs darf kein zweiter Schreibschritt nötig sein.
4. [ ] Mit den erlaubten Testmedien Tausch und Rückgabe prüfen. Eine bereits korrekt zugeordnete Zuordnung muss ohne zweiten Zuweisungsvorgang weiterlaufen. Eine fremde Zuordnung darf nicht stillschweigend übertragen werden. Eine Rückgabe darf keine fremden Gruppenmitglieder ändern. Wenn eine Gruppenänderung vorgesehen war, Zielmitgliedschaft und die unveränderten übrigen Mitglieder im Testportal vergleichen.
5. [ ] Für die Wiederaufnahme den Browser vor der persönlichen Freigabe schließen und den gespeicherten Vorgang nach Wiederanmeldung fortsetzen. Noch nicht ausgeführte Schritte und bereits ausgeführte Schritte anhand Portal und Historie auseinanderhalten. Bei einem Verbindungsfehler mit unbekanntem Ergebnis zunächst das Portal prüfen und erst danach entscheiden, ob ein Schritt fortgesetzt werden kann.

## 5. Update, Sicherung und Abschluss

1. [ ] Eine Serversicherung über **Serververwaltung → Konfiguration sichern** und zusätzlich über das Hosting eine vollständige Sicherung des privaten Testdatenordners erstellen. Nach Überschreiben des Test-Anwendungsordners mit demselben Paket prüfen, dass Konten, zentrale Einstellungen, API-Konfiguration, Audit und Buchungshistorie weiterhin vorhanden sind. Falls die vollständige Rücksicherung auf dem Zielhosting noch offen ist, sie in einem separaten, geschützten Wiederherstellungsbereich durchführen und die Anzeige des alten Audits sowie den Buchungsstand prüfen. [Sicherung und Wiederherstellung](SERVERADMIN_5.0.3.md#sichern-und-wiederherstellen)
2. [ ] Nach dem Test die Testzuordnungen entsprechend der Freigabe bereinigen, Testzugang und Testdaten nach den eigenen Vorgaben behandeln und Abweichungen notieren.
3. [ ] Für Befund 002 separat festhalten, ob die beobachtete Übergabe plus persönliche Betreiberfreigabe für den konkreten Einsatz genügt. Die Entscheidung soll mindestens den Einsatzbereich, die Kontrolle der unterzeichnenden Person und die geschützte Ablage des Original-PDFs festhalten. [Bewertung Befund 002](BEWERTUNG_002_5.0.3.md)

**Praktische Abnahme für den beschriebenen Einsatz**  ☐ bestanden  ☐ nicht bestanden

**Restrisiko Befund 002 für diesen Einsatz**  ☐ akzeptiert  ☐ weiterer Nachweis erforderlich

**Ausstehende oder fehlgeschlagene Fälle mit Begründung** ________________________________________

Eine Veröffentlichung als Stable setzt die dokumentierte erfolgreiche Abnahme und Bewertung der verbleibenden Sicherheitsrisiken voraus.
