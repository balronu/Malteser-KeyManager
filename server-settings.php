<?php
declare(strict_types=1);

function respond(int $status,array $body): never {
    http_response_code($status);
    echo json_encode($body,JSON_INVALID_UTF8_SUBSTITUTE|JSON_THROW_ON_ERROR);
    exit;
}
ini_set('display_errors','0');
ini_set('zend.exception_ignore_args','1');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
require_once __DIR__.'/server-auth.php';
set_exception_handler(static fn(Throwable $e)=>serverError(503,'Die geschützte Serverfunktion ist momentan nicht verfügbar.'));
serverTransport();
require_once __DIR__.'/update-gate.php';
updatePermit();
if (($_SERVER['REQUEST_METHOD']??'')!=='POST' ||
    strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json') {
    serverError(415,'Eine JSON-Anfrage ist erforderlich.');
}
$raw=file_get_contents('php://input',false,null,0,24*1024*1024+1);
if ($raw===false||strlen($raw)>24*1024*1024) serverError(413,'Die Anfrage ist zu groß.');
$data=json_decode($raw,true,64);
unset($raw);
if (!is_array($data)||!is_string($action=$data['action']??null)) serverError(400,'Ungültige Anfrage.');

function serverSetupHash(): ?string {
    $formats=[
        'KeyManager-Freigabe.txt'=>'~^KM-SETUP:([a-f0-9]{64})\r?\n?$~D',
        'setup-authorization.php'=>'~^<\?php /\* KM-SETUP:([a-f0-9]{64}) \*/\s*$~D',
    ];
    foreach ($formats as $name=>$format) {
        $file=__DIR__.'/'.$name;
        if (is_link($file)) return null;
        if (!is_file($file)) continue;
        $raw=@file_get_contents($file,false,null,0,128);
        return is_string($raw)&&preg_match($format,$raw,$match)?$match[1]:null;
    }
    return null;
}

function serverJsonTree(mixed $value,int $depth=0): bool {
    if ($depth>24) return false;
    if (is_string($value)) return strlen($value)<=1500000;
    if (!is_array($value)) return is_null($value)||is_scalar($value);
    if (count($value)>1000) return false;
    foreach ($value as $key=>$part) {
        if (is_string($key)&&(strlen($key)>300||in_array($key,['__proto__','prototype','constructor','apiKey','passwordHash'],true))) return false;
        if (!serverJsonTree($part,$depth+1)) return false;
    }
    return true;
}

function serverShared(mixed $value): array {
    if (!is_array($value)||array_diff(array_keys($value),['active','profiles','bindings'])||
        !is_string($value['active']??null)||!is_array($profiles=$value['profiles']??null)||!array_is_list($profiles)||
        count($profiles)<1||count($profiles)>30||!serverJsonTree($value)) serverError(400,'Ungültige gemeinsame Einstellungen.');
    $ids=[];
    foreach ($profiles as $profile) {
        if (!is_array($profile)||!is_string($profile['id']??null)||!is_string($profile['name']??null)||
            !is_array($profile['types']??null)||!is_array($profile['operations']??null)) serverError(400,'Ein Gliederungsprofil ist ungültig.');
        $ids[]=$profile['id'];
    }
    if (count(array_unique($ids))!==count($ids)||!in_array($value['active'],$ids,true)) serverError(400,'Gliederungszuordnung ist ungültig.');
    if (isset($value['bindings'])) {
        if (!is_array($value['bindings'])) serverError(400,'Schnittstellen-Zuordnungen sind ungültig.');
        foreach($value['bindings'] as $branch=>$entry) {
            if (!is_string($branch)||!is_array($entry)||!is_array($entry['bindings']??null)||
                array_diff(array_keys($entry),['bindings'])) serverError(400,'Schnittstellen-Zuordnungen sind ungültig.');
            foreach($entry['bindings'] as $type=>$provider) {
                if(!is_string($type)||!in_array($provider,['','kleverkey'],true)) serverError(400,'Ungültige Schnittstelle.');
            }
        }
    }
    if (strlen(json_encode($value,JSON_THROW_ON_ERROR))>5*1024*1024) serverError(413,'Die Einstellungen sind zu groß.');
    return $value;
}

function serverPersonal(mixed $value): array {
    if (!is_array($value)||!serverJsonTree($value)||
        array_diff(array_keys($value),['name','dept','mail','keep','carry','series','idleMinutes','terminalMinutes','linkHours','fileName','autoWorkspace','autoKleverKey','reuseLoginPassword','activeProfile'])||
        strlen(json_encode($value,JSON_THROW_ON_ERROR))>8192) serverError(400,'Ungültige persönliche Einstellungen.');
    foreach (['name','dept','mail','fileName','activeProfile'] as $name) {
        if (isset($value[$name]) && (!is_string($value[$name])||strlen($value[$name])>1200)) serverError(400,'Ungültige persönliche Angabe.');
    }
    if (isset($value['idleMinutes'])&&!in_array($value['idleMinutes'],[5,15,30,60,120],true)) serverError(400,'Ungültige Inaktivitätsdauer.');
    if (isset($value['terminalMinutes'])&&!in_array($value['terminalMinutes'],[0,5,15,30,60,120],true)) serverError(400,'Ungültige Terminaldauer.');
    if (isset($value['linkHours'])&&!in_array($value['linkHours'],[24,48,72],true)) serverError(400,'Ungültige Linkdauer.');
    foreach (['keep','carry','autoWorkspace','autoKleverKey','reuseLoginPassword'] as $flag) if (isset($value[$flag])&&!is_bool($value[$flag])) serverError(400,'Ungültige persönliche Angabe.');
    if (isset($value['series'])) {
        if(!is_array($value['series'])) serverError(400,'Ungültige Serienausgabe.');
        foreach($value['series'] as $flag) if(!is_bool($flag)) serverError(400,'Ungültige Serienausgabe.');
    }
    return $value;
}

function publicSettings(array $state,array $actor): array {
    $account=$state['accounts'][$actor['name']];
    $shared=$state['shared'];
    if ($shared!==null) {
        foreach ($shared['profiles'] as &$profile) $profile['templates']=(object)($profile['templates']??[]);
        unset($profile);
        $bindings=$shared['bindings']??[];
        foreach ($bindings as &$profileBindings) $profileBindings['bindings']=(object)($profileBindings['bindings']??[]);
        unset($profileBindings);
        $shared['bindings']=(object)$bindings;
    }
    return ['user'=>$actor['name'],'role'=>$actor['role'],'shared'=>$shared,'revision'=>$state['revision'],
        'personal'=>$account['personal'],'personalRevision'=>$account['revision'],'organization'=>$state['api']['organization']??null,
        'expires'=>min($actor['session']['absolute'],$actor['session']['expires'])];
}

function setupOrLogin(string $action,array $data): array {
    $name=serverAccount(strtolower(is_string($data['user']??null)?$data['user']:''));
    $password=serverPassword($data['password']??null,$action==='setup');
    $result=serverState(static function(array &$state,string $directory,string $key)use($action,$data,$name,$password){
        $address=hash('sha256',$_SERVER['REMOTE_ADDR']??'');
        if (!serverRate($state,'login-global',100,60) || !serverRate($state,'login-ip:'.$address,20,900) ||
            !serverRate($state,'login-name:'.$name,10,900)) return ['status'=>429];
        if ($action==='setup') {
            if ($state['accounts']) return ['status'=>409];
            $hash=serverSetupHash();
            if ($hash===null || !is_string($code=$data['code']??null)||!preg_match('/^[a-f0-9]{64}$/D',$code)||
                !hash_equals($hash,hash('sha256',$code))) return ['status'=>403];
            $personal=serverPersonal($data['personal']??[]);
            $shared=isset($data['shared'])?serverShared($data['shared']):null;
            $state['accounts'][$name]=['passwordHash'=>serverPasswordHash($password),'role'=>'admin','enabled'=>true,
                'version'=>1,'personal'=>$personal,'revision'=>1];
            $state['shared']=$shared;
            $state['revision']=$shared===null?0:1;
            // Keep the consumed proof outside importable configuration backups.
            $state['setupCompleted']=true;
            serverAuditEvent($state,$directory,$key,$name,'setup','ok');
        } else {
            $account=$state['accounts'][$name]??null;
            if (!isset($state['dummyHash'])) $state['dummyHash']=serverPasswordHash(bin2hex(random_bytes(32)));
            $matches=serverPasswordMatches($password,$account['passwordHash']??$state['dummyHash']);
            if (!$matches||!($account['enabled']??false)) {
                if ($state['accounts']) serverAuditEvent($state,$directory,$key,'','login','denied');
                return ['status'=>401];
            }
            serverAuditEvent($state,$directory,$key,$name,'login','ok');
        }
        $old=serverSession($state);
        if ($old) unset($state['sessions'][$old['token']]);
        $now=time();
        $state['sessions']=array_filter($state['sessions'],static fn($session)=>min($session['absolute'],$session['expires'])>$now);
        if(count($state['sessions'])>=500) return ['status'=>429];
        $issued=bin2hex(random_bytes(32));
        $idle=$state['accounts'][$name]['personal']['idleMinutes']??15;
        $session=['account'=>$name,'version'=>$state['accounts'][$name]['version'],'expires'=>$now+60*$idle,'absolute'=>$now+28800];
        $state['sessions'][hash('sha256',$issued)]=$session;
        return ['status'=>200,'cookie'=>$issued,'settings'=>publicSettings($state,[
            'name'=>$name,'role'=>$state['accounts'][$name]['role'],'session'=>$session
        ])];
    });
    if ($result['status']!==200) serverError($result['status'],match($result['status']){
        409=>'Die Einrichtung wurde bereits abgeschlossen.',429=>'Zu viele Anfragen. Bitte später erneut versuchen.',
        403=>'Die Freigabedatei fehlt oder passt nicht zu diesem Fenster. Bitte hier herunterladen und in den Anwendungsordner hochladen.',default=>'Anmeldung fehlgeschlagen.'
    });
    if ($action==='setup') {
        @unlink(__DIR__.'/KeyManager-Freigabe.txt');
        @unlink(__DIR__.'/setup-authorization.php');
    }
    serverCookie($result['cookie']);
    return $result['settings'];
}

if ($action==='setup'||$action==='login') respond(200,setupOrLogin($action,$data));
if ($action==='status') respond(200,serverStateRead(static function(array &$state):array {
    $actor=serverSession($state);
    return ['configured'=>(bool)$state['accounts'],'proofReady'=>!$state['accounts']&&serverSetupHash()!==null,'setupProofFormat'=>2,
        'settings'=>$actor?publicSettings($state,$actor):null];
}));
$result=serverState(static function(array &$state,string $directory,string $key)use($action,$data):array {
    $actor=serverRequire($state,['admin','manager','reader'],$action!=='logout');
    $name=$actor['name'];
    $audit=static function(string $kind,array $objects=[])use(&$state,$directory,$key,$name) {
        serverAuditEvent($state,$directory,$key,$name,$kind,'ok',$objects);
    };
    if ($action==='logout') {
        $audit('logout');
        unset($state['sessions'][$actor['token']]);
        serverCookie('',time()-3600);
        return [];
    }
    if ($action==='password') {
        serverEnsurePassword($state,$actor,$data['confirmPassword']??null);
        $state['accounts'][$name]['passwordHash']=serverPasswordHash(serverPassword($data['password']??null,true));
        $state['accounts'][$name]['version']++;
        $audit('password');
        serverCookie('',time()-3600);
        return [];
    }
    if ($action==='settings') return publicSettings($state,$actor);
    if ($action==='save') {
        if (isset($data['shared'])) {
            if ($actor['role']!=='admin') serverError(403,'Nur Administratoren dürfen gemeinsame Einstellungen speichern.');
            if (($data['revision']??null)!==$state['revision']) serverError(409,'Gemeinsame Einstellungen wurden inzwischen geändert. Bitte neu laden.');
            $shared=serverShared($data['shared']);
        }
        $account=&$state['accounts'][$name];
        if (isset($data['personal'])) {
            if (($data['personalRevision']??null)!==$account['revision']) serverError(409,'Persönliche Einstellungen wurden inzwischen geändert. Bitte neu laden.');
            $personal=serverPersonal($data['personal']);
        }
        if (isset($shared) && $shared!==$state['shared']) {
            $audit('shared-settings');
            $state['shared']=$shared;
            $state['revision']++;
        }
        if (isset($personal) && $personal!==$account['personal']) {
            $account['personal']=$personal;
            $account['revision']++;
        }
        return publicSettings($state,$actor);
    }
    if ($actor['role']!=='admin') serverError(403,'Diese Funktion erfordert ein Administratorkonto.');
    if ($action==='admin') {
        return ['accounts'=>array_map(static fn($v)=>['role'=>$v['role'],'enabled'=>$v['enabled']],$state['accounts']),
            'retention'=>$state['retention'],'organization'=>$state['api']['organization']??null];
    }
    if ($action==='audit') {
        $month=$data['month']??'';
        if (!is_string($month)||!preg_match('/^[0-9]{4}-(0[1-9]|1[0-2])$/D',$month)) serverError(400,'Ungültiger Protokollmonat.');
        return ['entries'=>auditRows($state,$directory,$key,$month)];
    }
    serverEnsurePassword($state,$actor,$data['confirmPassword']??null);
    if ($action==='account') {
        $target=serverAccount($data['user']??null);
        $accounts=$state['accounts'];
        if (($data['delete']??false)===true) unset($accounts[$target]);
        else {
            $role=$data['role']??null;
            $enabled=$data['enabled']??null;
            if(!in_array($role,['admin','manager','reader'],true)||!is_bool($enabled)) serverError(400,'Ungültige Rolle oder Kontoeinstellung.');
            $entry=$accounts[$target]??['personal'=>[],'revision'=>0,'version'=>0];
            if (!isset($entry['passwordHash']) || ($data['password']??'')!=='') {
                $entry['passwordHash']=serverPasswordHash(serverPassword($data['password']??null,true));
            }
            $accounts[$target]=array_replace($entry,['role'=>$role,'enabled'=>$enabled,'version'=>$entry['version']+1]);
        }
        if (count($accounts)>250||!array_filter($accounts,static fn($account)=>$account['enabled']&&$account['role']==='admin')) {
            serverError(409,'Mindestens ein aktiver Administrator muss erhalten bleiben.');
        }
        $audit('account',['user'=>$target]);
        $state['accounts']=$accounts;
        return [];
    }
    if ($action==='removeEvidence') {
        $transaction=$data['transaction']??null;
        $organization=$data['organization']??null;
        if(!is_string($transaction)||!preg_match('/^KM-[0-9]{8}-[A-F0-9]{16,24}$/D',$transaction)||
            !is_string($organization)||!preg_match('/^[1-9][0-9]{0,9}$/D',$organization)) serverError(400,'Organisation und Vorgangsnummer prüfen.');
        $file=evidenceFile($organization,$transaction);
        if (is_file($file)&&!@unlink($file)) serverError(503,'Nachweis konnte nicht gelöscht werden.');
        $audit('signature-evidence-deletion',['transaction'=>$transaction,'organization'=>$organization]);
        return [];
    }
    if ($action==='retention') {
        $months=$data['months']??null;
        if(!is_int($months)||$months<1||$months>60) serverError(400,'Aufbewahrung zwischen einem und 60 Monaten wählen.');
        $state['retention']=$months;
        $audit('audit-retention');
        return [];
    }
    if ($action==='api') {
        $organization=$data['organization']??null;
        $secret=$data['apiKey']??null;
        if (($data['remove']??false)!==true && (!is_string($organization)||!preg_match('/^[1-9][0-9]{0,9}$/D',$organization)||
            (int)$organization>2147483647||!is_string($secret)||!preg_match('/^[!-~]{8,512}$/D',$secret))) {
            serverError(400,'KleverKey-Organisation oder Zugangsdaten sind ungültig.');
        }
        $state['api']=($data['remove']??false)===true?null:['organization'=>$organization,'key'=>$secret];
        $audit('api-configuration');
        return ['organization'=>$state['api']['organization']??null];
    }
    if ($action==='backup'||$action==='restore') {
        $pass=serverPassword($data['backupPassword']??null,true);
        $context='km-server-backup-v1';
        if ($action==='backup') {
            $salt=random_bytes(16);
            $backupKey=hash_pbkdf2('sha256',$pass,$salt,600000,32,true);
            $portable=array_intersect_key($state,array_flip(['version','accounts','shared','api','retention']));
            $audit('backup');
            return ['format'=>$context,'salt'=>bin2hex($salt),'data'=>serverSeal(json_encode($portable,JSON_THROW_ON_ERROR),$backupKey,$context)];
        }
        $backup=$data['backup']??null;
        if (!is_array($backup)||($backup['format']??null)!==$context||!is_string($salt=$backup['salt']??null)||
            !preg_match('/^[a-f0-9]{32}$/D',$salt)||!is_string($sealed=$backup['data']??null)) serverError(400,'Ungültige Sicherung.');
        $backupKey=hash_pbkdf2('sha256',$pass,hex2bin($salt),600000,32,true);
        $portable=json_decode(serverUnseal($sealed,$backupKey,$context,400),true,64);
        if (($portable['version']??null)!==1||!is_array($accounts=$portable['accounts']??null)||count($accounts)>250||
            !is_int($portable['retention']??null)||$portable['retention']<1||$portable['retention']>60) serverError(400,'Ungültige Sicherung.');
        foreach ($accounts as $account=>$value) {
            serverAccount($account);
            if (!is_array($value)||!in_array($value['role']??null,['admin','manager','reader'],true)||!is_bool($value['enabled']??null)||
                !is_int($value['version']??null)||!is_int($value['revision']??null)||!is_string($value['passwordHash']??null)||
                !password_get_info(preg_replace('/^km-bcrypt:/','',$value['passwordHash']))['algo']) serverError(400,'Ungültiges Benutzerkonto in Sicherung.');
            serverPersonal($value['personal']??null);
        }
        if (!array_filter($accounts,static fn($account)=>$account['enabled']&&$account['role']==='admin')) serverError(400,'Die Sicherung enthält keinen aktiven Administrator.');
        $api=$portable['api']??null;
        if ($api!==null&&(!is_array($api)||!is_string($api['organization']??null)||!preg_match('/^[1-9][0-9]{0,9}$/D',$api['organization'])||
            (int)$api['organization']>2147483647||!is_string($api['key']??null)||!preg_match('/^[!-~]{8,512}$/D',$api['key']))) serverError(400,'Ungültige Schnittstellendaten in der Sicherung.');
        $state['shared']=isset($portable['shared'])?serverShared($portable['shared']):null;
        $state['revision']++;
        $state['api']=$api;
        $state['retention']=$portable['retention'];
        $state['accounts']=$accounts;
        $state['sessions']=[];
        $audit('restore');
        serverCookie('',time()-3600);
        return [];
    }
    serverError(400,'Unbekannte Serverfunktion.');
});
respond(200,$result);
