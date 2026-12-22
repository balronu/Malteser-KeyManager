<?php
// Loaded by schluessel-signatur.php after request-size and token checks.
function external_signature($id, $action, $auth, $data) {
    $base = realpath(sys_get_temp_dir());
    $root = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
    $app = realpath(__DIR__);
    if ($base === false || ($root !== false && ($base === $root || strpos($base, $root.DIRECTORY_SEPARATOR) === 0)) ||
        $base === $app || strpos($base, $app.DIRECTORY_SEPARATOR) === 0) respond(503);
    umask(0077);
    $directory = $base.'/malteser-signatur-'.hash('sha256', __DIR__);
    if ((!is_dir($directory) && !@mkdir($directory,0700) && !is_dir($directory)) || is_link($directory) ||
        (fileperms($directory) & 0077) !== 0) respond(503);
    $lock = fopen($directory.'/relay.lock','c');
    if (!$lock || !flock($lock,LOCK_EX)) respond(503);
    $now = time();
    $file = $directory.'/'.$id.'.json';
    $active = 0;
    foreach (glob($directory.'/*.json') ?: [] as $candidate) {
        // Expiry is mirrored in mtime. The live record is checked again below.
        if (filemtime($candidate) <= $now) @unlink($candidate);
        else $active++;
    }
    foreach (glob($directory.'/pending-*') ?: [] as $orphan) @unlink($orphan);
    $state = is_file($file) ? json_decode(file_get_contents($file),true,10) : null;
    $valid = is_array($state) && ($state['purge'] ?? $state['expires'] ?? 0) > $now;
    $hash = hash('sha256',$auth);
    $write = function ($value) use ($file,$directory) {
        $temporary = tempnam($directory,'pending-');
        $encoded = json_encode($value);
        if ($temporary === false || !is_string($encoded)) respond(503);
        if (file_put_contents($temporary,$encoded) !== strlen($encoded) ||
            !touch($temporary,$value['purge'] ?? $value['expires']) || !rename($temporary,$file)) {
            @unlink($temporary);
            respond(503);
        }
    };
    if ($action === 'signature-create') {
        if ($valid) {
            if (!hash_equals($state['owner'],$hash)) respond(403);
            respond(200,['expires'=>$state['expires']]);
        }
        $recipient = $data['recipient'] ?? null;
        $expires = $data['expires'] ?? null;
        $hours = $data['hours'] ?? null;
        if (!token($recipient,64) || hash_equals($recipient,$hash) || !in_array($hours,[24,48,72],true) ||
            !is_int($expires) || $expires <= $now || $expires > $now+$hours*3600+60 ||
            !envelope($data['request'] ?? null) || count($data['request']) !== 2) respond(400);
        if ($active >= 100) respond(429);
        $write(['owner'=>$hash,'recipient'=>$recipient,'expires'=>min($expires,$now+$hours*3600),'request'=>$data['request']]);
        respond(201,['expires'=>min($expires,$now+$hours*3600)]);
    }
    if (!$valid) respond(410);
    if (in_array($action,['signature-open','signature-submit'],true)) {
        if (!hash_equals($state['recipient'],$hash)) respond(403);
        if (isset($state['result'])) respond(409);
        if ($state['expires'] <= $now) respond(410);
        if ($action === 'signature-open') respond(200,['request'=>$state['request']]);
        if (!envelope($data) || count($data) !== 2) respond(400);
        $state['result'] = $data;
        $state['signedAt'] = $now;
        $state['purge'] = $now+7*86400;
        unset($state['request']);
        $write($state);
        respond(200);
    }
    if (!hash_equals($state['owner'],$hash)) respond(403);
    if ($action === 'signature-status') respond(200,['result'=>$state['result'] ?? null,'signedAt'=>$state['signedAt'] ?? null]);
    if ($action === 'signature-ack' && !isset($state['result'])) respond(409);
    if (in_array($action,['signature-ack','signature-revoke'],true)) {
        if (!unlink($file)) respond(503);
        respond(200);
    }
    respond(400);
}
