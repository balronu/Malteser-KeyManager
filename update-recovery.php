<?php
declare(strict_types=1);
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'self'; style-src 'self'; script-src 'self'; form-action 'self'; frame-ancestors 'none'");
header('Referrer-Policy: no-referrer');
header('Content-Type: text/html; charset=utf-8');
?>
<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Malteser KeyManager</title>
  <link rel="stylesheet" href="./style.css">
  <script type="module" src="./js/update-recovery.mjs"></script>
</head>
<body>
  <main id="workspace">
    <h1>Malteser KeyManager</h1>
    <h2>Notfallwiederherstellung</h2>
    <p>Als Administrator anmelden oder das bestehende Administratorkonto verwenden. Die Wiederherstellung setzt Programmdateien zurück. Zwischenzeitliche Buchungen und Serverdaten bleiben erhalten.</p>
    <form id="update-login">
      <label>Benutzername <input name="user" autocomplete="username" required></label>
      <label>Passwort <input name="password" type="password" autocomplete="current-password" required></label>
      <button type="submit">Anmelden</button>
    </form>
    <div id="update-rescue"></div>
    <p role="status" id="update-notice"></p>
    <p><a href="./">Zur Startseite</a> · <a href="./INSTALLATION.md">Installationshinweise</a></p>
  </main>
</body>
</html>
