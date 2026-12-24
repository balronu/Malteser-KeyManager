<?php
declare(strict_types=1);
require_once __DIR__.'/server-store.php';

function serverTransport(): void {
    $host=preg_replace('/:443$/D','',strtolower($_SERVER['HTTP_HOST']??''));
    if (empty($_SERVER['HTTPS']) || strtolower((string)$_SERVER['HTTPS'])==='off' ||
        !preg_match('/^[a-z0-9.\[\]:-]+$/D',$host) ||
        ($_SERVER['HTTP_ORIGIN']??'')!=='https://'.$host ||
        ($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin')!=='same-origin') {
        serverError(403,'Bitte öffne den KeyManager direkt über seine HTTPS-Adresse und versuche es erneut.');
    }
    // Transport identifiers change only when the request contract changes.
    if (!in_array($_SERVER['HTTP_X_KEYMANAGER_PROTOCOL']??'',['5.0.5','5.0.4'],true)) {
        serverError(403,'Browser und Server verwenden verschiedene KeyManager-Stände. Bitte aktualisiere die Web-App und prüfe das vollständige Hochladen des Installationspakets.');
    }
}

function serverCookie(string $value,int $expires=0): void {
    setcookie('__Secure-KMOperator',$value,[
        'path'=>rtrim(dirname($_SERVER['SCRIPT_NAME']??'/'),'/').'/','expires'=>$expires,
        'secure'=>true,'httponly'=>true,'samesite'=>'Strict'
    ]);
}

function serverPassword(mixed $value,bool $new=false): string {
    if(!is_string($value)||strlen($value)>1024||str_contains($value,"\0")||
        ($new && preg_match('/^.{12,}$/usD',$value)!==1)) serverError(400,'Das Passwort muss mindestens zwölf Zeichen haben.');
    return $value;
}

function serverPasswordHash(string $value): string {
    if (defined('PASSWORD_ARGON2ID')) return password_hash($value,PASSWORD_ARGON2ID,['memory_cost'=>19456,'time_cost'=>2,'threads'=>1]);
    // bcrypt has a 72 byte input limit. Encode a tagged digest for the documented fallback.
    return 'km-bcrypt:'.password_hash(base64_encode(hash('sha384',$value,true)),PASSWORD_BCRYPT);
}

function serverPasswordMatches(string $value,string $hash): bool {
    if (str_starts_with($hash,'km-bcrypt:')) return password_verify(base64_encode(hash('sha384',$value,true)),substr($hash,10));
    return password_verify($value,$hash);
}

function serverAccount(mixed $value): string {
    if (!is_string($value)||!preg_match('/^[a-z][a-z0-9._-]{0,47}$/D',$value)) serverError(400,'Ungültiger Benutzername.');
    return $value;
}

function serverRate(array &$state,string $slot,int $limit,int $window): bool {
    $now=time();
    $state['rates']=array_filter($state['rates'],static fn($entry)=>$entry[0]>$now);
    if (!isset($state['rates'][$slot])&&count($state['rates'])>=4096) return false;
    $entry=$state['rates'][$slot]??[$now+$window,0];
    if ($entry[1]>=$limit) return false;
    $entry[1]++;
    $state['rates'][$slot]=$entry;
    return true;
}

function serverSession(array &$state): ?array {
    $raw=$_COOKIE['__Secure-KMOperator']??'';
    if (!is_string($raw)||!preg_match('/^[a-f0-9]{64}$/D',$raw)) return null;
    $token=hash('sha256',$raw);
    $session=$state['sessions'][$token]??null;
    $account=$state['accounts'][$session['account']??'']??null;
    if (!$session || !$account || !$account['enabled'] || $session['version']!==$account['version'] ||
        min($session['absolute'],$session['expires'])<=time()) {
        unset($state['sessions'][$token]);
        return null;
    }
    return ['name'=>$session['account'],'role'=>$account['role'],'token'=>$token,'session'=>$session];
}

function serverRequire(array &$state,array $roles,bool $touch=true): array {
    $actor=serverSession($state);
    if (!$actor || !in_array($actor['role'],$roles,true)) serverError($actor?403:401,'Bitte mit passender Berechtigung anmelden.');
    if ($touch) {
        $idle=$state['accounts'][$actor['name']]['personal']['idleMinutes']??15;
        $state['sessions'][$actor['token']]['expires']=time()+60*$idle;
    }
    return $actor;
}

function serverEnsurePassword(array $state,array $actor,mixed $raw): void {
    if (!serverPasswordMatches(serverPassword($raw),$state['accounts'][$actor['name']]['passwordHash'])) {
        serverError(403,'Die Passwortbestätigung ist fehlgeschlagen.');
    }
}

function serverAuditPublic(string $actor,string $action,string $outcome,array $objects=[]): void {
    serverState(static function(array &$state,string $dir,string $key)use($actor,$action,$outcome,$objects){
        serverAuditEvent($state,$dir,$key,$actor,$action,$outcome,$objects);
    });
}
