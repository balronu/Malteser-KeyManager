<?php
declare(strict_types=1);

function operatorFail(int $status): never {
    respond($status,['error'=>match($status){
        401,403=>'Eine persönliche Betreiberanmeldung mit passender Berechtigung ist erforderlich.',
        429=>'Zu viele Anfragen. Bitte später erneut versuchen.',
        default=>'Der geschützte Betreiberzugang ist nicht eingerichtet oder nicht verfügbar.',
    }]);
}

function privateRuntime(string $prefix, bool $legacyTerminal=false): string {
    $base=realpath(sys_get_temp_dir());
    $root=realpath($_SERVER['DOCUMENT_ROOT']??'')?:__DIR__;
    if ($base===false || $base===$root || str_starts_with($base,$root.'/') ||
        $base===__DIR__ || str_starts_with($base,__DIR__.'/')) operatorFail(503);
    $path=$base.'/'.$prefix.hash('sha256',$legacyTerminal?__DIR__.'/schluessel-signatur.php':__DIR__);
    $probe=@tempnam($base,'km-owner-');
    if($probe===false)operatorFail(503);
    $owner=fileowner($probe);@unlink($probe);
    if(!is_dir($path))@mkdir($path,0700);
    clearstatcache(true,$path);
    if($owner===false||is_link($path)||!is_dir($path)||fileowner($path)!==$owner||
        (fileperms($path)&0077)!==0||!is_writable($path))operatorFail(503);
    return $path;
}

require_once __DIR__.'/server-auth.php';

function requireNamedOperator(string $role,bool $creation=false,bool $touch=true): string {
    serverTransport();
    return serverState(static function(array &$state)use($role,$creation,$touch){
        $actor=serverRequire($state,$role==='user-admin'?['admin']:['admin','manager'],$touch);
        if ($creation&&!serverRate($state,'create:'.$role.':'.$actor['name'],20,3600)) operatorFail(429);
        return $actor['name'];
    });
}

function requireRelayTransport(): void {
    if (empty($_SERVER['HTTPS']) || strtolower((string)$_SERVER['HTTPS'])==='off') operatorFail(403);
    $origin=$_SERVER['HTTP_ORIGIN']??null;
    $host=strtolower($_SERVER['HTTP_HOST']??'');
    if (($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin')!=='same-origin' ||
        ($origin!==null && $origin!=='https://'.preg_replace('/:443$/D','',$host)))operatorFail(403);
}
