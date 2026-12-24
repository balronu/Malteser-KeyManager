<?php
declare(strict_types=1);

function serverError(int $status, string $message): never {
    respond($status,['error'=>$message]);
}

function serverStorageError(string $issue, string $message): never {
    respond(503,['error'=>$message,'storageIssue'=>$issue]);
}

function serverPathWithin(string $path,string $directory): bool {
    return $path===$directory||str_starts_with($path,rtrim($directory,'/').'/');
}

function serverConfiguredDirectory(): ?string {
    $env=getenv('KM_PRIVATE_DIR');
    if ($env!==false&&$env!=='') return $env;
    $file=__DIR__.'/storage-location.php';
    if (!is_link($file)&&!file_exists($file)) return null;
    $raw=!is_link($file)&&is_file($file)?@file_get_contents($file,false,null,0,8193):false;
    if (!is_string($raw)||strlen($raw)>8192||
        !preg_match('~^<\?php /\* KM-PRIVATE-DIR:([A-Za-z0-9+/=]+) \*/\r?\n?$~D',$raw,$match)||
        ($path=base64_decode($match[1],true))===false||base64_encode($path)!==$match[1]) {
        serverStorageError('configuration','Die Datei storage-location.php ist ungültig. Bitte neu herunterladen und ersetzen.');
    }
    return $path;
}

function serverPublicDirectory(string $root): string {
    if (preg_match('~^(/home/users/[^/]+/www)(?:/|$)~D',$root,$match)) return $match[1];
    if (preg_match('~^(.+?/(?:public_html|httpdocs|htdocs))(?:/|$)~D',$root,$match)) return $match[1];
    return $root;
}

function serverAutomaticDirectory(string $root,string $public): string {
    $name='/.keymanager-'.substr(hash('sha256',__DIR__),0,24);
    $legacyParent=dirname($root);
    $legacy=rtrim($legacyParent,'/').$name;
    $parent=dirname($public);
    $standard=rtrim($parent,'/').$name;
    if ($legacy!==$standard) {
        if (@file_exists($legacy)||@is_link($legacy)) {
            serverStorageError('configuration','Ein bisheriger Datenordner liegt im öffentlichen Bereich. Bitte unter „Erweiterte Einrichtung“ klären, wie die vorhandenen Daten sicher übernommen werden.');
        }
        if (!@is_dir($standard)&&@realpath($legacyParent)!==$legacyParent) {
            serverStorageError('access','Der bisherige Speicherort kann nicht geprüft werden. Einen vorhandenen Datenbestand bitte über die erweiterte Einrichtung übernehmen.');
        }
    }
    if (!preg_match('~^/home/users/[^/]+/www$~D',$public)) return $standard;
    $files=$parent.'/files';
    $private=$files.$name;
    if (@file_exists($standard)||@is_link($standard)) {
        if (@file_exists($private)||@is_link($private)) {
            serverStorageError('configuration','Zwei mögliche Datenordner gefunden. Bitte den bisherigen Ordner unter „Erweiterte Einrichtung“ festlegen.');
        }
        return $standard;
    }
    if (@file_exists($private)||@is_link($private)) return $private;
    // Use KeyHelp's documented non-web directory on fresh installs only when
    // we can check the previous location; never guess over an unreadable one.
    if (@realpath($legacyParent)===$legacyParent && @realpath($parent)===$parent &&
        @realpath($files)===$files && @is_dir($files) && @is_writable($files)) return $private;
    return $standard;
}

function serverDirectory(): string {
    static $directory;
    if ($directory !== null) return $directory;
    umask(0077);
    if (!function_exists('openssl_encrypt')||!function_exists('fsync')) {
        serverStorageError('runtime','PHP 8.1 oder neuer mit OpenSSL und fsync ist für den Serverbetrieb erforderlich.');
    }
    $documentRoot=$_SERVER['DOCUMENT_ROOT']??'';
    $root=str_starts_with($documentRoot,'/')?@realpath($documentRoot):false;
    if ($root===false||$root==='/') {
        serverStorageError('webroot','PHP kann den öffentlichen Webordner nicht sicher bestimmen. Bitte den Hoster kontaktieren.');
    }
    $configured=serverConfiguredDirectory();
    $public=serverPublicDirectory($root);
    $candidate=$configured??serverAutomaticDirectory($root,$public);
    if (!str_starts_with($candidate,'/')||strlen($candidate)>4096||
        preg_match('~[[:cntrl:]\\\\]|//|/(?:\.|\.\.)(?:/|$)|/$~D',$candidate)||
        serverPathWithin($candidate,$public)||serverPathWithin($public,$candidate)||
        serverPathWithin($candidate,__DIR__)||serverPathWithin(__DIR__,$candidate)) {
        serverStorageError('configuration','Der Speicherpfad muss ein absoluter Pfad außerhalb des öffentlichen Webordners sein.');
    }

    // A restricted PHP pool need not be allowed to inspect its system temp directory.
    $systemTemp=rtrim(sys_get_temp_dir(),'/');
    $uploadTemp=rtrim((string)ini_get('upload_tmp_dir'),'/');
    $tempRoots=['/tmp','/var/tmp','/run','/dev/shm'];
    foreach ([$systemTemp,$uploadTemp] as $temp) {
        if (str_starts_with($temp,'/')) {
            $tempRoots[]=$temp;
            $resolvedTemp=@realpath($temp);
            if ($resolvedTemp!==false) $tempRoots[]=$resolvedTemp;
        }
    }
    foreach ($tempRoots as $temp) {
        if (serverPathWithin($candidate,$temp)) {
            serverStorageError('configuration','Der private Ordner darf nicht in einem temporären Verzeichnis liegen.');
        }
    }

    if (!@is_dir($candidate)) {
        $parent=dirname($candidate);
        if ($parent!=='/'&&@realpath($parent)===$parent&&!@is_link($candidate)) @mkdir($candidate,0700);
    }
    clearstatcache(true,$candidate);
    $resolved=@realpath($candidate);
    if ($resolved===false||!@is_dir($candidate)) {
        serverStorageError($configured===null?'automatic':'access',$configured===null
            ?'PHP kann den privaten Datenordner neben dem Webordner nicht automatisch anlegen.'
            :'PHP kann den angegebenen privaten Datenordner nicht erreichen oder anlegen.');
    }
    if ($resolved!==$candidate||@is_link($candidate)) {
        serverStorageError('configuration','Der private Ordner und sein Pfad dürfen keine symbolischen Links verwenden.');
    }
    $mode=@fileperms($candidate);
    $owner=@fileowner($candidate);
    if ($mode===false||($mode&0777)!==0700||$owner===false) {
        serverStorageError('permissions','Der private Datenordner muss der PHP-Betriebsidentität gehören und die Rechte 0700 haben.');
    }
    // Probe the destination, not its parent. A host may grant access to this directory alone.
    $probe=$candidate.'/.km-owner-'.bin2hex(random_bytes(16));
    $handle=@fopen($probe,'x+b');
    if ($handle===false) serverStorageError('permissions','PHP hat im privaten Datenordner keinen Schreibzugriff.');
    $file=fstat($handle);
    fclose($handle);
    $removed=@unlink($probe);
    if ($file===false||$file['uid']!==$owner||($file['mode']&0777)!==0600||!$removed) {
        serverStorageError('permissions','Eigentümer oder Dateirechte des privaten Datenordners sind ungeeignet.');
    }
    return $directory=$candidate;
}

function serverFindSubdirectory(string $name): ?string {
    $root=serverDirectory();
    $directory=$root.'/'.$name;
    if (!is_dir($directory)&&function_exists('mkdir')) @mkdir($directory,0700);
    clearstatcache(true,$directory);
    if (!is_dir($directory)||is_link($directory)||fileowner($directory)!==fileowner($root)||
        (fileperms($directory)&0777)!==0700) return null;
    return $directory;
}

function serverSubdirectory(string $name): string {
    return serverFindSubdirectory($name)??serverStorageError('subdirectory','Ein privater Datenordner ist nicht verfügbar.');
}

function evidenceFile(string $organization,string $reference): string {
    $directory=serverSubdirectory('evidence');
    $now=time();
    foreach (glob($directory.'/evidence-*.enc')?:[] as $candidate) {
        $file=serverFile($directory,basename($candidate));
        if (filemtime($file)<=$now-90*86400) @unlink($file);
    }
    return serverFile($directory,'evidence-'.hash('sha256',$organization.':'.$reference).'.enc');
}

function serverFile(string $directory,string $name): string {
    if (!preg_match('/^[a-z0-9._-]{1,128}$/D',$name) || $name==='.' || $name==='..') {
        serverError(503,'Ungültige interne Datei.');
    }
    $file=$directory.'/'.$name;
    clearstatcache(true,$file);
    if (is_link($file) || (file_exists($file) && (!is_file($file) || fileowner($file)!==fileowner($directory) ||
        (fileperms($file)&0777)!==0600))) serverError(503,'Eine private Datei ist nicht ausreichend geschützt.');
    return $file;
}

function serverWrite(string $file,string $data): void {
    $tmp=dirname($file).'/.km-write-'.bin2hex(random_bytes(16));
    $stream=@fopen($tmp,'x+b');
    $written=$stream!==false && fwrite($stream,$data)===strlen($data) && fflush($stream) && fsync($stream);
    if ($stream!==false) fclose($stream);
    if (!$written || !@rename($tmp,$file)) {
        if ($stream!==false) @unlink($tmp);
        serverError(503,'Die Änderung konnte nicht sicher gespeichert werden.');
    }
}

function serverRead(string $file,int $limit): string {
    $bytes=@file_get_contents($file,false,null,0,$limit+1);
    if (!is_string($bytes) || strlen($bytes)>$limit) serverError(503,'Eine private Datei konnte nicht sicher gelesen werden.');
    return $bytes;
}

function serverLock(string $directory,string $name,callable $run,int $mode=LOCK_EX,int $waitMs=0): mixed {
    $stream=@fopen(serverFile($directory,$name),'c');
    if (!$stream) serverError(503,'Die geschützte Dateisperre ist nicht verfügbar.');
    $deadline=function_exists('hrtime')?hrtime(true)+$waitMs*1000000:0;
    while (!flock($stream,$mode|LOCK_NB,$busy)) {
        if (!$busy||$deadline===0||hrtime(true)>=$deadline||!function_exists('usleep')) {
            fclose($stream);
            serverError(409,'Eine andere Anfrage speichert gerade. Bitte erneut versuchen.');
        }
        usleep(10000);
    }
    try {return $run();}
    finally {fclose($stream);}
}

function serverKey(string $directory): string {
    $file=serverFile($directory,'master.key');
    if (!is_file($file)) {
        if (is_file(serverFile($directory,'state.enc'))) serverError(503,'Der private Serverschlüssel fehlt.');
        serverWrite($file,random_bytes(32));
    }
    $key=serverRead($file,32);
    if (strlen($key)!==32) serverError(503,'Der private Serverschlüssel ist ungültig.');
    return $key;
}

function serverSeal(string $plain,string $key,string $context): string {
    $nonce=random_bytes(12);
    $cipher=openssl_encrypt($plain,'aes-256-gcm',$key,OPENSSL_RAW_DATA,$nonce,$tag,$context,16);
    if ($cipher===false) serverError(503,'Die Daten konnten nicht verschlüsselt werden.');
    return base64_encode($nonce.$tag.$cipher);
}

function serverUnseal(string $encoded,string $key,string $context,int $status=503): string {
    $bytes=base64_decode($encoded,true);
    $plain=$bytes!==false && strlen($bytes)>=28
        ? openssl_decrypt(substr($bytes,28),'aes-256-gcm',$key,OPENSSL_RAW_DATA,substr($bytes,0,12),substr($bytes,12,16),$context)
        : false;
    if ($plain===false) serverError($status,'Die Datei konnte nicht entschlüsselt oder verifiziert werden.');
    return $plain;
}

function serverLoadState(string $directory,bool $initialize=false): array {
    $file=serverFile($directory,'state.enc');
    $exists=is_file($file);
    if (!$exists&&is_file(serverFile($directory,'initialized'))) serverError(503,'Die dauerhafte Serverkonfiguration fehlt. Bitte eine Sicherung wiederherstellen.');
    $key=$exists||$initialize?serverKey($directory):null;
    $before=$exists?serverUnseal(serverRead($file,24*1024*1024),$key,'km-server-state-v1'):'';
    $state=$before===''?['version'=>1,'accounts'=>[],'shared'=>null,'revision'=>0,'api'=>null,'retention'=>12,'rates'=>[],'sessions'=>[]]:
        json_decode($before,true,64,JSON_THROW_ON_ERROR);
    if (($state['version']??null)!==1 || !is_array($state['accounts']??null)) serverError(503,'Der private Zustand ist ungültig.');
    return [$state,$before,$key,$file];
}

function serverStateRead(callable $run): mixed {
    $directory=serverDirectory();
    return serverLock($directory,'state.lock',static function()use($directory,$run){
        [$state]=serverLoadState($directory);
        return $run($state);
    },LOCK_SH,350);
}

function serverState(callable $run): mixed {
    $directory=serverDirectory();
    return serverLock($directory,'state.lock',static function()use($directory,$run){
        [$state,$before,$key,$file]=serverLoadState($directory,true);
        $result=$run($state,$directory,$key);
        $after=json_encode($state,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
        if ($after!==$before) {
            if (strlen($after)>16*1024*1024) serverError(413,'Der konfigurierte Serverspeicher ist ausgelastet.');
            serverWrite($file,serverSeal($after,$key,'km-server-state-v1'));
            if (!empty($state['setupCompleted'])&&!is_file(serverFile($directory,'initialized'))) serverWrite(serverFile($directory,'initialized'),'1');
            // Superseded audit snapshots are removed only after the new private index is durable.
            foreach (glob($directory.'/audit-????-??-*.enc')?:[] as $candidate) {
                if (!preg_match('/^audit-([0-9]{4}-[0-9]{2})-([a-f0-9]{64})\.enc$/D',basename($candidate),$match)) continue;
                if (($state['auditHeads'][$match[1]]??null)!==$match[2]) @unlink(serverFile($directory,basename($candidate)));
            }
        }
        return $result;
    },LOCK_EX,350);
}

function auditRows(array $state,string $directory,string $key,string $month): array {
    $head=$state['auditHeads'][$month]??null;
    if ($head===null) return [];
    if (!is_string($head)||!preg_match('/^[a-f0-9]{64}$/D',$head)) serverError(503,'Audit-Index ist beschädigt.');
    $file=serverFile($directory,'audit-'.$month.'-'.$head.'.enc');
    $encoded=serverRead($file,12*1024*1024);
    if (!hash_equals($head,hash('sha256',$encoded))) serverError(503,'Das Sicherheitsprotokoll ist beschädigt.');
    $rows=json_decode(serverUnseal($encoded,$key,'km-audit-v1:'.$month),true,20,JSON_THROW_ON_ERROR);
    if (!is_array($rows)||!array_is_list($rows)) serverError(503,'Das Sicherheitsprotokoll ist ungültig.');
    return $rows;
}

function serverAuditEvent(array &$state,string $directory,string $key,string $actor,string $action,string $outcome,array $objects=[]): void {
    $month=gmdate('Y-m');
    $rows=auditRows($state,$directory,$key,$month);
    $rows[]=[
        'id'=>bin2hex(random_bytes(16)),'time'=>gmdate('c'),'seq'=>count($rows)+1,
        'actor'=>$actor,'organization'=>$state['api']['organization']??null,'correlation'=>$objects['transaction']??null,
        'action'=>$action,'objects'=>$objects,'outcome'=>$outcome
    ];
    $json=json_encode($rows,JSON_THROW_ON_ERROR);
    if (strlen($json)>8*1024*1024) serverError(503,'Das Sicherheitsprotokoll ist voll. Bitte administrativ prüfen.');
    $encoded=serverSeal($json,$key,'km-audit-v1:'.$month);
    $head=hash('sha256',$encoded);
    serverWrite(serverFile($directory,'audit-'.$month.'-'.$head.'.enc'),$encoded);
    $state['auditHeads'][$month]=$head;
    $cutoff=(new DateTimeImmutable(gmdate('Y-m-01'),new DateTimeZone('UTC')))->modify('-'.($state['retention']-1).' months')->format('Y-m');
    foreach ($state['auditHeads'] as $date=>$hash) if ($date<$cutoff) unset($state['auditHeads'][$date]);
}
