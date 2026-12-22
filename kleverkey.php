<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $data): never {
    if (!empty($GLOBALS['refreshOperatorOnResponse']) && session_status() === PHP_SESSION_ACTIVE) {
        refreshOperator();
        session_write_close();
    }
    http_response_code($status);
    echo json_encode($data, JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
    exit;
}
function fail(int $status, string $message, ?int $upstream = null): never {
    global $creationJournal, $checkingGroup;
    if (isset($creationJournal) && ($upstream !== null && in_array($upstream,[400,401,403,404,405,429],true) || $status === 400)) {
        journalState($creationJournal,'rejected');
    }
    if (!empty($checkingGroup) && $status === 502 && !in_array($upstream,[400,401,403,404,405,429],true)) {
        journalState($creationJournal,'manual');
        respond(412,['error'=>'Das Ergebnis der Gruppenänderung muss in KleverKey abgeglichen werden. '.$message]);
    }
    respond($status, ['error' => $message, 'upstream' => $upstream]);
}
set_exception_handler(static function (Throwable $error): never {
    fail(500, 'Interner Fehler der KleverKey-Schnittstelle.');
});

function fields(array $input, array $expected): void {
    if (array_diff(array_keys($input), $expected) || array_diff($expected, array_keys($input))) {
        fail(400, 'Ungültige Parameter der KleverKey-Operation.');
    }
}
function identifier(mixed $value): int {
    if (!is_int($value) || $value < 1 || $value > 2147483647) fail(400, 'Ungültige KleverKey-ID.');
    return $value;
}
function nameValue(mixed $value, int $max = 300): string {
    if (!is_string($value) || preg_match('/^[^\x00-\x1f\x7f]{1,' . $max . '}$/uD', $value) !== 1 || trim($value) === '') {
        fail(400, 'Ungültiger Name.');
    }
    return $value;
}
function uidValue(mixed $value): string {
    if (!is_string($value) || !preg_match('/^[0-9A-F]{1,64}$/D', $value)) fail(400, 'Ungültige Medien-UID.');
    return $value;
}

function requestKleverKey(string $base, string $key, string $method, string $path, ?array $payload = null, ?callable $confirmConflict = null): ?array {
    if (!function_exists('curl_init')) fail(503, 'PHP-cURL fehlt.');
    $curl = curl_init('https://api.kleverkey.com' . $base . $path);
    $response = '';
    $headers = ['Authorization: ApiKey ' . $key, 'Accept: application/json'];
    $options = [
        CURLOPT_CUSTOMREQUEST => $method, CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_TIMEOUT => 25,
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

function requireWriteOrigin(): string {
    $allowed = ['https://mail-net.info', 'https://www.mail-net.info'];
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = strtolower($_SERVER['HTTP_HOST'] ?? '');
    $host = preg_replace('/:443$/D', '', $host);
    if (!preg_match('~^https://[a-zA-Z0-9.\[\]:_-]+$~D', $origin) ||
        !in_array($origin, $allowed, true) || $origin !== 'https://' . $host ||
        ($_SERVER['HTTP_X_KEYMANAGER_REQUEST'] ?? '') !== 'beta4') {
        fail(403, 'Der HTTPS-Ursprung für den Produktivmodus ist nicht freigegeben. Bitte die HTTPS-Adresse mail-net.info oder www.mail-net.info verwenden.');
    }
    return $origin;
}
function operatorIdentity(string $org, string $key): string {
    // The upstream API credential is the operator credential; no local enrollment.
    return 'api:' . hash_hmac('sha256', $org, $key);
}
function openOperatorSession(): void {
    // Separate files from the host's default PHP session pool, which may
    // garbage-collect after only a few minutes. Application expiry is below.
    $parent = stateDirectory();
    $directory = $parent.'/sessions';
    if (!is_dir($directory)) @mkdir($directory,0700);
    clearstatcache(true,$directory);
    if (is_link($directory) || !is_dir($directory) || !is_writable($directory) ||
        fileowner($directory) !== fileowner($parent) || (fileperms($directory) & 0077) !== 0) {
        fail(503,'Privater KleverKey-Sitzungsordner nicht verfügbar.');
    }
    session_name('KM_KLEVERKEY_OPERATOR');
    session_set_cookie_params(['lifetime'=>0,'secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
    if (!session_start(['save_handler'=>'files','save_path'=>$directory,'use_strict_mode'=>1,
        'use_only_cookies'=>1,'gc_maxlifetime'=>7500,'gc_probability'=>1,'gc_divisor'=>100])) {
        fail(503, 'Betreibersitzung konnte nicht geöffnet werden.');
    }
}
function idleSeconds(mixed $minutes): int {
    if (!in_array($minutes,[5,15,30,60,120],true)) fail(400,'Ungültige Inaktivitätsdauer.');
    return $minutes * 60;
}
function requireOperator(string $origin,string $identity,string $org,string $key,mixed $token): void {
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/D',$token) ||
        ($_SESSION['expires'] ?? 0) <= time() || !hash_equals($_SESSION['token'] ?? '',$token) ||
        ($_SESSION['origin'] ?? '') !== $origin ||
        !hash_equals($_SESSION['account'] ?? '',hash('sha256',$identity)) ||
        !hash_equals($_SESSION['scope'] ?? '',hash_hmac('sha256',$org,$key . $token))) {
        respond(403,['error'=>'Produktivmodus oder Betreibersitzung ist gesperrt.','sessionExpired'=>true]);
    }
}
function refreshOperator(): void {
    $_SESSION['expires'] = time() + ($_SESSION['idleSeconds'] ?? 900);
}
// A validated in-flight operation holds the PHP session lock. Renew when
// it actually finishes, including an upstream rejection; never via polling.
function refreshOnCompletion(): void {
    refreshOperator();
    $GLOBALS['refreshOperatorOnResponse'] = true;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') fail(405, 'Nur POST erlaubt.');
if (empty($_SERVER['HTTPS']) || strtolower((string)$_SERVER['HTTPS']) === 'off') fail(403, 'HTTPS erforderlich.');
if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') !== 'same-origin') fail(403, 'Fremder Ursprung.');
if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') fail(415, 'JSON erforderlich.');
$raw = file_get_contents('php://input', false, null, 0, 16385);
if ($raw === false || strlen($raw) > 16384) fail(413, 'Anfrage zu groß.');
$input = json_decode($raw, true, 12);
if (!is_array($input)) fail(400, 'Ungültige Anfrage.');
$action = $input['action'] ?? 'read';
if (!is_string($action)) fail(400, 'Ungültige Operation.');

if ($action === 'lock') {
    fields($input, ['action','token']);
    $origin = requireWriteOrigin();
    openOperatorSession();
    if (($_SESSION['origin'] ?? '') === $origin && is_string($input['token']) && hash_equals($_SESSION['token'] ?? '', $input['token'])) $_SESSION = [];
    session_write_close();
    respond(200, ['data'=>null]);
}

$key = $input['apiKey'] ?? '';
$org = $input['organization'] ?? '';
if (!is_string($key) || !preg_match('/^[\x21-\x7e]{8,512}$/D', $key) || !is_string($org) ||
    !preg_match('/^[1-9][0-9]{0,9}$/D', $org) || (int)$org > 2147483647) fail(400, 'API-Key oder Organisation ungültig.');
unset($raw, $input['apiKey'], $input['organization']);
$base = '/api/v1/organizations/' . $org;

if ($action === 'read') {
    unset($input['action']);
    if (array_key_exists('token',$input)) {
        $origin = requireWriteOrigin();
        openOperatorSession();
        requireOperator($origin,operatorIdentity($org,$key),$org,$key,$input['token']);
        unset($input['token']);
        refreshOnCompletion();
    }
    $resource = $input['resource'] ?? '';
    if ($resource === 'organization') {
        fields($input, ['resource']);
        respond(200, ['data'=>requestKleverKey($base,$key,'GET','')]);
    }
    if (!in_array($resource, ['users','access-groups','locks','devices/smart-cards','permissions'], true)) fail(400, 'Leseoperation nicht freigegeben.');
    $page = $input['page'] ?? 1;
    $size = $input['pageSize'] ?? 100;
    unset($input['page'],$input['pageSize']);
    fields($input, ['resource']);
    if (!is_int($page) || $page < 1 || $page > 10000 || !is_int($size) || $size < 1 || $size > 100) fail(400, 'Ungültige Seitengröße oder Seitennummer.');
    respond(200, ['data'=>requestKleverKey($base,$key,'GET','/'.$resource.'?Page='.$page.'&PageSize='.$size)]);
}

if (!in_array($action, ['activate','activity','approve','recover','generic','claim','create','assign','detach','group','deleteUser'], true)) fail(400, 'Operation nicht freigegeben.');
$origin = requireWriteOrigin();
$identity = operatorIdentity($org,$key);
require_once __DIR__.'/kleverkey-groups.php';
openOperatorSession();
if ($action === 'activate') {
    $duration = idleSeconds($input['idleMinutes'] ?? 15);
    $expected = ['action'];
    if (array_key_exists('operatorGrant',$input)) $expected[] = 'operatorGrant';
    if (array_key_exists('idleMinutes',$input)) $expected[] = 'idleMinutes';
    fields($input,$expected);
    stateDirectory();
    $data = requestKleverKey($base,$key,'GET','');
    if (($data['id'] ?? null) !== (int)$org) fail(502, 'KleverKey-Organisation nicht bestätigt.');
    if (!session_regenerate_id(true)) fail(503,'Betreibersitzung konnte nicht erneuert werden.');
    $token = bin2hex(random_bytes(32));
    $_SESSION = [
        'token'=>$token,'account'=>hash('sha256',$identity),'origin'=>$origin,
        'scope'=>hash_hmac('sha256',$org,$key . $token),'expires'=>time()+$duration,'idleSeconds'=>$duration
    ];
    session_write_close();
    respond(200, ['data'=>['token'=>$token]]);
}
$token = $input['token'] ?? '';
requireOperator($origin,$identity,$org,$key,$token);
if ($action === 'activity') {
    fields($input,['action','token','idleMinutes']);
    $_SESSION['idleSeconds'] = idleSeconds($input['idleMinutes']);
    refreshOperator();
    session_write_close();
    respond(200,['data'=>null]);
}
if ($action === 'deleteUser') {
    fields($input,['action','token','userId']);
    refreshOnCompletion();
    $directory = stateDirectory();
    $organizationLock = @fopen($directory.'/org-'.hash('sha256',$base).'.lock','c');
    if (!$organizationLock || !flock($organizationLock,LOCK_EX|LOCK_NB)) fail(409,'Organisation wird bereits bearbeitet.');
    $user = identifier($input['userId']);
    $person = requestKleverKey($base,$key,'GET','/users/'.$user);
    if (($person['id'] ?? null) !== $user || ($person['type'] ?? null) !== 2) fail(409,'Verwalteter Benutzer nicht bestätigt.');
    if (listedItemExists($base,$key,"/users/$user/devices",static fn(array $device): bool => true))
        fail(409,'Der Benutzer besitzt noch ein Medium oder Gerät.');
    requestKleverKey($base,$key,'DELETE',"/users/managed/$user");
    respond(200,['data'=>null]);
}
$mode = $input['mode'] ?? '';
$transaction = $input['transaction'] ?? '';
if ($mode !== 'production' || !is_string($transaction) ||
    !preg_match('/^KM-[0-9]{8}-[A-F0-9]{16,24}$/D',$transaction)) fail(403,'Produktivmodus oder Vorgang ungültig.');
unset($input['action'],$input['token'],$input['mode'],$input['transaction']);
$digest = $input['pdfDigest'] ?? '';
if (!is_string($digest) || !preg_match('/^[a-f0-9]{64}$/D',$digest)) fail(400,'Prüfwert des unterschriebenen PDF fehlt.');
$scope = hash_hmac('sha256',$transaction.':'.$digest,$token);
if ($action === 'approve') {
    fields($input,['pdfDigest']);
    $_SESSION['approvedTransaction'] = $scope;
    refreshOperator();
    session_write_close();
    respond(200,['data'=>null]);
}
unset($input['pdfDigest']);
if (!hash_equals($_SESSION['approvedTransaction'] ?? '',$scope)) fail(403,'Vorgang muss vor der API-Ausführung bestätigt werden.');

refreshOnCompletion();
// Serialize writes from all operator sessions on this installation.
$directory = stateDirectory();
$organizationLock = @fopen($directory.'/org-'.hash('sha256',$base).'.lock','c');
if (!$organizationLock || !flock($organizationLock,LOCK_EX|LOCK_NB)) fail(409,'Organisation wird bereits bearbeitet.');
if ($action === 'recover') {
    fields($input,['groupIds']);
    if (!is_array($input['groupIds']) || !array_is_list($input['groupIds']) || count($input['groupIds']) > 500) fail(400,'Ungültige Gruppenliste.');
    $steps = ['generic','claim','create','assign','detach'];
    foreach ($input['groupIds'] as $group) $steps[] = 'group-'.identifier($group);
    $history = [];
    foreach ($steps as $step) {
        $path = stateFile($directory,$base,$transaction,$step);
        if (!is_file($path)) continue;
        $status = trim((string)@file_get_contents($path,false,null,0,16));
        if (in_array($status,['attempted','done','manual'],true)) $history[$step] = $status;
    }
    respond(200,['data'=>(object)$history]);
}
$step = $action === 'group' ? 'group-'.identifier($input['groupId'] ?? null) : $action;
$journalPath = stateFile($directory,$base,$transaction,$step);
$creationJournal = $journalPath;
$prior = '';
if (is_file($journalPath)) {
    $prior = trim((string)@file_get_contents($journalPath,false,null,0,16));
    if (!in_array($prior,['attempted','rejected','done','manual'],true)) fail(503,'KleverKey-Ausführungsstatus ist nicht lesbar.');
}
if ($prior === 'manual' && $action !== 'group') fail(412,'Die frühere Gruppenänderung muss manuell abgeglichen werden.');
if (($prior === 'attempted' || $prior === 'done') && in_array($action,['generic','claim','create'],true)) {
    fail(409,'Eine frühere Anlage mit dieser Vorgangsnummer muss anhand des KleverKey-Zustands überprüft werden.');
}
journalState($creationJournal,'attempted');
$result = match ($action) {
    'generic', 'claim' => registerCard($base,$key,$input,$action),
    'create' => createUser($base,$key,$input),
    'assign', 'detach' => assignCard($base,$key,$input,$action),
    'group' => changeGroup($base,$key,$input),
};
if (isset($creationJournal)) journalState($creationJournal,'done');
refreshOperator();
session_write_close();
respond(200, ['data'=>$result]);

function stateDirectory(): string {
    $parent = realpath(sys_get_temp_dir());
    if ($parent === false) fail(503,'Privater temporärer Speicher fehlt.');
    $dir = $parent.'/km-'.hash('sha256', __DIR__);
    if (!is_dir($dir)) { @mkdir($dir,0700); }
    clearstatcache(true,$dir);
    $probe = @tempnam($parent,'km-owner-');
    if ($probe === false) fail(503,'Privater temporärer Speicher nicht verfügbar.');
    $owner = fileowner($probe);
    @unlink($probe);
    if (is_link($dir) || !is_dir($dir) || !is_writable($dir) ||
        $owner === false || fileowner($dir) !== $owner || (fileperms($dir) & 0077) !== 0) {
        fail(503,'Privater KleverKey-Statusordner konnte nicht sicher eingerichtet werden.');
    }
    $resolved = realpath($dir);
    $webroot = realpath($_SERVER['DOCUMENT_ROOT'] ?? __DIR__) ?: __DIR__;
    if ($resolved === false || $resolved === $webroot || str_starts_with($resolved,$webroot.'/')) {
        fail(503,'KleverKey-Statusordner muss außerhalb des Webroots liegen.');
    }
    return $resolved;
}
function stateFile(string $directory, string $base, string $transaction, string $step): string {
    return $directory.'/operation-'.hash('sha256',$base.':'.$transaction.':'.$step);
}
function journalState(string $file, string $value): void {
    $temp = @tempnam(dirname($file),'km-');
    if ($temp !== false && @file_put_contents($temp,$value) === strlen($value) && @rename($temp,$file)) return;
    if ($temp !== false) @unlink($temp);
    unset($GLOBALS['creationJournal']);
    fail(503,'KleverKey-Ausführungsstatus konnte nicht gesichert werden.');
}
function registerCard(string $base, string $key, array $input, string $action): ?array {
    fields($input,['uid','name']);
    $uid = uidValue($input['uid']);
    $name = nameValue($input['name'],40);
    return $action === 'generic'
        ? requestKleverKey($base,$key,'POST','/devices/smart-cards/generic',['uid'=>$uid,'name'=>$name])
        : requestKleverKey($base,$key,'PUT','/devices/smart-cards/'.$uid.'/claim',['name'=>$name]);
}
function createUser(string $base, string $key, array $input): ?array {
    $groupIds = $input['accessGroupIds'] ?? [];
    unset($input['accessGroupIds']);
    fields($input,['deviceId','name','firstName','lastName']);
    if (!is_array($groupIds) || !array_is_list($groupIds) || count($groupIds) > 500) fail(400,'Ungültige Gruppenliste.');
    $groupIds = array_map('identifier',$groupIds);
    if (count($groupIds) !== count(array_unique($groupIds))) fail(400,'Doppelte Gruppen-ID.');
    $creatableGroupIds = [];
    foreach ($groupIds as $groupId) {
        $group = requestKleverKey($base,$key,'GET','/access-groups/'.$groupId);
        if (($group['id'] ?? null) !== $groupId) fail(502,'Die gewünschte KleverKey-Zutrittsgruppe fehlt.');
        groupItemIds($group['users'] ?? null);
        if (!timedGroup($group)) $creatableGroupIds[] = $groupId;
    }
    $id = identifier($input['deviceId']);
    $name = nameValue($input['name']);
    $first = nameValue($input['firstName']);
    $last = nameValue($input['lastName']);
    $card = readCard($base,$key,$id);
    if (($card['user'] ?? null) !== null) fail(409,'Das KleverKey-Medium ist bereits zugeordnet.');
    if (listedItemExists($base,$key,'/users',static function(array $user) use ($first,$last): bool {
        if (!is_string($user['firstName'] ?? null) || !is_string($user['lastName'] ?? null)) fail(502,'KleverKey-Benutzerliste unvollständig.');
        $candidate = trim($user['firstName']).' '.trim($user['lastName']);
        return preg_match('~^'.preg_quote(trim($first).' '.trim($last),'~').'$~iuD',$candidate) === 1;
    })) fail(409,'Ein gleichnamiger KleverKey-Benutzer ist inzwischen vorhanden.');
    return requestKleverKey($base,$key,'POST','/users/managed',[
        'deviceSmartCardId'=>$id, 'deviceSmartCardName'=>$name, 'firstName'=>$first, 'lastName'=>$last,
        ...($creatableGroupIds ? ['accessGroupIds'=>$creatableGroupIds] : []),
    ]);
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
    for ($page = 1; $page <= 10000; $page++) {
        $data = requestKleverKey($base,$key,'GET',$path."?Page=$page&PageSize=100");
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
