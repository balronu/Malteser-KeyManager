<?php
declare(strict_types=1);

function fail(int $code,string $message,?int $upstream=null): never {throw new RuntimeException($message,$upstream??$code);}
function fields(array $input,array $keys): void {verify(array_keys($input)===$keys,'Felder');}
function identifier(mixed $id): int {verify(is_int($id) && $id>0,'ID');return $id;}
function journalState(mixed $file,string $state): void {$GLOBALS['journal']=$state;}
function verify(bool $condition,string $message): void {if (!$condition) throw new RuntimeException($message);}
require __DIR__.'/../kleverkey-groups.php';

// Run the production transport against a local cURL double with no network capability.
if (extension_loaded('curl')) throw new RuntimeException('Mit PHP -n ohne cURL ausführen.');
foreach (['CUSTOMREQUEST','FOLLOWLOCATION','PROTOCOLS','CONNECTTIMEOUT','TIMEOUT','SSL_VERIFYPEER','SSL_VERIFYHOST','VERBOSE',
    'PROXY','WRITEFUNCTION','POSTFIELDS','HTTPHEADER'] as $name) define('CURLOPT_'.$name,$name);
define('CURLPROTO_HTTPS',2);
define('CURLINFO_RESPONSE_CODE',200);
define('CURLE_OPERATION_TIMEDOUT',28);
function curl_init(string $url): object {return (object)['url'=>$url,'status'=>200];}
function curl_setopt_array(object $handle,array $options): void {$handle->options=$options;}
function curl_getinfo(object $handle,int $type): int {return $handle->status;}
function curl_errno(object $handle): int {return 28;}
function curl_close(object $handle): void {}
function curl_exec(object $handle): bool {
    global $fixtures,$calls,$scenario;
    $options=$handle->options;
    $method=$options[CURLOPT_CUSTOMREQUEST];
    $groupId=(int)basename($handle->url);
    $group=&$fixtures[$groupId];
    $call=[$method,$groupId,$options[CURLOPT_HTTPHEADER],$options[CURLOPT_POSTFIELDS]??null];
    $calls[]=$call;
    if ($method==='GET') {
        $options[CURLOPT_WRITEFUNCTION]($handle,json_encode($group,JSON_THROW_ON_ERROR));
        return true;
    }
    verify($method==='PATCH','Es darf kein PUT geben.');
    verify(in_array('Content-Type: application/json-patch+json',$call[2],true),'PATCH-Content-Type');
    $patch=json_decode($call[3],true,512,JSON_THROW_ON_ERROR);
    verify(count($patch)===1 && array_keys($patch[0])===['op','path','value'] &&
        in_array($patch[0]['op'],['Add','Remove'],true) && $patch[0]['path']==='/userId' && $patch[0]['value']==='24','PATCH-Typen und Nutzlast');
    if ($scenario==='reject') {$handle->status=400;return true;}
    if ($scenario==='no-effect') return true;
    if ($patch[0]['op']==='Add') $group['users'][]=['id'=>24];
    else $group['users']=array_values(array_filter($group['users'],static fn($member)=>$member['id']!==24));
    if ($scenario==='parallel') $group['users'][]=['id'=>92];
    if ($scenario==='policy-changed') $group['locks'][]=['id'=>93];
    return $scenario!=='timeout-after-apply';
}
$source=file_get_contents(__DIR__.'/../kleverkey.php');
$begin=strpos($source,'function requestKleverKey(');
$end=strpos($source,'function requireWriteOrigin(',$begin);
eval(substr($source,$begin,$end-$begin));

$original=['id'=>8,'name'=>'Testgruppe','permissionType'=>1,'users'=>[['id'=>12],['id'=>18]],
    'locks'=>[['id'=>80],['id'=>81]],'permissionOptions'=>['areAllActivationModesAllowed'=>false,'isRemoteActivationAllowed'=>true]];
$booking=static fn(bool $member,int $groupId=8)=>changeGroup('/synthetic','test',['groupId'=>$groupId,'userId'=>24,'member'=>$member]);
$reset=static function(string $variant='') use ($original): void {
    $GLOBALS['fixtures']=[8=>$original,9=>array_replace($original,['id'=>9])];
    $GLOBALS['calls']=[];$GLOBALS['scenario']=$variant;
    $GLOBALS['creationJournal']='test';$GLOBALS['journal']='attempted';$GLOBALS['checkingGroup']=false;
};
$methods=static fn()=>array_column($GLOBALS['calls'],0);
$expect=static function(int $code,callable $call): void {
    try {$call();} catch (RuntimeException $error) {if ($error->getCode()===$code)return;throw $error;}
    throw new RuntimeException("Erwarteter HTTP-Fehler $code fehlt.");
};

$reset();
foreach ([true,false] as $adding) {
    $response=$booking($adding);
    verify(array_column($response['users'],'id')===($adding?[12,18,24]:[12,18]),'Mitglieder');
    verify($response['locks']===$original['locks'] && $response['permissionOptions']===$original['permissionOptions'],'Gruppeneinstellungen');
}
verify($methods()===['GET','PATCH','GET','GET','PATCH','GET'],'Reihenfolge für Add und Remove');
$reset();$booking(true);$calls=[];$booking(true);$booking(false);$calls=[];$booking(false);
verify($methods()===['GET'],'Keine redundante Entfernung');
$reset();$booking(true);$calls=[];$booking(true);
verify($methods()===['GET'],'Keine redundante Zuweisung');
$reset('parallel');$booking(true);$booking(true,9);
verify(array_column($fixtures[8]['users'],'id')===[12,18,24,92] && array_column($fixtures[9]['users'],'id')===[12,18,24,92],'Parallele Mitglieder und mehrere Gruppen');
$reset();$fixtures[8]['permissionType']=2;$fixtures[8]['permissionTimeProfile']=['weeklyItems'=>[['dayOfWeek'=>1]]];
$expect(412,fn()=>$booking(true));verify($methods()===['GET'],'Zeitprofil bleibt unangetastet');
$fixtures[8]['users'][]=['id'=>24];$calls=[];$booking(true);verify($methods()===['GET'],'Zeitprofil ohne Änderung');
$reset('reject');$expect(400,fn()=>$booking(true));verify($methods()===['GET','PATCH'],'API-Ablehnung ohne Rückfall');
$reset('timeout-after-apply');$expect(502,fn()=>$booking(true));$calls=[];$booking(true);
verify($methods()===['GET'],'Wiederaufnahme nach Verbindungsabbruch ohne wiederholten PATCH');
foreach (['policy-changed','no-effect'] as $variant) {
    $reset($variant);$expect(412,fn()=>$booking(true));
    verify($journal==='manual' && $methods()===['GET','PATCH','GET'],'Kontrollabruf und manuelle Prüfung');
}
echo "9 KleverKey-PHP-Prüffälle bestanden\n";
