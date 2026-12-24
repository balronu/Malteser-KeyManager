<?php
declare(strict_types=1);

function canonicalBookingValue(mixed $value): mixed {
    if (!is_array($value)) return $value;
    if (!array_is_list($value)) ksort($value,SORT_STRING);
    return array_map('canonicalBookingValue',$value);
}

function bookingFingerprint(array $value): string {
    return hash('sha256',json_encode(canonicalBookingValue($value),JSON_THROW_ON_ERROR));
}

function matchingBookingStep(array $approved, string $step, array $parameters): bool {
    return isset($approved[$step]) && hash_equals($approved[$step],bookingFingerprint($parameters));
}

// A plan never authorizes a broader operation than the typed fields derived below.
function approvedBookingSteps(array $plan, string $org, string $transaction): array {
    if (($plan['version'] ?? null)!==1 || ($plan['organization'] ?? null)!==$org ||
        ($plan['transaction'] ?? null)!==$transaction || ($plan['mode'] ?? null)!=='production' ||
        !is_array($person=$plan['person'] ?? null) || !array_key_exists('id',$person) ||
        !in_array($person['type'] ?? null,[1,2],true) || !array_key_exists('old',$plan) || !array_key_exists('next',$plan))
        fail(400,'Ungültiger Buchungsplan.');
    $user=$person['id']===null?null:identifier($person['id']);
    $old=$plan['old'];$next=$plan['next'];$steps=[];
    foreach (['prior','desired'] as $field) {
        $list=$plan[$field]??null;
        if(!is_array($list)||!array_is_list($list)||count($list)>500)fail(400,'Ungültiger Gruppenplan.');
        foreach($list as $id)identifier($id);
        if(count(array_unique($list))!==count($list))fail(400,'Doppelte Gruppen-ID.');
    }
    if ($old!==null) {
        if (!is_array($old)||$user===null)fail(400,'Ungültige Rückgabe.');
        $steps['detach']=['userId'=>$user,'deviceId'=>identifier($old['id']??null)];
    }
    if ($next!==null) {
        if (!is_array($next)||!array_key_exists('id',$next))fail(400,'Ungültiges Medium.');
        $device=$next['id']===null?null:identifier($next['id']);
        $serial=$next['serial']??null;
        if (!is_string($serial)||!preg_match('/^[0-9A-F]{1,64}$/D',$serial))fail(400,'Ungültige Seriennummer im Buchungsplan.');
        $registration=$next['register']??null;
        if ($device===null) {
            if(!is_array($registration)||!in_array($registration['kind']??null,['generic','claim'],true))fail(400,'Registrierung fehlt.');
            $steps[$registration['kind']]=['name'=>nameValue($registration['name']??null,40),'uid'=>$serial];
        } elseif ($registration!==null) fail(400,'Registrierung widerspricht der Medien-ID.');
        $media=['deviceId'=>$device,'name'=>nameValue($next['name']??null)];
        if($user===null){
            $steps['create']=$media+['firstName'=>nameValue($person['firstName']??null),'lastName'=>nameValue($person['lastName']??null)];
            if (!empty($plan['automaticGroups'])&&$plan['desired'])$steps['create']['accessGroupIds']=$plan['desired'];
        } elseif (($next['assigned']??false)!==true) {
            $steps['assign']=$media+['userId'=>$user,'managed'=>$person['type']===2];
        }
    }
    if (!empty($plan['automaticGroups'])) {
        foreach(array_unique(array_merge($plan['prior'],$plan['desired'])) as $id)
            $steps['group-'.$id]=['groupId'=>$id,'userId'=>$user,'member'=>in_array($id,$plan['desired'],true)];
    }
    return $steps;
}

function validateSignatureProof(mixed $value,string $transaction,string $actor): array {
    $digest=static fn(mixed $candidate): bool=>is_string($candidate)&&preg_match('/^[a-f0-9]{64}$/D',$candidate)===1;
    if (!is_array($value)||!$digest($value['recordDigest']??null)||!is_array($signatures=$value['signatures']??null)||
        !array_is_list($signatures)||count($signatures)<1||count($signatures)>3) fail(400,'Technischer Unterschriftsnachweis fehlt.');
    $roles=[];
    $receipts=[];
    foreach ($signatures as $entry) {
        $role=$entry['role']??null;
        if(!is_array($entry)||!in_array($role,['person','giver','official'],true)||isset($roles[$role])||!$digest($entry['digest']??null)) {
            fail(400,'Eine Unterschriftsrolle ist ungültig oder mehrfach vorhanden.');
        }
        $normalized=['digest'=>$entry['digest'],'source'=>'client'];
        if (isset($entry['receipt'])) {
            if (!is_string($entry['receipt'])||strlen($entry['receipt'])>4096||
                !preg_match('/^([a-f0-9]{64})\.([A-Za-z0-9+\/=]+)$/D',$entry['receipt'],$match)||isset($receipts[$match[1]])) fail(400,'Ungültiger Relay-Nachweis.');
            $key=serverRead(serverFile(serverDirectory(),'master.key'),32);
            $observed=json_decode(serverUnseal($match[2],$key,'km-signature-receipt-v1:'.$match[1],400),true,20);
            if (($observed['role']??null)!==$role || ($observed['reference']??null)!==$transaction || ($observed['actor']??null)!==$actor) {
                fail(403,'Relay-Nachweis passt nicht zur Buchung.');
            }
            $receipts[$match[1]]=true;
            $normalized=['digest'=>$entry['digest'],'source'=>'relay','job'=>$match[1],'observation'=>$observed];
        }
        $roles[$role]=$normalized;
    }
    if (!isset($roles['person'])) fail(400,'Der Nachweis für die verpflichtende Unterschriftsrolle fehlt.');
    return ['recordDigest'=>$value['recordDigest'],'roles'=>$roles];
}
