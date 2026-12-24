<?php
declare(strict_types=1);

function requestKleverKey(string $base, string $key, string $method, string $path, ?array $payload = null, ?callable $confirmConflict = null): ?array {
    $GLOBALS['kkDeadline']??=microtime(true)+35;
    $budget=(int)floor($GLOBALS['kkDeadline']-microtime(true));
    if ($budget<1)fail(503,'Zeitbudget der KleverKey-Anfrage überschritten.');
    if (!function_exists('curl_init')) fail(503, 'PHP-cURL fehlt.');
    $curl = curl_init('https://api.kleverkey.com' . $base . $path);
    $response = '';
    $headers = ['Authorization: ApiKey ' . $key, 'Accept: application/json'];
    $options = [
        CURLOPT_CUSTOMREQUEST => $method, CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_CONNECTTIMEOUT => min(8,$budget), CURLOPT_TIMEOUT => min(25,$budget),
        CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_VERBOSE => false, CURLOPT_PROXY => '',
        CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$response): int {
            if (strlen($response) + strlen($chunk) > 16000000) return 0;
            $response .= $chunk;
            return strlen($chunk);
        },
    ];
    if ($payload !== null) {
        $headers[] = 'Content-Type: ' . ($method === 'PATCH' ? 'application/json-patch+json' : 'application/json');
        $options[CURLOPT_POSTFIELDS] = json_encode($payload, JSON_THROW_ON_ERROR);
    }
    $options[CURLOPT_HTTPHEADER] = $headers;
    curl_setopt_array($curl, $options);
    $ok = curl_exec($curl);
    $code = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    $errno = curl_errno($curl);
    curl_close($curl);
    if (!$ok) {
        fail(502, $errno === CURLE_OPERATION_TIMEDOUT ? 'Zeitüberschreitung bei KleverKey.' : 'Netzwerkfehler oder unvollständige KleverKey-Antwort.');
    }
    if ($code < 200 || $code >= 300) {
        if ($confirmConflict !== null && in_array($code,[400,409,422],true)) {
            $confirmed = $confirmConflict();
            if ($confirmed !== null) return $confirmed;
        }
        $message = match ($code) {
            400 => 'KleverKey hat die Anfrage abgelehnt.',
            401 => 'KleverKey-Anmeldung fehlgeschlagen.',
            403 => 'Die KleverKey-Berechtigung reicht nicht aus.',
            404 => 'KleverKey-Datensatz wurde nicht gefunden.',
            405 => 'KleverKey erlaubt diese Operation nicht.',
            409, 412 => 'KleverKey meldet einen Konflikt.',
            429 => 'KleverKey-Anfragelimit erreicht. Bitte später prüfen.',
            default => 'Unerwartete Antwort von KleverKey.',
        };
        $detail = '';
        if (str_starts_with($path, '/access-groups/')) {
            $problem = json_decode($response, true);
            // Only expose schema field names, never arbitrary upstream text or credentials.
            $fields = array_keys(is_array($problem['errors'] ?? null) ? $problem['errors'] : []);
            $fields = array_values(array_filter($fields, static fn($f) => is_string($f) && preg_match('/^[a-zA-Z0-9_.\[\]$]{1,80}$/D', $f)));
            $detail = ' · ' . $method . ' ' . $path . ($fields ? ' · Validierungsfelder: ' . implode(', ', array_slice($fields,0,10)) : '');
        }
        fail(502, $message . ' (HTTP ' . $code . ')' . $detail, $code);
    }
    if (trim($response) === '' && in_array($method,['DELETE','PATCH'],true)) return null;
    $data = json_decode($response, true);
    if (!is_array($data)) fail(502, 'Unvollständige Antwort von KleverKey.');
    return $data;
}

function assignCard(string $base, string $key, array $input, string $action): ?array {
    fields($input,$action === 'assign' ? ['userId','deviceId','managed','name'] : ['userId','deviceId']);
    $user = identifier($input['userId']);
    $device = identifier($input['deviceId']);
    $card = readCard($base,$key,$device);
    $owner = $card['user']['id'] ?? null;
    if ($action === 'detach') {
        if ($owner === null) return null;
        if ($owner !== $user) fail(409,'Das bisherige Medium gehört inzwischen zu einer anderen Person.');
        return requestKleverKey($base,$key,'DELETE',"/users/$user/smart-cards/$device");
    }
    if (!is_bool($input['managed'])) fail(400,'Ungültiger Benutzertyp.');
    if ($owner === $user) return $card;
    if ($owner !== null) fail(409,'Das KleverKey-Medium ist bereits zugeordnet.');
    $hasCard = userHasCard($base,$key,$user);
    $card = readCard($base,$key,$device);
    $owner = $card['user']['id'] ?? null;
    if ($owner === $user) return $card;
    if ($owner !== null) fail(409,'Das KleverKey-Medium ist inzwischen einer anderen Person zugeordnet.');
    if ($hasCard) fail(409,'Der Benutzer besitzt bereits ein anderes KleverKey-Medium.');
    $managed = $input['managed'] ? '/managed' : '';
    return requestKleverKey($base,$key,'PUT',"/users$managed/$user/smart-cards/$device",
        ['name'=>nameValue($input['name'])], static function () use ($base,$key,$device,$user): ?array {
            $current = readCard($base,$key,$device);
            $owner = $current['user']['id'] ?? null;
            if ($owner === $user) return $current;
            if ($owner !== null) fail(409,'Das KleverKey-Medium ist inzwischen einer anderen Person zugeordnet.');
            return null;
        });
}
function readCard(string $base, string $key, int $id): array {
    $card = requestKleverKey($base,$key,'GET','/devices/smart-cards/'.$id);
    if (($card['id'] ?? null) !== $id ||
        (isset($card['user']) && (!is_array($card['user']) || !is_int($card['user']['id'] ?? null)))) fail(502,'KleverKey-Medienzuordnung unvollständig.');
    return $card;
}
function userHasCard(string $base, string $key, int $user): bool {
    return listedItemExists($base,$key,"/users/$user/devices",static function(array $item): bool {
        $type = $item['type'] ?? null;
        if (!in_array($type,[1,2,3],true)) fail(502,'KleverKey-Benutzermedien unvollständig.');
        return $type === 3;
    });
}
function listedItemExists(string $base, string $key, string $path, callable $predicate): bool {
    $seen = [];
    $total = null;
    for ($page = 1; $page <= 200; $page++) {
        $data = requestKleverKey($base,$key,'GET',$path.(str_contains($path,'?')?'&':'?')."Page=$page&PageSize=100");
        $count = $data['totalItems'] ?? null;
        $items = $data['items'] ?? null;
        if (!is_int($count) || $count < 0 || ($total !== null && $count !== $total) ||
            !is_array($items) || !array_is_list($items) || count($items) > 100) break;
        $total = $count;
        foreach ($items as $item) {
            $id = $item['id'] ?? null;
            if (!is_int($id) || $id < 1 || isset($seen[$id])) fail(502,'KleverKey-Liste unvollständig.');
            if ($predicate($item)) return true;
            $seen[$id] = true;
        }
        if (count($seen) === $total) return false;
        if (!$items || count($seen) > $total) break;
    }
    fail(502,'KleverKey-Liste unvollständig.');
}
