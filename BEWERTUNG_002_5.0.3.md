# Befund 002 bei handschriftlich dokumentierten Schlüsselübergaben

**Bewertung für die praktische Abnahme von Malteser KeyManager 5.0.3**

Für eine persönliche Schlüsselübergabe mit handschriftlicher Unterschrift auf einem betreuten Gerät ist der vorhandene Ablauf als organisatorisch-technische Schutzmaßnahme angemessen, sofern der Betreiber die Person kennt oder ihre Identität nach dem eigenen Verfahren prüft, die Unterzeichnung beobachtet, das fertige PDF mit dem Vorgang abgleicht und erst dann eine elektronische Änderung persönlich freigibt. Diese Eignung gilt für den beschriebenen internen Dokumentationszweck. Sie setzt ein vertrauenswürdiges Gerät, personengebundene Betreibersitzungen und eine geschützte Ablage der Original-PDFs voraus. Die Einschätzung stützt sich auf die Implementierung und die automatisierten Nachweise. Die praktische Umsetzung dieser Bedingungen wird mit der [Betreibercheckliste](ABNAHME_5.0.3.md) überprüft. [OWASP Transaction Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html)

## Was die vorhandene Schutzmaßnahme belegt

| Kontrolle | Aussage |
| --- | --- |
| Strukturierte Unterschriftsvorschau und finales PDF | Unterzeichner und Betreiber können den konkreten Übergabevorgang prüfen. Der Betreiber gleicht Person, Medien, Nummern, Rollen und Rechte mit dem tatsächlichen Vorgang ab. |
| Persönliche Einmalfreigabe | Der Server bindet das persönliche Betreiberkonto und dessen Sitzung an den konkreten Vorgang, das dokumentierte Rollenbild, die PDF-Prüfsumme und die vorgesehenen KleverKey-Schritte. Die Freigabe erfordert das Betreiberpasswort und läuft nach drei Minuten ab. |
| Journal und Audit | Freigabe und Ausführung sind über die Vorgangsnummer nachvollziehbar. Abweichende Ziel-IDs oder Buchungsschritte werden abgewiesen. Bereits ausgeführte Schritte werden aus dem Journal erkannt. |
| Abgleich bei Wiederaufnahme | Wenn die neue persönliche Bestätigung für einen offenen Vorgang noch fehlt, kann der Browser die ausgewählte Original-PDF-Datei gegen den gespeicherten Prüfwert prüfen. Eine veränderte oder andere Datei wird dafür abgewiesen. |

## Grenzen und Konsequenz

- Die persönliche Freigabe weist die Entscheidung eines Betreiberkontos nach. Sie weist weder die Identität des Unterzeichners noch das tatsächliche Zeichnen auf dem Tablet unabhängig nach. Der Server rendert das PDF nicht selbst und beobachtet die persönliche Übergabe nicht. Ein bereits vor der Freigabe kompromittiertes Gerät oder eine falsche Betreiberbestätigung bleiben im Vertrauensmodell. Ein PDF-Prüfwert ist zum Vergleich einer Datei geeignet. Ein vertrauenswürdiger Referenzwert ist Voraussetzung. [NIST, Integrity Authentication](https://csrc.nist.gov/glossary/term/Integrity_authentication)
- Bei einem externen Link dokumentiert der Dienst einen zum Auftrag gehörigen Eingang des Linkinhabers. Die persönliche Kontrolle am Tisch fehlt. Wenn die Identität in einem konkreten Fall entscheidend ist, die Unterzeichnung vor Ort beobachten oder die Person vor der Freigabe über einen bereits bekannten Kontaktweg bestätigen. Bei nicht auflösbarer Abweichung die elektronische Buchung offenlassen.
- Das Original-PDF und die Vorgangsnummer getrennt vom Bearbeitungsentwurf nachvollziehbar sichern. Zugang zu Projekt, gezeichneten Unterschriften und Audit auf zuständige Personen beschränken. Die Anwendung weist der Zeichnung keinen Status als qualifizierte elektronische Signatur zu.

**Status in der Maßnahmenmatrix bleibt bis zur praktischen Abnahme offen.** Nach erfolgreichem Praxistest kann die verantwortliche Stelle das verbleibende Risiko ausdrücklich für beaufsichtigte interne Schlüsselübergaben akzeptieren und den Befund für genau diesen Einsatzzweck als organisatorisch-technisch abgesichert bewerten. Wenn ein vom Betreiber und dem Endgerät unabhängiger Nachweis für die Unterzeichnung oder die sichtbare PDF-Fassung gefordert ist, bleibt der Befund auch nach einem fehlerfreien Test offen. Diese Risikobewertung ergibt keine formale IT- oder Datenschutzfreigabe.
