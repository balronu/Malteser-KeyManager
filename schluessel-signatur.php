<?php
header('Content-Type: application/json');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
ini_set('display_errors','0');
ini_set('zend.exception_ignore_args','1');
require_once __DIR__.'/operator-security.php';

function respond($code, $body = array()) {
    http_response_code($code);
    echo json_encode((object)$body);
    exit;
}
function token($value, $length) {
    return is_string($value) && strlen($value) === $length && preg_match('/^[a-f0-9]+$/D', $value) === 1;
}
function envelope($value) {
    if (!is_array($value) || !in_array(count($value), array(2, 4), true) || !is_string($value['iv'] ?? null) || !is_string($value['ct'] ?? null)) {
        return false;
    }
    if (strlen($value['iv']) !== 16 || strlen($value['ct']) > 330000) return false;
    $iv = base64_decode($value['iv'], true);
    $cipher = base64_decode($value['ct'], true);
    return $iv !== false && strlen($iv) === 12 && $cipher !== false && strlen($cipher) >= 16;
}
function session_expired($state, $now) {
    if (($state['created'] ?? $state['last'] ?? 0)+28800 <= $now) return true;
    $ttl = $state['idleTimeout'] ?? 300;
    // An outstanding job has its own bounded lifetime; it cannot keep an
    // abandoned session alive indefinitely. A once-link remains limited.
    if (!($state['once'] ?? false) && isset($state['request']) && ($state['jobUntil'] ?? 0) > $now) return false;
    return $ttl !== 0 && ($state['last'] ?? 0) <= $now - $ttl;
}
function save_state($file, $state) {
    $encoded = json_encode($state);
    $temporary = tempnam(dirname($file), 'pending-');
    if ($temporary === false) respond(500);
    $written = file_put_contents($temporary, $encoded);
    if ($written !== strlen($encoded) || !rename($temporary, $file)) {
        @unlink($temporary);
        respond(500);
    }
    if (!touch($file, $state['last'])) respond(500);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') respond(405);
if (strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json') respond(415);
requireRelayTransport();
require_once __DIR__.'/update-gate.php';
updatePermit();
$body = file_get_contents('php://input', false, null, 0, 350001);
if ($body === false || strlen($body) > 350000) respond(413);
$request = json_decode($body, true, 12);
$id = $request['id'] ?? null;
$action = $request['action'] ?? null;
$auth = $request['auth'] ?? null;
$data = $request['data'] ?? null;
if (!token($id, 32) || !token($auth, 64) || !is_string($action)) respond(400);

if (strpos($action, 'signature-') === 0) {
    require __DIR__.'/external-signature-relay.php';
    external_signature($id,$action,$auth,$data);
}

umask(0077);
$directory = privateRuntime('malteser-keymanager-stable-',true);
$lock = fopen($directory.'/relay.lock', 'c');
if (!$lock || !flock($lock, LOCK_EX)) respond(500);
$now = time();
$files = glob($directory.'/*.json') ?: array();
$active = 0;
foreach ($files as $old) {
    $oldState = json_decode(file_get_contents($old), true, 12);
    if (!is_array($oldState) || session_expired($oldState, $now)) @unlink($old);
    else {
        // A job is bounded separately from the connection timeout.
        // Old-version records use their original last activity as fallback.
        $changed = false;
        foreach (array('request','result','free') as $slot) {
            $until = $oldState[$slot.'Until'] ?? (($oldState['last'] ?? 0) + 300);
            if (isset($oldState[$slot]) && $until <= $now) {
                unset($oldState[$slot],$oldState[$slot.'Until']);
                if ($slot === 'request') unset($oldState['jobUntil']);
                $changed = true;
            }
        }
        if ($changed) save_state($old,$oldState);
        $active++;
    }
}
foreach (glob($directory.'/pending-*') ?: array() as $old) @unlink($old);

$file = $directory.'/'.$id.'.json';
if ($action === 'create') {
    $actor=requireNamedOperator('terminal',true);
    if (($data['protocol']??null)!==2) respond(426);
    $owned=0;
    foreach (glob($directory.'/*.json')?:[] as $candidate) {
        $other=json_decode((string)@file_get_contents($candidate),true,12);
        if (($other['actor']??null)===$actor) $owned++;
    }
    if ($owned>=8) respond(429);
    if (!token($data['mobile'] ?? null, 64)) respond(400);
    if (is_file($file)) respond(409);
    if ($active >= 100) respond(429);
    $once = ($data['once'] ?? false) === true;
    $idleTimeout = $once ? 300 : ($data['idleTimeout'] ?? 300);
    if (!in_array($idleTimeout, array(0,300,900,1800,3600,7200), true)) respond(400);
    $policy = $data['policy'] ?? array('qr'=>true,'nfc'=>true,'sign'=>true);
    if (!is_array($policy) || count($policy) !== 3 || !is_bool($policy['qr'] ?? null)
        || !is_bool($policy['nfc'] ?? null) || !is_bool($policy['sign'] ?? null)) respond(400);
    if ($once) $policy = array('qr'=>false,'nfc'=>false,'sign'=>true);
    if (hash_equals(hash('sha256',$auth),$data['mobile'])) respond(400);
    $meta = $data['meta'] ?? null;
    if ($meta !== null && (!envelope($meta) || strlen($meta['ct']) > 2500 ||
        !token($meta['job'] ?? null,24) || ($meta['seq'] ?? null) !== 1)) respond(400);
    save_state($file, array('desktop'=>hash('sha256',$auth), 'mobile'=>$data['mobile'], 'ready'=>false,'last'=>$now,'created'=>$now,'protocol'=>2,'actor'=>$actor,
        'once'=>$once,'idleTimeout'=>$idleTimeout,'policy'=>$policy,'requestSeq'=>0,'scanSeq'=>0,'meta'=>$meta));
    respond(201);
}
if (!is_file($file)) respond(410);
$state = json_decode(file_get_contents($file), true, 12);
if (!is_array($state) || !isset($state['policy']) || session_expired($state, $now)) {
    @unlink($file);
    respond(410);
}

$desktop = array('status','request','result','freeget','cancel','activity');
$mobile = array('ready','get','send','freesend','activity');
$hash = hash('sha256',$auth);
$isDesktop = hash_equals($state['desktop'],$hash);
$isMobile = hash_equals($state['mobile'],$hash);
if ($isDesktop) {
    $actor=requireNamedOperator('terminal',false,!in_array($action,['status','result','freeget'],true));
    if (isset($state['actor']) && $actor!==$state['actor']) respond(403);
}
if ($action === 'close') {
    if (!$isDesktop && !$isMobile) respond(403);
    @unlink($file);
    respond(200);
}
if ((!in_array($action, $desktop, true) || !$isDesktop) && (!in_array($action, $mobile, true) || !$isMobile)) respond(403);
if (in_array($action,['ready','status'],true) && (($data['protocol']??null)!==2 || ($state['protocol']??null)!==2))
    respond(426);
if (($state['once'] ?? false) && in_array($action, array('freesend','freeget','activity'), true)) respond(403);
if (in_array($action, array('request','send','freesend'), true)) {
    if (!envelope($data) || !token($data['job'] ?? null,24) || !is_int($data['seq'] ?? null)
        || $data['seq'] < 1 || $data['seq'] > 2147483647) respond(400);
}

switch ($action) {
    case 'status': respond(200,array('protocol'=>$state['protocol'],'ready'=>$state['ready'],'idleTimeout'=>$state['idleTimeout']));
    case 'get': respond(200,array('data'=>$state['request'] ?? null));
    case 'activity':
        if (!$state['ready']) respond(409);
        break;
    case 'ready':
        if ($state['once'] && $state['ready']) respond(409);
        if (!$state['ready']) {
            $state['ready']=true;
            $state['last']=$now;
            save_state($file,$state);
        }
        respond(200,array('protocol'=>$state['protocol'],'policy'=>$state['policy'],'scanSeq'=>$state['scanSeq'],'meta'=>$state['meta'] ?? null,'idleTimeout'=>$state['idleTimeout']));
    case 'request':
        if (($state['created'] ?? $state['last'])+28800 < $now+300) respond(410);
        if ((!$state['ready'] && !$state['once']) || isset($state['request']) || isset($state['result'])
            || $data['seq'] <= $state['requestSeq'] || ($state['once'] && $state['requestSeq'] !== 0)) respond(409);
        $state['requestSeq']=$data['seq'];
        $state['request']=$data;
        $state['jobUntil']=$state['requestUntil']=$now+300;
        break;
    case 'send':
        if (!isset($state['request']) || isset($state['result']) || $data['seq'] !== $state['request']['seq']
            || !hash_equals($state['request']['job'],$data['job'])) respond(409);
        $state['result']=$data;
        $state['resultUntil']=$now+300;
        unset($state['request'],$state['requestUntil'],$state['jobUntil']);
        break;
    case 'freesend':
        if (!$state['ready'] || !($state['policy']['qr'] || $state['policy']['nfc']) || isset($state['request'])
            || isset($state['free']) || $data['seq'] <= $state['scanSeq']) respond(409);
        $state['scanSeq']=$data['seq'];
        $state['free']=$data;
        $state['freeUntil']=$now+300;
        break;
    case 'freeget':
    case 'result':
        $slot = $action === 'freeget' ? 'free' : 'result';
        if (!isset($state[$slot])) respond(200,array('data'=>null));
        if ($slot === 'result' && (!token($data['job'] ?? null,24) || !hash_equals($state[$slot]['job'],$data['job']))) respond(409);
        $response = $state[$slot];
        unset($state[$slot],$state[$slot.'Until']);
        if ($state['once'] && $slot === 'result') @unlink($file);
        else { $state['last']=$now; save_state($file,$state); }
        respond(200,array('data'=>$response));
    case 'cancel':
        if (!token($data['job'] ?? null,24)) respond(400);
        foreach (array('request','result') as $slot) {
            if (isset($state[$slot]) && hash_equals($state[$slot]['job'],$data['job'])) unset($state[$slot],$state[$slot.'Until']);
        }
        if (!isset($state['request'])) unset($state['jobUntil']);
        $state['last']=$now;
        save_state($file,$state);
        respond(200);
}
$state['last']=$now;
save_state($file,$state);
respond(200);
