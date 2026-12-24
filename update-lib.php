<?php
declare(strict_types=1);
require_once __DIR__.'/update-trust.php';

const KM_UPDATE_STATE = 1;
const KM_UPDATE_MAX = 24 * 1024 * 1024;
const KM_UPDATE_EXPANDED = 16 * 1024 * 1024;
const KM_UPDATE_MANIFEST = 'update-manifest.json';
const KM_UPDATE_SIGNATURE = 'update-manifest.sig';
const KM_UPDATE_REPOSITORY = 'https://github.com/balronu/Malteser-KeyManager';

final class UpdateProblem extends RuntimeException {}

function updateFail(string $message): never {
    throw new UpdateProblem($message);
}

function updateVersion(string $value): bool {
    return preg_match('/^(?:0|[1-9][0-9]{0,3})(?:\.(?:0|[1-9][0-9]{0,3})){2}$/D',$value)===1;
}

function updatePathValid(string $name): bool {
    if ($name===KM_UPDATE_SIGNATURE) return true;
    if (in_array($name,['storage-location.php','setup-authorization.php','KeyManager-Freigabe.txt'],true)) return false;
    return preg_match('~^(?:(?:js|terminal|vendor)/)?[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*\.(?:[Pp][Hh][Pp]|mjs|js|html|css|json|webmanifest|png|jpg|md|LICENSE)$~D',$name)===1;
}

function updateRead(string $file,int $limit): string {
    $value=@file_get_contents($file,false,null,0,$limit+1);
    if (!is_string($value)||strlen($value)>$limit) updateFail('Eine Updatedatei fehlt oder überschreitet die zulässige Größe.');
    return $value;
}

function updateJson(string $value): array {
    try {$result=json_decode($value,true,12,JSON_THROW_ON_ERROR);}
    catch (JsonException) {updateFail('Ungültige Updatedaten.');}
    if (!is_array($result)) updateFail('Ungültige Updatedaten.');
    return $result;
}

function updateManifest(string $raw,string $signature): array {
    if (!function_exists('openssl_verify')) updateFail('PHP erlaubt die Prüfung der digitalen Signatur nicht. Bitte manuell aktualisieren.');
    $sig=base64_decode(trim($signature),true);
    if ($sig===false||strlen($sig)<256||strlen($sig)>512) updateFail('Die digitale Paketsignatur fehlt oder ist ungültig.');
    $verified=false;
    foreach (KM_UPDATE_PUBLIC_KEYS as $key) {
        if (openssl_verify($raw,$sig,$key,OPENSSL_ALGO_SHA256)===1) {$verified=true;break;}
    }
    if (!$verified) updateFail('Die Paketsignatur stammt nicht von einem vertrauten Veröffentlichungsschlüssel.');
    $m=updateJson($raw);
    if (($m['format']??null)!==1||($m['application']??null)!=='malteser-keymanager'||
        ($m['stateSchema']??null)!==KM_UPDATE_STATE||($m['channel']??null)!=='stable'||
        !is_string($m['version']??null)||!updateVersion($m['version'])||
        !is_string($m['minInstalled']??null)||!updateVersion($m['minInstalled'])||
        !is_array($m['files']??null)||count($m['files'])>180||
        array_diff(['index.html','version.json','server-settings.php','sw.js','terminal/sw.js',
            'update.php','update-lib.php','update-trust.php','update-recovery.php','update-gate.php'],array_keys($m['files']))) {
        updateFail('Das Paket benötigt eine andere Update- oder Datenversion.');
    }
    $sum=0;
    $seen=[];
    foreach ($m['files'] as $name=>$file) {
        if (!is_string($name)||!updatePathValid($name)||isset($seen[strtolower($name)])||
            !is_array($file)||!is_int($file['bytes']??null)||$file['bytes']<1||$file['bytes']>KM_UPDATE_EXPANDED||
            !is_string($file['sha256']??null)||preg_match('/^[a-f0-9]{64}$/D',$file['sha256'])!==1) updateFail('Das Dateimanifest ist ungültig.');
        $seen[strtolower($name)]=true;
        $sum+=$file['bytes'];
    }
    if ($sum>KM_UPDATE_EXPANDED) updateFail('Das Paket ist entpackt zu groß.');
    return $m;
}

function updateLocalVersion(): string {
    clearstatcache(true,__DIR__.'/version.json');
    $meta=updateJson(updateRead(__DIR__.'/version.json',4096));
    if (!is_string($meta['version']??null)||!updateVersion($meta['version'])) updateFail('Die installierte Version kann nicht festgestellt werden.');
    return $meta['version'];
}

function updateZip(string $path): array {
    if (!class_exists(ZipArchive::class)) updateFail('PHP-ZIP fehlt. Bitte manuell aktualisieren.');
    if (!is_file($path)||filesize($path)>KM_UPDATE_MAX) updateFail('Das ZIP fehlt oder ist zu groß.');
    $zip=new ZipArchive();
    if ($zip->open($path,ZipArchive::RDONLY|ZipArchive::CHECKCONS)!==true) updateFail('Die Datei ist kein vollständiges ZIP.');
    try {
        $raw=$zip->getFromName(KM_UPDATE_MANIFEST,65537);
        $signature=$zip->getFromName(KM_UPDATE_SIGNATURE,1025);
        if (!is_string($raw)||strlen($raw)>65536||!is_string($signature)||strlen($signature)>1024) updateFail('Das offizielle Manifest fehlt.');
        $manifest=updateManifest($raw,$signature);
        $expected=$manifest['files']+[
            KM_UPDATE_MANIFEST=>['bytes'=>strlen($raw),'sha256'=>hash('sha256',$raw)],
            KM_UPDATE_SIGNATURE=>['bytes'=>strlen($signature),'sha256'=>hash('sha256',$signature)],
        ];
        if ($zip->numFiles!==count($expected)) updateFail('Das ZIP enthält zusätzliche oder fehlende Dateien.');
        for ($i=0;$i<$zip->numFiles;$i++) {
            $entry=$zip->statIndex($i);
            $name=$entry['name']??'';
            $meta=$expected[$name]??null;
            $os=$attributes=0;
            if (!$zip->getExternalAttributesIndex($i,$os,$attributes)||!$meta||
                ($entry['size']??null)!==$meta['bytes']||
                ($entry['encryption_method']??0)!==0||
                !in_array(($attributes>>16)&0170000,[0,0100000],true)||
                !in_array($entry['comp_method']??-1,[ZipArchive::CM_STORE,ZipArchive::CM_DEFLATE],true)) {
                updateFail('Im ZIP befindet sich eine unzulässige Datei.');
            }
            $data=$zip->getFromIndex($i,$meta['bytes']+1);
            if (!is_string($data)||strlen($data)!==$meta['bytes']||!hash_equals($meta['sha256'],hash('sha256',$data))) {
                updateFail('Eine Paketdatei stimmt nicht mit dem Manifest überein.');
            }
            $files[$name]=$data;
            unset($expected[$name]);
        }
        $versionFile=updateJson($files['version.json']);
        if (($versionFile['version']??null)!==$manifest['version']) updateFail('Die Versionsangaben widersprechen sich.');
        return [$manifest,$files];
    } finally {$zip->close();}
}

function updateLink(string $url): string {
    $prefix=preg_quote(KM_UPDATE_REPOSITORY,'~');
    if (!preg_match("~^$prefix/releases/(?:tag/v([0-9.]+)|download/v([0-9.]+)/Malteser_KeyManager_([0-9.]+)_Stable\.zip)$~D",$url,$m)) {
        updateFail('Bitte einen Release- oder ZIP-Link aus dem offiziellen KeyManager-Repository verwenden.');
    }
    $version=$m[1]!==''?$m[1]:($m[2]??'');
    if (!updateVersion($version)||(isset($m[3])&&$m[3]!==$version)) updateFail('Der Link enthält keine gültige Stable-Version.');
    return $version;
}

function updateGitHub(string $url,string $target,int $limit): void {
    if (!updateCurlAvailable()) updateFail('PHP-cURL fehlt. Das offizielle ZIP kann per Datei ausgewählt werden.');
    $stream=@fopen($target,'w+b');
    if (!$stream) updateFail('Der geschützte Download konnte nicht vorbereitet werden.');
    try {
        for ($hop=0;$hop<3;$hop++) {
            $parts=parse_url($url);
            $host=$parts['host']??'';
            $allowed=$hop===0?['api.github.com','github.com']:['release-assets.githubusercontent.com','objects.githubusercontent.com'];
            if (($parts['scheme']??'')!=='https'||!in_array($host,$allowed,true)||
                array_intersect(['user','pass','port','fragment'],array_keys($parts))) updateFail('GitHub hat ein unzulässiges Downloadziel zurückgegeben.');
            ftruncate($stream,0);
            rewind($stream);
            $count=0;
            $curl=curl_init($url);
            curl_setopt_array($curl,[CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_FOLLOWLOCATION=>false,
                CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>25,CURLOPT_USERAGENT=>'Malteser-KeyManager-Update',
                CURLOPT_HTTPHEADER=>['Accept: '.($host==='api.github.com'?'application/vnd.github+json':'application/octet-stream')],
                CURLOPT_WRITEFUNCTION=>static function($curl,string $chunk)use($stream,$limit,&$count):int {
                    $count+=strlen($chunk);
                    return $count>$limit?0:(int)fwrite($stream,$chunk);
                }]);
            $ok=curl_exec($curl);
            $status=curl_getinfo($curl,CURLINFO_RESPONSE_CODE);
            $redirect=curl_getinfo($curl,CURLINFO_REDIRECT_URL);
            curl_close($curl);
            if (!$ok) updateFail('Der GitHub-Download wurde unterbrochen oder war zu groß.');
            if ($status===200 && $count>0 && fflush($stream) && fsync($stream)) return;
            if (!in_array($status,[301,302,303,307,308],true)||!is_string($redirect)||$redirect==='') break;
            $url=$redirect;
        }
    } finally {fclose($stream);}
    updateFail('GitHub konnte das offizielle Update derzeit nicht bereitstellen.');
}

function updateRelease(string $directory,?string $version=null): array {
    $name=$version===null?'latest':'tags/v'.$version;
    if ($version!==null&&!updateVersion($version)) updateFail('Ungültige Stable-Version.');
    $target=$directory.'/github-'.bin2hex(random_bytes(12));
    try {
        updateGitHub('https://api.github.com/repos/balronu/Malteser-KeyManager/releases/'.$name,$target,1048576);
        $release=updateJson(updateRead($target,1048576));
    } finally {if (is_file($target)) @unlink($target);}
    $tag=$release['tag_name']??'';
    $actual=is_string($tag)&&str_starts_with($tag,'v')?substr($tag,1):'';
    if (($release['draft']??null)!==false||($release['prerelease']??null)!==false||!updateVersion($actual)||
        ($version!==null&&$version!==$actual)) updateFail('Es wurde keine veröffentlichte Stable-Version gefunden.');
    $asset='Malteser_KeyManager_'.$actual.'_Stable.zip';
    $url=KM_UPDATE_REPOSITORY.'/releases/download/v'.$actual.'/'.$asset;
    foreach ($release['assets']??[] as $entry) {
        if (($entry['name']??null)===$asset&&($entry['browser_download_url']??null)===$url&&
            is_int($entry['size']??null)&&$entry['size']>0&&$entry['size']<=KM_UPDATE_MAX) {
            return ['version'=>$actual,'url'=>$url,'published'=>(string)($release['published_at']??''),
                'changes'=>substr((string)($release['body']??''),0,10000),'size'=>$entry['size']];
        }
    }
    updateFail('Das vollständige Installations-ZIP fehlt im Release oder ist zu groß.');
}

function updateFile(string $name,bool $write=false): string {
    if (!updatePathValid($name)) updateFail('Ein Programmpfad ist unzulässig.');
    $path=__DIR__.'/'.$name;
    $parent=dirname($path);
    clearstatcache(true,$path);
    if (realpath($parent)!==$parent||is_link($path)||(file_exists($path)&&!is_file($path))||
        ($write&&(!is_writable($parent)||((fileperms($parent)&0022)!==0)||
            (file_exists($path)&&(!is_writable($path)||(fileperms($path)&0022)!==0))))) {
        updateFail('PHP kann die Programmdateien nicht sicher ersetzen. Bitte die Hosting-Rechte prüfen oder manuell aktualisieren.');
    }
    return $path;
}

function updateWrite(string $file,string $data,int $mode=0600): void {
    $temporary=serverSubdirectory('updates').'/.write-'.bin2hex(random_bytes(16));
    $stream=@fopen($temporary,'x+b');
    if (!$stream) updateFail('Der geschützte Zwischenspeicher ist nicht beschreibbar.');
    try {
        $length=strlen($data);
        if (fwrite($stream,$data)!==$length||!fflush($stream)||!fsync($stream)) updateFail('Eine Updatedatei konnte nicht vollständig gespeichert werden.');
        // Use the existing public file's permissions only for program files.
        if (!chmod($temporary,$mode)||!@rename($temporary,$file)) updateFail('Eine Datei konnte nicht sicher ersetzt werden.');
        if (function_exists('opcache_invalidate')&&str_ends_with($file,'.php')) @opcache_invalidate($file,true);
    } finally {fclose($stream);if (is_file($temporary)) @unlink($temporary);}
}

function updateInstallation(): array {
    $raw=updateRead(updateFile(KM_UPDATE_MANIFEST),65536);
    $signature=updateRead(updateFile(KM_UPDATE_SIGNATURE),1024);
    $manifest=updateManifest($raw,$signature);
    if ($manifest['version']!==updateLocalVersion()) updateFail('Die installierten Programmdateien stammen aus unterschiedlichen Versionen.');
    return [$manifest,[
        KM_UPDATE_MANIFEST=>['bytes'=>strlen($raw),'sha256'=>hash('sha256',$raw)],
        KM_UPDATE_SIGNATURE=>['bytes'=>strlen($signature),'sha256'=>hash('sha256',$signature)],
        ...$manifest['files'],
    ]];
}

function updateVerify(array $manifest): void {
    foreach ($manifest as $name=>$file) {
        $path=updateFile($name);
        clearstatcache(true,$path);
        if (!is_file($path)||filesize($path)!==$file['bytes']||hash_file('sha256',$path)!==$file['sha256']) {
            updateFail('Die Programmdateien stimmen nicht mit dem offiziellen Manifest überein.');
        }
    }
}

function updateMetadata(string $directory): array {
    $file=serverFile($directory,'metadata.json');
    if (!is_file($file)) return ['retain'=>3,'interval'=>'daily','notify'=>true,'backups'=>[]];
    return updateJson(updateRead($file,65536));
}

function updatePublishMetadata(string $directory,array $value): void {
    updateWrite(serverFile($directory,'metadata.json'),json_encode($value,JSON_THROW_ON_ERROR));
}

function updateProgress(string $phase, string $kind='running',?string $version=null): void {
    updateWrite(serverFile(serverSubdirectory('updates'),'progress.json'),
        json_encode(['phase'=>$phase,'kind'=>$kind,'version'=>$version,'at'=>gmdate('c')],JSON_THROW_ON_ERROR));
}

function updateArchivePath(string $directory,string $id): string {
    if (!preg_match('/^[a-f0-9]{32}$/D',$id)) updateFail('Ungültige Sicherungskennung.');
    return serverFile($directory,'backup-'.$id.'.enc');
}

function updateBackup(string $directory,string $reason,array &$metadata): string {
    [$manifest,$files]=updateInstallation();
    updateVerify($files);
    $total=0;
    $collect=static function(string $path,int $limit)use(&$total):string {
        $raw=updateRead($path,$limit);
        $total+=strlen($raw);
        if ($total>KM_UPDATE_EXPANDED) updateFail('Die Sicherung überschreitet das Limit. Bitte manuell sichern und aktualisieren.');
        return base64_encode($raw);
    };
    foreach ($files as $name=>$file) {
        $path=updateFile($name);
        $program[$name]=['data'=>$collect($path,$file['bytes']),'mode'=>fileperms($path)&0777];
    }
    $private=[];
    serverState(static function(array &$state,string $root,string $key)use($collect,&$private){
        $paths=['master.key','state.enc','initialized'];
        foreach (array_keys($state['auditHeads']??[]) as $month) $paths[]='audit-'.$month.'-'.$state['auditHeads'][$month].'.enc';
        foreach (['booking','evidence'] as $name) {
            $folder=$root.'/'.$name;
            if (is_link($folder)) updateFail('Ein privater Datenpfad ist ungeeignet.');
            if (!is_dir($folder)) continue;
            foreach (new FilesystemIterator($folder) as $entry) {
                if ($entry->isLink()) updateFail('Ein privater Datenpfad ist ungeeignet.');
                if ($entry->isFile()&&!str_ends_with($entry->getFilename(),'.lock')) $paths[]=$name.'/'.$entry->getFilename();
                if (count($paths)>5000) updateFail('Zu viele Dateien für die integrierte Sicherung.');
            }
        }
        foreach ($paths as $name) {
            $file=serverFile(dirname($root.'/'.$name),basename($name));
            if (is_file($file)) $private[$name]=$collect($file,KM_UPDATE_EXPANDED);
        }
    });
    $id=bin2hex(random_bytes(16));
    $file=updateArchivePath($directory,$id);
    $payload=json_encode(['schema'=>KM_UPDATE_STATE,'version'=>$manifest['version'],'program'=>$program,'private'=>$private],JSON_THROW_ON_ERROR);
    $sealed=serverSeal($payload,serverKey(serverDirectory()),'km-update-backup:'.$id);
    updateWrite($file,$sealed);
    $metadata['backups'][$id]=['id'=>$id,'version'=>$manifest['version'],'at'=>gmdate('c'),'bytes'=>strlen($sealed),
        'reason'=>$reason,'sha256'=>hash('sha256',$sealed)];
    updatePublishMetadata($directory,$metadata);
    return $id;
}

function updateReadBackup(string $directory,string $id,array $metadata): array {
    $entry=$metadata['backups'][$id]??null;
    $file=updateArchivePath($directory,$id);
    if (!$entry||!is_file($file)||hash_file('sha256',$file)!==$entry['sha256']) updateFail('Die Sicherung fehlt oder ist beschädigt.');
    $raw=serverUnseal(updateRead($file,2*KM_UPDATE_MAX),serverKey(serverDirectory()),'km-update-backup:'.$id);
    $backup=updateJson($raw);
    if (($backup['schema']??null)!==KM_UPDATE_STATE) updateFail('Die Sicherung ist mit den aktuellen Serverdaten nicht kompatibel.');
    return $backup;
}

function updateBackupFiles(array $backup): array {
    $files=[];
    foreach ($backup['program'] as $name=>$entry) {
        $bytes=base64_decode($entry['data'],true);
        if (!updatePathValid($name)||$bytes===false) updateFail('Die Sicherung enthält eine ungültige Programmdatei.');
        $files[$name]=$bytes;
    }
    $manifest=updateManifest($files[KM_UPDATE_MANIFEST]??'',$files[KM_UPDATE_SIGNATURE]??'');
    foreach ($manifest['files'] as $name=>$file) {
        if (!isset($files[$name])||!hash_equals($file['sha256'],hash('sha256',$files[$name]))) updateFail('Die Programmsicherung ist beschädigt.');
    }
    if (count($files)!==2+count($manifest['files'])) updateFail('Die Programmsicherung ist ungültig.');
    return [$manifest,$files];
}

function updateRotate(string $directory,array &$metadata): void {
    while (count($metadata['backups'])>$metadata['retain']) {
        $id=array_key_first($metadata['backups']);
        if (!@unlink(updateArchivePath($directory,$id))) return;
        unset($metadata['backups'][$id]);
    }
    updatePublishMetadata($directory,$metadata);
}

function updateRollback(): void {
    $journal=serverFile(serverDirectory(),'update-active.json');
    if (!is_file($journal)) return;
    $entry=updateJson(updateRead($journal,16384));
    $directory=serverSubdirectory('updates');
    $backup=updateReadBackup($directory,$entry['backup'],updateMetadata($directory));
    [$manifest,$files]=updateBackupFiles($backup);
    foreach ($files as $name=>$bytes) {
        $path=updateFile($name,true);
        if (!is_file($path)||hash_file('sha256',$path)!==hash('sha256',$bytes)) {
            updateWrite($path,$bytes,$backup['program'][$name]['mode']);
        }
    }
    foreach ($entry['new'] as $name) {
        $path=updateFile($name,true);
        if (!isset($files[$name])&&is_file($path)&&!@unlink($path)) updateFail('Der vorherige Stand konnte nicht vollständig wiederhergestellt werden.');
    }
    [, $current]=updateInstallation();
    updateVerify($current);
    serverAuditPublic($entry['actor'],'update-rollback','restored',['version'=>$manifest['version']]);
    updateProgress('Vorheriger Stand wiederhergestellt.','restored',$manifest['version']);
    if (!@unlink($journal)) updateFail('Die Wiederherstellung konnte nicht abgeschlossen werden.');
}

function updateLog(string $code,?Throwable $error=null): void {
    // No exception messages, input, server paths or credentials in this log.
    $line=gmdate('Y-m-d H:i').'Z '.$code;
    if ($error!==null) $line.=' '.get_class($error).' '.basename($error->getFile()).':'.$error->getLine();
    $directory=$GLOBALS['kmUpdateDiagnosticRoot']??null;
    if ($directory===null||!updateFunctions(['flock','fseek','stream_get_contents','ftruncate'])) {
        if (function_exists('error_log')) error_log('KeyManager: '.$line);
        return;
    }
    $path=$directory.'/update-diagnose.log';
    clearstatcache(true,$path);
    if (is_link($path)||(file_exists($path)&&(!is_file($path)||fileowner($path)!==fileowner($directory)||
        (fileperms($path)&0777)!==0600))) return;
    $stream=@fopen($path,'c+b');
    if (!$stream) return;
    try {
        if (!flock($stream,LOCK_EX|LOCK_NB)) return;
        $length=fstat($stream)['size']??0;
        fseek($stream,max(0,$length-2048));
        if (str_contains((string)stream_get_contents($stream),$line."\n")) return;
        if ($length>65536) ftruncate($stream,0);
        fseek($stream,0,SEEK_END);
        fwrite($stream,$line."\n");
    } catch (Throwable) {
        if (function_exists('error_log')) error_log('KeyManager: '.$line);
    } finally {fclose($stream);}
}

function updateFunctions(array $functions): bool {
    foreach ($functions as $name) {
        if (!function_exists($name)) return false;
    }
    return true;
}

function updateCurlAvailable(): bool {
    return updateFunctions(['curl_init','curl_setopt_array','curl_exec','curl_getinfo','curl_close']);
}

function updateHost(?string $directory): array {
    $zip=class_exists(ZipArchive::class);
    $curl=updateCurlAvailable();
    $trust=count(KM_UPDATE_PUBLIC_KEYS)>0&&function_exists('openssl_verify');
    $filesystem=updateFunctions(['stat','is_writable','chmod','hash_file']);
    $space=null;
    $reason='';
    $storageIssue=$directory===null
        ?'Der geschützte Unterordner für Updates ist nicht verfügbar. Lass im privaten Datenordner Eigentümer, Rechte 0700 und PHP-Zugriff prüfen.' : '';
    $spaceIssue='';
    $writes=false;
    if ($directory!==null) {
        if (!function_exists('disk_free_space')) {
            $spaceIssue='PHP erlaubt die Speicherplatzprüfung (disk_free_space) nicht. Bitte den Hoster fragen oder manuell aktualisieren.';
            updateLog('disk-free-space-disabled');
        } else {
            $value=@disk_free_space($directory);
            if ($value===false) {
                $spaceIssue='PHP konnte den freien Speicher nicht ermitteln. Lass Speicher und PHP-Zugriff auf den privaten Updateordner prüfen.';
                updateLog('disk-free-space-unavailable');
            } else {
                $space=(int)$value;
                if ($space<4*KM_UPDATE_MAX) $spaceIssue='Im privaten Updateordner sind weniger als 96 MiB frei. Bitte Speicher freigeben oder manuell aktualisieren.';
            }
        }
        if (!$filesystem) {
            $reason='PHP erlaubt mindestens eine notwendige Datei- oder Rechteprüfung nicht. Bitte den Hoster fragen oder manuell aktualisieren.';
            updateLog('filesystem-check-disabled');
        } else {
            try {
                if (!is_writable($directory)) updateFail('PHP kann den privaten Updateordner nicht beschreiben. Bitte die Hosting-Rechte prüfen.');
                $revision=@stat(__DIR__);
                $private=@stat($directory);
                if (!$revision||!$private) updateFail('PHP kann Programm- oder Updateordner nicht prüfen. Bitte Zugriffsrechte und open_basedir prüfen lassen.');
                if ($private['dev']!==$revision['dev']) updateFail('Programm- und Updateordner liegen auf verschiedenen Dateisystemen. Bitte manuell aktualisieren.');
                if ($trust) {
                    [, $files]=updateInstallation();
                    foreach ($files as $name=>$_) {
                        $parent=@stat(dirname(updateFile($name,true)));
                        if (!$parent||$parent['dev']!==$private['dev']) updateFail('Programm- und Zwischendateien liegen auf verschiedenen Dateisystemen.');
                    }
                }
                $writes=true;
            } catch (UpdateProblem $error) {
                $reason=$error->getMessage();
                updateLog('program-files-not-ready',$error);
            }
        }
    } else updateLog('private-update-directory-unavailable');
    return ['zip'=>$zip,'curl'=>$curl,'trust'=>$trust,'writes'=>$writes,'free'=>$space,
        'writeIssue'=>$reason,'spaceIssue'=>$spaceIssue,'storageIssue'=>$storageIssue,
        'uploadLimit'=>ini_get('upload_max_filesize'),'postLimit'=>ini_get('post_max_size'),
        'timeLimit'=>ini_get('max_execution_time'),'restricted'=>(string)ini_get('open_basedir')!=='',
        'ready'=>$zip&&$trust&&$writes&&$space!==null&&$space>=4*KM_UPDATE_MAX];
}

function updateReleaseCache(?string $directory,array $legacy): array {
    if ($directory!==null) {
        $path=serverFile($directory,'release-cache.json');
        if (is_file($path)) return updateJson(updateRead($path,32768));
    }
    return array_intersect_key($legacy,array_flip(['lastAttempt','checked','release']));
}

function updateCheckRelease(string $directory): array {
    $lock=@fopen(serverFile($directory,'release-check.lock'),'c');
    if (!$lock) updateFail('Die Updateprüfung kann momentan nicht gestartet werden.');
    try {
        $held=flock($lock,LOCK_EX|LOCK_NB);
        $cache=updateReleaseCache($directory,updateMetadata($directory));
        if (!$held) return ['pending'=>true,'release'=>$cache['release']??null,'checked'=>$cache['checked']??null];
        if (time()-($cache['lastAttempt']??0)<60) {
            if (isset($cache['release'])) return ['release'=>$cache['release'],'checked'=>$cache['checked']];
            updateFail('Bitte warte einen Moment bis zur nächsten Updateprüfung.');
        }
        $file=serverFile($directory,'release-cache.json');
        $cache['lastAttempt']=time();
        updateWrite($file,json_encode($cache,JSON_THROW_ON_ERROR));
        $cache['release']=updateRelease($directory);
        $cache['checked']=gmdate('c');
        updateWrite($file,json_encode($cache,JSON_THROW_ON_ERROR));
        updateLog('official-release-checked');
        return ['release'=>$cache['release'],'checked'=>$cache['checked']];
    } finally {fclose($lock);}
}

function updateApply(string $directory,array $manifest,array $files,string $actor,bool $restore,?string $restoreId=null): void {
    require_once __DIR__.'/update-gate.php';
    $lock=updateGateLock(true);
    $journal=serverFile(serverDirectory(),'update-active.json');
    $started=false;
    try {
        if (is_file($journal)) updateFail('Eine Wiederherstellung steht aus.');
        $busy=serverFile(serverDirectory(),'update-booking-at');
        if (is_file($busy)&&(int)updateRead($busy,32)>time()-180) updateFail('Eine elektronische Buchung ist oder war gerade aktiv. Bitte Vorgänge abschließen und drei Minuten warten.');
        [$installed,$before]=updateInstallation();
        if (!$restore&&(version_compare($manifest['version'],$installed['version'],'<=')||
            version_compare($installed['version'],$manifest['minInstalled'],'<'))) updateFail('Dieses Paket ist kein kompatibles neueres Update.');
        $host=updateHost($directory);
        if (!$host['ready']) updateFail($host['storageIssue']?:($host['writeIssue']?:($host['spaceIssue']?:'Schreibrechte, PHP-ZIP, Signatur oder freier Speicher reichen für dieses Update nicht aus.')));
        $new=array_diff_key($files,$before);
        foreach (array_keys($files+$before) as $name) {
            $path=updateFile($name,true);
            if (isset($new[$name])&&file_exists($path)) updateFail('Eine zusätzliche Datei würde eine Hostingdatei überschreiben.');
        }
        updateProgress('Sicherung wird erstellt …','running',$manifest['version']);
        $metadata=updateMetadata($directory);
        $damaged=false;
        if ($restore) {
            try {updateVerify($before);}
            catch (UpdateProblem) {$damaged=true;}
        }
        // A damaged frontend is not a trusted rollback target. Reuse the
        // administrator's verified rescue snapshot while retaining live data.
        $backup=$damaged?$restoreId:updateBackup($directory,$restore?'Vor Wiederherstellung':'Vor Update',$metadata);
        if (!is_string($backup)) updateFail('Es fehlt eine gültige Notfallsicherung.');
        updateWrite($journal,json_encode(['backup'=>$backup,'new'=>array_keys($damaged?array_diff_key($before,$files):$new),'actor'=>$actor],JSON_THROW_ON_ERROR));
        $started=true;
        ignore_user_abort(true);
        updateProgress('Programmdateien werden ersetzt …','running',$manifest['version']);
        foreach ($files as $name=>$bytes) {
            $path=updateFile($name,true);
            if (is_file($path)&&hash_file('sha256',$path)===hash('sha256',$bytes)) continue;
            updateWrite($path,$bytes,is_file($path)?fileperms($path)&0777:0644);
        }
        foreach (array_keys(array_diff_key($before,$files)) as $name) {
            if (!@unlink(updateFile($name,true))) updateFail('Eine bisherige Programmdatei konnte nicht entfernt werden.');
        }
        updateProgress('Signatur, Dateien und Serverdaten werden geprüft …','running',$manifest['version']);
        [$after,$expected]=updateInstallation();
        if ($after['version']!==$manifest['version']) updateFail('Die erwartete Version wurde nicht installiert.');
        updateVerify($expected);
        serverState(static fn(array &$state)=>null);
        serverAuditPublic($actor,$restore?'update-restore':'update-install','verified',['version'=>$after['version']]);
        $metadata['installed']=gmdate('c');
        updatePublishMetadata($directory,$metadata);
        if (!@unlink($journal)) updateFail('Die Wartung konnte nicht abgeschlossen werden.');
        $started=false;
        updateProgress($restore?'Programmversion wiederhergestellt.':'Update vollständig geprüft und installiert.','success',$manifest['version']);
        updateRotate($directory,$metadata);
    } catch (Throwable $error) {
        if ($started) updateRollback();
        throw $error;
    } finally {fclose($lock);}
}
