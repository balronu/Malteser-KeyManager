<?php
declare(strict_types=1);

ini_set('display_errors','0');
ini_set('zend.exception_ignore_args','1');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

function respond(int $status,array $body): never {
    http_response_code($status);
    echo json_encode($body,JSON_INVALID_UTF8_SUBSTITUTE|JSON_THROW_ON_ERROR);
    exit;
}

require_once __DIR__.'/server-auth.php';
require_once __DIR__.'/update-gate.php';
require_once __DIR__.'/update-lib.php';
set_exception_handler(static function(Throwable $error): never {
    if ($error instanceof UpdateProblem) serverError(409,$error->getMessage());
    serverError(503,'Die Updateverwaltung konnte den Vorgang nicht abschließen. Bitte Status und Sicherungen prüfen.');
});

serverTransport();
if (($_SERVER['REQUEST_METHOD']??'')!=='POST') serverError(405,'Nur POST-Anfragen sind zulässig.');
$type=strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]));
if ($type==='multipart/form-data') {
    $data=['action'=>'upload'];
} elseif ($type==='application/json') {
    $data=updateJson(updateRead('php://input',16384));
} else serverError(415,'Ungültiges Anfrageformat.');
$action=$data['action']??null;
$passwordActions=['install','restore','recover','remove','backup','export'];
$actor=serverState(static function(array &$state)use($data,$action,$passwordActions):array {
    $actor=serverRequire($state,['admin'],false);
    if (!in_array($action,$passwordActions,true)) return $actor;
    if (!serverRate($state,'updater-confirm:'.$actor['name'],12,300)) return ['error'=>429];
    $pass=serverPassword($data['password']??null);
    if (!serverPasswordMatches($pass,$state['accounts'][$actor['name']]['passwordHash'])) return ['error'=>403,'name'=>$actor['name']];
    unset($state['rates']['updater-confirm:'.$actor['name']]);
    return $actor;
});
if (isset($actor['error'])) {
    serverAuditPublic($actor['name']??'','update-password','denied');
    serverError($actor['error'],'Passwortbestätigung fehlgeschlagen oder zu viele Versuche.');
}
$user=$actor['name'];
$directory=serverSubdirectory('updates');
$manifestDetails=static function(string $path):array {
    [$manifest]=updateZip($path);
    return ['version'=>$manifest['version'],'minimum'=>$manifest['minInstalled'],'size'=>filesize($path),
        'digest'=>hash_file('sha256',$path)];
};

if ($action==='progress') {
    $file=serverFile($directory,'progress.json');
    respond(200,['progress'=>is_file($file)?updateJson(updateRead($file,4096)):null]);
}

if ($action==='status') {
    $progress=serverFile($directory,'progress.json');
    $meta=updateMetadata($directory);
    $active=is_file(serverFile(serverDirectory(),'update-active.json'));
    $candidateFile=serverFile($directory,'candidate.json');
    $candidate=is_file($candidateFile)&&is_file(serverFile($directory,'candidate.zip'))
        ?updateJson(updateRead($candidateFile,4096)):null;
    $backups=[];
    foreach ($meta['backups'] as $entry) {
        $path=updateArchivePath($directory,$entry['id']);
        $entry['integrity']=is_file($path)&&hash_file('sha256',$path)===$entry['sha256'];
        unset($entry['sha256']);
        $backups[]=$entry;
    }
    respond(200,['version'=>updateLocalVersion(),'active'=>$active,'info'=>updateHost($directory),
        'progress'=>is_file($progress)?updateJson(updateRead($progress,4096)):null,
        'checked'=>$meta['checked']??null,'installed'=>$meta['installed']??null,'release'=>$meta['release']??null,
        'settings'=>array_intersect_key($meta,array_flip(['retain','interval','notify'])),
        'backups'=>array_reverse($backups),'candidate'=>$candidate]);
}

$result=serverLock($directory,'actions.lock',static function()use($action,$data,$directory,$user,$manifestDetails):array {
    $meta=updateMetadata($directory);
    $candidate=serverFile($directory,'candidate.zip');
    $active=is_file(serverFile(serverDirectory(),'update-active.json'));
    if ($active&&$action!=='recover') updateFail('Bitte zuerst die unterbrochene Installation wiederherstellen.');
    if ($action==='settings') {
        if (!in_array($data['retain']??null,[1,3,5,10],true)||
            !in_array($data['interval']??null,['daily','weekly','manual'],true)||!is_bool($data['notify']??null)) updateFail('Ungültige Update-Einstellung.');
        $meta=array_replace($meta,array_intersect_key($data,array_flip(['retain','interval','notify'])));
        updateRotate($directory,$meta);
        serverAuditPublic($user,'update-preferences','saved');
        return ['saved'=>true];
    }
    if ($action==='check') {
        $checked=time()-($meta['lastAttempt']??0);
        if ($checked<60) {
            if (isset($meta['release'])) return ['release'=>$meta['release'],'checked'=>$meta['checked']];
            updateFail('Bitte warte einen Moment bis zur nächsten Updateprüfung.');
        }
        $meta['lastAttempt']=time();
        updatePublishMetadata($directory,$meta);
        $meta['release']=updateRelease($directory);
        $meta['checked']=gmdate('c');
        updatePublishMetadata($directory,$meta);
        serverAuditPublic($user,'update-check','checked',['version'=>$meta['release']['version']]);
        return ['release'=>$meta['release'],'checked'=>$meta['checked']];
    }
    if (in_array($action,['download','upload'],true)) {
        $temporary=$directory.'/stage-'.bin2hex(random_bytes(16));
        try {
            updateProgress($action==='upload'?'Hochgeladenes Paket wird geprüft …':'GitHub-Paket wird geladen …');
            if ($action==='download') {
                $link=$data['link']??null;
                $version=$link===null?null:updateLink(is_string($link)?$link:'');
                $release=updateRelease($directory,$version);
                if (version_compare($release['version'],updateLocalVersion(),'<='))
                    updateFail('Diese Version ist bereits installiert oder älter.');
                updateGitHub($release['url'],$temporary,KM_UPDATE_MAX);
                if (filesize($temporary)!==$release['size']) updateFail('Der Download war unvollständig.');
            } else {
                $upload=$_FILES['package']??null;
                if (!is_array($upload)||($upload['error']??null)!==UPLOAD_ERR_OK||
                    !is_int($upload['size']??null)||$upload['size']>KM_UPDATE_MAX||
                    !is_string($upload['tmp_name']??null)||!move_uploaded_file($upload['tmp_name'],$temporary)||
                    !chmod($temporary,0600)) updateFail('ZIP-Upload unvollständig oder zu groß. Bitte PHP-Uploadlimits prüfen.');
            }
            updateProgress('Digitale Paketsignatur und Dateien werden geprüft …');
            $info=$manifestDetails($temporary);
            if (isset($release)&&$info['version']!==$release['version']) updateFail('Paketversion und Veröffentlichung stimmen nicht überein.');
            $version=updateLocalVersion();
            if (version_compare($info['version'],$version,'<=')||version_compare($version,$info['minimum'],'<')) {
                updateFail('Dieses Paket ist kein kompatibles neueres Update.');
            }
            if (!@rename($temporary,$candidate)) updateFail('Das geprüfte ZIP konnte nicht sicher bereitgestellt werden.');
            updateWrite(serverFile($directory,'candidate.json'),json_encode($info,JSON_THROW_ON_ERROR));
            updateProgress('Signiertes Paket zur Installation bereit.','ready',$info['version']);
            serverAuditPublic($user,'update-stage','verified',['version'=>$info['version'],'source'=>$action]);
            return ['candidate'=>$info];
        } catch (UpdateProblem $error) {
            updateProgress($error->getMessage(),'error');
            serverAuditPublic($user,'update-stage','rejected',['source'=>$action]);
            throw $error;
        } finally {if (is_file($temporary)) @unlink($temporary);}
    }
    if ($action==='recover') {
        $lock=updateGateLock(true);
        try {updateRollback();} finally {fclose($lock);}
        return ['recovered'=>true];
    }
    if ($action==='install') {
        if (!is_file($candidate)||!is_string($data['digest']??null)||
            !hash_equals(hash_file('sha256',$candidate),$data['digest'])) updateFail('Das bereitgestellte Paket hat sich geändert. Bitte erneut prüfen.');
        [$manifest,$files]=updateZip($candidate);
        try {updateApply($directory,$manifest,$files,$user,false);}
        catch (UpdateProblem $error) {
            serverAuditPublic($user,'update-install','rejected',['version'=>$manifest['version']]);
            throw $error;
        }
        @unlink($candidate);
        @unlink(serverFile($directory,'candidate.json'));
        return ['installed'=>$manifest['version']];
    }
    $id=is_string($data['id']??null)?$data['id']:'';
    if ($action==='restore') {
        $backup=updateReadBackup($directory,$id,$meta);
        [$manifest,$files]=updateBackupFiles($backup);
        updateApply($directory,$manifest,$files,$user,true,$id);
        return ['restored'=>$manifest['version']];
    }
    if ($action==='backup') {
        $lock=updateGateLock(true);
        try {
            updateBackup($directory,'Manuell',$meta);
            updateRotate($directory,$meta);
            serverAuditPublic($user,'update-backup','saved');
        } finally {fclose($lock);}
        return ['saved'=>true];
    }
    if ($action==='remove') {
        $path=updateArchivePath($directory,$id);
        if (!isset($meta['backups'][$id])||!@unlink($path)) updateFail('Die Sicherung fehlt oder kann nicht entfernt werden.');
        unset($meta['backups'][$id]);
        updatePublishMetadata($directory,$meta);
        serverAuditPublic($user,'update-backup','removed');
        return ['removed'=>true];
    }
    if ($action==='export') {
        $pass=serverPassword($data['backupPassword']??null,true);
        $backup=updateReadBackup($directory,$id,$meta);
        $salt=random_bytes(16);
        $key=openssl_pbkdf2($pass,$salt,32,600000,'sha256');
        if ($key===false) updateFail('Die Exportverschlüsselung ist nicht verfügbar.');
        $sealed=serverSeal(json_encode($backup,JSON_THROW_ON_ERROR),$key,'km-update-export-v1');
        serverAuditPublic($user,'update-backup','exported');
        return ['format'=>'km-update-backup','version'=>1,'salt'=>base64_encode($salt),'iterations'=>600000,'data'=>$sealed];
    }
    updateFail('Unbekannte Update-Aktion.');
});
respond(200,$result);
