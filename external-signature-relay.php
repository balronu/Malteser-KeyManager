<?php
// Loaded by schluessel-signatur.php after request-size and token checks.
function external_signature($id, $action, $auth, $data) {
    umask(0077);
    $directory=privateRuntime('malteser-signatur-');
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
        $actor=requireNamedOperator('signatures',true);
        $owned=0;
        foreach (glob($directory.'/*.json')?:[] as $candidate) {
            $other=json_decode((string)@file_get_contents($candidate),true,12);
            if (($other['actor']??null)===$actor) $owned++;
        }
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
        $proof=[];
        if (isset($data['commitment'])) {
            if (!token($data['commitment'],64)||!in_array($data['role']??null,['person','giver','official'],true)||
                !is_string($data['reference']??null)||!preg_match('/^[a-zA-Z0-9._:-]{1,80}$/D',$data['reference'])) respond(400);
            $proof=['commitment'=>$data['commitment'],'role'=>$data['role'],'reference'=>$data['reference'],
                'requestDigest'=>hash('sha256',json_encode($data['request'],JSON_THROW_ON_ERROR))];
        }
        if ($owned >= 12 || $active >= 100) respond(429);
        $write(['actor'=>$actor,'owner'=>$hash,'recipient'=>$recipient,'expires'=>min($expires,$now+$hours*3600),'request'=>$data['request'],...$proof]);
        respond(201,['expires'=>min($expires,$now+$hours*3600)]);
    }
    if (!$valid) respond(410);
    if (in_array($action,['signature-open','signature-submit'],true)) {
        if (!hash_equals($state['recipient'],$hash)) respond(403);
        if (isset($state['result'])) respond(409);
        if ($state['expires'] <= $now) respond(410);
        if ($action === 'signature-open') respond(200,['request'=>$state['request'],'commitment'=>$state['commitment']??null]);
        if (isset($state['commitment'])) {
            if (!is_array($data)||!is_string($data['commitment']??null)||!hash_equals($state['commitment'],$data['commitment'])) respond(403);
            unset($data['commitment']);
        }
        if (!envelope($data) || count($data) !== 2) respond(400);
        if (isset($state['commitment'])) {
            $receiptId=hash('sha256',$id);
            $state['receipt']=serverState(static function(array &$private,string $dir,string $key)use($receiptId,$state,$data,$now){
                $receipt=['role'=>$state['role'],'reference'=>$state['reference'],'actor'=>$state['actor'],'at'=>$now,
                    'commitment'=>$state['commitment'],'requestDigest'=>$state['requestDigest'],'responseDigest'=>hash('sha256',json_encode($data,JSON_THROW_ON_ERROR))];
                $sealed=serverSeal(json_encode($receipt,JSON_THROW_ON_ERROR),$key,'km-signature-receipt-v1:'.$receiptId);
                return $receiptId.'.'.$sealed;
            });
        }
        $state['result'] = $data;
        $state['signedAt'] = $now;
        $state['purge'] = $now+7*86400;
        unset($state['request']);
        $write($state);
        respond(200);
    }
    if (!hash_equals($state['owner'],$hash)) respond(403);
    $actor=requireNamedOperator('signatures',false,$action!=='signature-status');
    if (isset($state['actor'])&&$actor!==$state['actor']) respond(403);
    if ($action === 'signature-status') respond(200,['result'=>$state['result'] ?? null,'signedAt'=>$state['signedAt'] ?? null,'receipt'=>$state['receipt']??null]);
    if ($action === 'signature-ack' && !isset($state['result'])) respond(409);
    if (in_array($action,['signature-ack','signature-revoke'],true)) {
        if (!unlink($file)) respond(503);
        respond(200);
    }
    respond(400);
}
