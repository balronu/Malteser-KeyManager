<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
require_once __DIR__.'/booking-security.php';
require_once __DIR__.'/kleverkey-api.php';
require_once __DIR__.'/operator-security.php';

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
    if (isset($GLOBALS['auditContext'])) {
        $context=$GLOBALS['auditContext'];
        unset($GLOBALS['auditContext']);
        auditOperator(...array_merge($context,['error:'.($upstream??$status)]));
    }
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

function requireWriteOrigin(): string {
    serverTransport();
    return $_SERVER['HTTP_ORIGIN'];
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
    session_set_cookie_params(['lifetime'=>0,'path'=>rtrim(dirname($_SERVER['SCRIPT_NAME']??'/'),'/').'/','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
    if (!session_start(['save_handler'=>'files','save_path'=>$directory,'use_strict_mode'=>1,
        'use_only_cookies'=>1,'gc_maxlifetime'=>7500,'gc_probability'=>1,'gc_divisor'=>100])) {
        fail(503, 'Betreibersitzung konnte nicht geöffnet werden.');
    }
}
function idleSeconds(mixed $minutes): int {
    if (!in_array($minutes,[5,15,30,60,120],true)) fail(400,'Ungültige Inaktivitätsdauer.');
    return $minutes * 60;
}
function requireOperator(string $origin,string $identity,string $lease,string $org,string $key,mixed $token): void {
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/D',$token) ||
        (min($_SESSION['expires'] ?? 0,$_SESSION['absoluteExpires'] ?? 0)) <= time() || !hash_equals($_SESSION['token'] ?? '',$token) ||
        ($_SESSION['origin'] ?? '') !== $origin ||
        !hash_equals($_SESSION['lease'] ?? '',$lease) ||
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

require_once __DIR__.'/update-gate.php';
updatePermit();
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') fail(405, 'Nur POST erlaubt.');
if (empty($_SERVER['HTTPS']) || strtolower((string)$_SERVER['HTTPS']) === 'off') fail(403, 'HTTPS erforderlich.');
if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') !== 'same-origin') fail(403, 'Fremder Ursprung.');
if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') fail(415, 'JSON erforderlich.');
$raw = file_get_contents('php://input', false, null, 0, 262145);
if ($raw === false || strlen($raw) > 262144) fail(413, 'Anfrage zu groß.');
$input = json_decode($raw, true, 12);
if (!is_array($input)) fail(400, 'Ungültige Anfrage.');
$action = $input['action'] ?? 'read';
if (!is_string($action)) fail(400, 'Ungültige Operation.');

if ($action === 'lock') {
    serverTransport();
    fields($input, ['action','token']);
    $origin = requireWriteOrigin();
    openOperatorSession();
    if (($_SESSION['origin'] ?? '') === $origin && is_string($input['token']) && hash_equals($_SESSION['token'] ?? '', $input['token'])) $_SESSION = [];
    session_write_close();
    respond(200, ['data'=>null]);
}

if (isset($input['apiKey']) || isset($input['organization'])) fail(400,'KleverKey-Zugangsdaten werden ausschließlich serverseitig konfiguriert.');
requireWriteOrigin();
[$operator,$connection]=serverState(static function(array &$state)use($action){
    $roles=$action==='connection'||$action==='read'?['admin','manager','reader']:
        (in_array($action,['approveDelete','deleteUser'],true)?['admin']:['admin','manager']);
    $operator=serverRequire($state,$roles,$action!=='activity');
    return [$operator,$state['api']];
});
if ($action==='connection') {
    fields($input,['action']);
    respond(200,['data'=>['organization'=>$connection['organization']??null,'role'=>$operator['role']]]);
}
if (!$connection) fail(409,'KleverKey ist auf dem Server nicht eingerichtet.');
$key=$connection['key'];
$org=$connection['organization'];
unset($raw,$connection);
$identity='account:'.$operator['name'];
$base='/api/v1/organizations/'.$org;
unset($input['organization']);

if ($action === 'read') {
    unset($input['action']);
    if (array_key_exists('token',$input)) {
        $origin = requireWriteOrigin();
        openOperatorSession();
        requireOperator($origin,$identity,$operator['token'],$org,$key,$input['token']);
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
    if (!is_int($page) || $page < 1 || $page > 200 || !is_int($size) || $size < 1 || $size > 100) fail(400, 'Ungültige Seitengröße oder Seitennummer.');
    respond(200, ['data'=>requestKleverKey($base,$key,'GET','/'.$resource.'?Page='.$page.'&PageSize='.$size)]);
}

if (!in_array($action, ['activate','activity','prepareApproval','approve','recover','generic','claim','create','assign','detach','group','deleteUser','approveDelete'], true)) fail(400, 'Operation nicht freigegeben.');
$origin = requireWriteOrigin();
require_once __DIR__.'/kleverkey-groups.php';
openOperatorSession();
if ($action === 'activate') {
    $duration = idleSeconds($input['idleMinutes'] ?? 15);
    $expected = ['action'];
    if (array_key_exists('idleMinutes',$input)) $expected[] = 'idleMinutes';
    fields($input,$expected);
    stateDirectory();
    $data = requestKleverKey($base,$key,'GET','');
    if (($data['id'] ?? null) !== (int)$org) fail(502, 'KleverKey-Organisation nicht bestätigt.');
    if (!session_regenerate_id(true)) fail(503,'Betreibersitzung konnte nicht erneuert werden.');
    $token = bin2hex(random_bytes(32));
    $_SESSION = [
        'token'=>$token,'account'=>hash('sha256',$identity),'origin'=>$origin,'lease'=>$operator['token'],
        'scope'=>hash_hmac('sha256',$org,$key . $token),'expires'=>time()+$duration,'absoluteExpires'=>time()+28800,'idleSeconds'=>$duration
    ];
    session_write_close();
    respond(200, ['data'=>['token'=>$token]]);
}
$token = $input['token'] ?? '';
requireOperator($origin,$identity,$operator['token'],$org,$key,$token);
if ($action === 'activity') {
    fields($input,['action','token','idleMinutes']);
    $_SESSION['idleSeconds'] = idleSeconds($input['idleMinutes']);
    refreshOperator();
    session_write_close();
    respond(200,['data'=>null]);
}
if ($action === 'deleteUser' || $action === 'approveDelete') {
    updateBookingActivity();
    fields($input,['action','token','userId']);
    $admin=$operator['name'];
    $user=identifier($input['userId']);
    if ($action==='approveDelete') {
        $_SESSION['deleteApproval']=['userId'=>$user,'account'=>$admin,'expires'=>time()+120];
        respond(200,['data'=>null]);
    }
    $grant=$_SESSION['deleteApproval']??[];
    unset($_SESSION['deleteApproval']);
    if (($grant['userId']??null)!==$user || ($grant['account']??null)!==$admin || ($grant['expires']??0)<=time())
        fail(403,'Eine gesonderte Löschfreigabe für diese Person ist erforderlich.');
    refreshOnCompletion();
    $directory=stateDirectory();
    $organizationLock=@fopen(serverFile($directory,'org-'.hash('sha256',$base).'.lock'),'c');
    if (!$organizationLock||!flock($organizationLock,LOCK_EX|LOCK_NB))fail(409,'Organisation wird bereits bearbeitet.');
    $GLOBALS['auditContext']=[$directory,'account:'.$admin,'','deleteUser',['userId'=>$user]];
    $person=requestKleverKey($base,$key,'GET','/users/'.$user);
    if (($person['id']??null)!==$user || ($person['type']??null)!==2)fail(409,'Verwalteter Benutzer nicht bestätigt.');
    if (listedItemExists($base,$key,"/users/$user/devices",static fn(array $device): bool=>true))
        fail(409,'Der Benutzer besitzt noch ein Medium oder Gerät.');
    if (listedItemExists($base,$key,'/permissions?UserId='.$user,static fn(array $permission): bool=>true))
        fail(409,'Für diese Person sind noch Zutrittsrechte hinterlegt.');
    if (listedItemExists($base,$key,'/access-groups',static function(array $group) use ($user): bool {
        return in_array($user,groupItemIds($group['users']??null),true);
    })) fail(409,'Die Person gehört noch zu einer Zutrittsgruppe.');
    requestKleverKey($base,$key,'DELETE',"/users/managed/$user");
    auditOperator(...array_merge($GLOBALS['auditContext'],['done']));
    respond(200,['data'=>null]);
}
$mode = $input['mode'] ?? '';
$transaction = $input['transaction'] ?? '';
if ($mode !== 'production' || !is_string($transaction) ||
    !preg_match('/^KM-[0-9]{8}-[A-F0-9]{16,24}$/D',$transaction)) fail(403,'Produktivmodus oder Vorgang ungültig.');
unset($input['action'],$input['token'],$input['mode'],$input['transaction']);
$digest = $input['pdfDigest'] ?? '';
if (!is_string($digest) || !preg_match('/^[a-f0-9]{64}$/D',$digest)) fail(400,'Prüfwert des unterschriebenen PDF fehlt.');
$directory = stateDirectory();
$organizationLock = @fopen(serverFile($directory,'org-'.hash('sha256',$base).'.lock'),'c');
if (!$organizationLock || !flock($organizationLock,LOCK_EX|LOCK_NB)) fail(409,'Organisation wird bereits bearbeitet.');
$approvalFile=stateFile($directory,$base,$transaction,'approval');
$attestationFile=stateFile($directory,$base,$transaction,'attested');
if (in_array($action,['prepareApproval','approve'],true)) {
    updateBookingActivity();
    $provided=array_key_exists('challenge',$input)||array_key_exists('password',$input);
    fields($input,$action==='approve'&&$provided?['pdfDigest','intent','proof','challenge','password']:['pdfDigest','intent','proof']);
    if (!is_array($input['intent'])) fail(400,'Buchungsplan fehlt.');
    $steps=approvedBookingSteps($input['intent'],$org,$transaction);
    $proof=validateSignatureProof($input['proof'],$transaction,$operator['name']);
    $approval=bookingFingerprint([$identity,$digest,$input['intent'],$proof]);
    if (is_file($approvalFile) && !hash_equals(journalRead($approvalFile),$approval)) {
        fail(403,'Eine unveränderliche Freigabe für diesen Vorgang existiert bereits.');
    }
    $attested=is_file($attestationFile);
    if ($attested && !hash_equals(journalRead($attestationFile),$approval)) fail(503,'Die gespeicherte Freigabe stimmt nicht mit dem Vorgang überein.');
    if ($action==='prepareApproval') {
        if ($attested) respond(200,['data'=>['attested'=>true]]);
        $challenge=bin2hex(random_bytes(32));
        $_SESSION['approvalChallenge']=['challenge'=>$challenge,'fingerprint'=>$approval,'lease'=>$operator['token'],'expires'=>time()+180];
        respond(200,['data'=>['challenge'=>$challenge,'transaction'=>$transaction,'digest'=>$digest,'roles'=>array_keys($proof['roles'])]]);
    }
    if (!$attested) {
        $pending=$_SESSION['approvalChallenge']??[];
        unset($_SESSION['approvalChallenge']);
        if (!$provided||!is_string($input['challenge'])||($pending['expires']??0)<=time()||
            !hash_equals($pending['challenge']??'',$input['challenge'])||
            !hash_equals($pending['fingerprint']??'',$approval)||!hash_equals($pending['lease']??'',$operator['token'])) {
            fail(403,'Die persönliche Freigabe fehlt oder ist abgelaufen. Vorgang erneut prüfen.');
        }
        $password=serverPassword($input['password']);
        unset($input['password']);
        $authorized=serverState(static function(array &$state,string $dir,string $key)use($operator,$password,$transaction){
            $current=serverRequire($state,['admin','manager'],false);
            if ($current['token']!==$operator['token'] || !serverRate($state,'approval:'.$current['name'],12,300)) return false;
            $accepted=serverPasswordMatches($password,$state['accounts'][$current['name']]['passwordHash']);
            if (!$accepted) serverAuditEvent($state,$dir,$key,$current['name'],'document-attestation','denied',['transaction'=>$transaction]);
            return $accepted;
        });
        if (!$authorized) fail(403,'Die Passwortbestätigung ist fehlgeschlagen oder das Freigabelimit wurde erreicht.');
        journalState(evidenceFile($org,$transaction),json_encode([
            'operator'=>$operator['name'],'organization'=>$org,'transaction'=>$transaction,'pdfDigest'=>$digest,
            'intent'=>$input['intent'],'proof'=>$proof,'approvedAt'=>gmdate('c'),'attestation'=>'operator-password-and-single-use-challenge'
        ],JSON_THROW_ON_ERROR));
        serverAuditPublic($operator['name'],'booking-approval','ok',['transaction'=>$transaction]);
        journalState($approvalFile,$approval);
        journalState($attestationFile,$approval);
    }
    $_SESSION['approvedBooking']=['transaction'=>$transaction,'approval'=>$approval,'digest'=>$digest,
        'expires'=>time()+900,'steps'=>$steps,'serial'=>$input['intent']['next']['serial']??null];
    refreshOperator();
    respond(200,['data'=>null]);
}
unset($input['pdfDigest']);
$approval=$_SESSION['approvedBooking']??[];
if (($approval['transaction']??null)!==$transaction || ($approval['expires']??0)<=time() ||
    !hash_equals($approval['digest']??'',$digest) || !is_file($approvalFile) || !is_file($attestationFile) ||
    !hash_equals($approval['approval'],journalRead($attestationFile)) ||
    !hash_equals($approval['approval'],journalRead($approvalFile)))
    fail(403,'Vorgang muss vor der API-Ausführung bestätigt werden.');

refreshOnCompletion();
if ($action === 'recover') {
    fields($input,['groupIds']);
    if (!is_array($input['groupIds']) || !array_is_list($input['groupIds']) || count($input['groupIds']) > 500) fail(400,'Ungültige Gruppenliste.');
    $steps = ['generic','claim','create','assign','detach'];
    foreach ($input['groupIds'] as $group) $steps[] = 'group-'.identifier($group);
    $history = [];
    foreach ($steps as $step) {
        $path = stateFile($directory,$base,$transaction,$step);
        if (!is_file($path)) continue;
        $status = journalRead($path);
        if (in_array($status,['attempted','done','manual'],true)) $history[$step] = $status;
    }
    respond(200,['data'=>(object)$history]);
}
$step = $action === 'group' ? 'group-'.identifier($input['groupId'] ?? null) : $action;
$journalPath = stateFile($directory,$base,$transaction,$step);
$prior = '';
if (is_file($journalPath)) {
    $prior = journalRead($journalPath);
    if (!in_array($prior,['attempted','rejected','done','manual'],true)) fail(503,'KleverKey-Ausführungsstatus ist nicht lesbar.');
}
$approved=$approval['steps'][$step]??null;
if (is_array($approved) && array_key_exists('deviceId',$approved) && $approved['deviceId']===null) {
    $device=identifier($input['deviceId']??null);
    $card=readCard($base,$key,$device);
    if (strtoupper(trim($card['deviceHexId']??''))!==$approval['serial']) fail(403,'Medium ist nicht freigegeben.');
    $approved['deviceId']=$device;
}
if (is_array($approved) && $action==='group' && $approved['userId']===null) {
    $created=stateFile($directory,$base,$transaction,'created-user');
    $approved['userId']=is_file($created)?(int)journalRead($created):null;
    if (!$approved['userId']) fail(409,'Neu angelegte Person ist serverseitig noch nicht bestätigt.');
}
if (!is_array($approved) || !matchingBookingStep([$step=>bookingFingerprint($approved)],$step,$input))
    fail(403,'Dieser Einzelschritt ist nicht freigegeben.');
if ($prior==='done') respond(200,['data'=>null]);
if ($prior === 'manual' && $action !== 'group') fail(412,'Die frühere Änderung muss manuell abgeglichen werden.');
if ($prior==='attempted' && in_array($action,['generic','claim','create'],true))
    fail(409,'Eine frühere Anlage muss anhand des KleverKey-Zustands überprüft werden.');
updateBookingActivity();
$creationJournal=$journalPath;
$GLOBALS['auditContext']=[$directory,$identity,$transaction,$step,$input];
if ($prior!=='') auditOperator($directory,$identity,$transaction,$step,$input,'resume');
auditOperator($directory,$identity,$transaction,$step,$input,'attempted');
journalState($creationJournal,'attempted');
$result = match ($action) {
    'generic', 'claim' => registerCard($base,$key,$input,$action),
    'create' => createUser($base,$key,$input),
    'assign', 'detach' => assignCard($base,$key,$input,$action),
    'group' => changeGroup($base,$key,$input),
};
if ($action==='create') {
    $card=readCard($base,$key,identifier($input['deviceId']));
    $created=identifier($card['user']['id']??null);
    if (isset($result['id']) && $result['id']!==$created) fail(409,'Neu angelegte Person ist nicht bestätigt.');
    $management=requestKleverKey($base,$key,'GET','/users/'.$created);
    if (($management['id']??null)!==$created || ($management['type']??null)!==2 ||
        ($management['firstName']??null)!==$input['firstName'] || ($management['lastName']??null)!==$input['lastName'])
        fail(409,'Neu angelegte Person ist nicht bestätigt.');
    journalState(stateFile($directory,$base,$transaction,'created-user'),(string)$created);
}
journalState($creationJournal,'done');
auditOperator($directory,$identity,$transaction,$step,$input,'done');
refreshOperator();
session_write_close();
respond(200, ['data'=>$result]);

function stateDirectory(): string {
    return serverSubdirectory('booking');
}
function stateFile(string $directory, string $base, string $transaction, string $step): string {
    return serverFile($directory,'operation-'.hash('sha256',$base.':'.$transaction.':'.$step));
}
function journalRead(string $file): string {
    $key=serverRead(serverFile(serverDirectory(),'master.key'),32);
    return serverUnseal(serverRead($file,4096),$key,'km-booking-v1:'.basename($file));
}
function journalState(string $file,string $value): void {
    $key=serverRead(serverFile(serverDirectory(),'master.key'),32);
    serverWrite($file,serverSeal($value,$key,'km-booking-v1:'.basename($file)));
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
function auditOperator(string $directory,string $actor,string $transaction,string $step,array $parameters,string $outcome): void {
    $objects=array_intersect_key($parameters,array_flip(['userId','deviceId','groupId']));
    serverAuditPublic($actor,$step,$outcome,['transaction'=>$transaction,...$objects]);
}
