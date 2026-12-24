<?php
declare(strict_types=1);
// Only loaded by the fixture server, with scripted responses and no network calls.
foreach (['CUSTOMREQUEST','FOLLOWLOCATION','PROTOCOLS','CONNECTTIMEOUT','TIMEOUT','SSL_VERIFYPEER','SSL_VERIFYHOST',
    'VERBOSE','PROXY','WRITEFUNCTION','POSTFIELDS','HTTPHEADER','RESPONSE_CODE'] as $index=>$key) {
    define($key==='RESPONSE_CODE'?'CURLINFO_'.$key:'CURLOPT_'.$key,$index+1);
}
define('CURLPROTO_HTTPS',2);
define('CURLE_OPERATION_TIMEDOUT',28);
function curl_init(string $url): stdClass {
    return (object)['url'=>$url,'status'=>0,'options'=>[]];
}
function curl_setopt_array(stdClass $handle,array $options): bool {
    $handle->options=$options;
    return true;
}
function curl_exec(stdClass $handle): bool {
    $prefix='https://api.kleverkey.com/api/v1/organizations/101';
    if (!str_starts_with($handle->url,$prefix)||!array_intersect(['Authorization: ApiKey fixture-access-key','Authorization: ApiKey synthetisch'],$handle->options[CURLOPT_HTTPHEADER])) {
        throw new RuntimeException('Unexpected test configuration.');
    }
    $statePath=getenv('KM_PROVIDER_FIXTURE');
    $state=is_file($statePath)?json_decode(file_get_contents($statePath),true,20,JSON_THROW_ON_ERROR):['owner'=>null,'writes'=>[]];
    $method=$handle->options[CURLOPT_CUSTOMREQUEST];
    $route=explode('?',substr($handle->url,strlen($prefix)),2)[0];
    $handle->status=200;
    $empty=['totalItems'=>0,'items'=>[]];
    $card=['id'=>2,'deviceHexId'=>'0011223344556677','user'=>$state['owner']];
    $group=['id'=>5,'name'=>'Fixture group','locks'=>[['id'=>12]],'permissionType'=>1,
        'permissionOptions'=>['isRemoteActivationAllowed'=>false],'users'=>$state['groupUsers']??[['id'=>9]]];
    if ($method==='GET') {
        $body=match($route) {
            ''=>['id'=>101],
            '/devices/smart-cards/2'=>$card,
            '/users/1/devices','/users/3/devices','/access-groups','/permissions'=>$empty,
            '/access-groups/5'=>$group,
            '/users/3'=>['id'=>3,'type'=>2,'firstName'=>'Fixture','lastName'=>'Delete'],
            default=>null,
        };
        if ($body===null) $handle->status=404;
    } elseif ($method==='PUT'&&$route==='/users/managed/1/smart-cards/2') {
        $state['owner']=['id'=>1];
        $state['writes'][]=['assign',1,2];
        $body=[...$card,'user'=>$state['owner']];
        file_put_contents($statePath,json_encode($state,JSON_THROW_ON_ERROR));
    } elseif ($method==='PATCH'&&$route==='/access-groups/5') {
        $patch=json_decode($handle->options[CURLOPT_POSTFIELDS],true,20,JSON_THROW_ON_ERROR);
        if ($patch!==[['op'=>'Add','path'=>'/userId','value'=>'1']]||
            !in_array('Content-Type: application/json-patch+json',$handle->options[CURLOPT_HTTPHEADER],true))
            throw new RuntimeException('Unexpected fixture PATCH.');
        $state['writes'][]=['group',5,1];
        $state['groupUsers']=[...$group['users'],['id'=>1]];
        file_put_contents($statePath,json_encode($state,JSON_THROW_ON_ERROR));
        $body=null;
        $handle->status=204;
    } elseif ($method==='DELETE'&&$route==='/users/managed/3') {
        $state['writes'][]=['delete',3];
        $body=null;
        $handle->status=204;
        file_put_contents($statePath,json_encode($state,JSON_THROW_ON_ERROR));
    } else {
        $handle->status=404;
        $body=null;
    }
    $bytes=$body===null?'':json_encode($body,JSON_THROW_ON_ERROR);
    return ($handle->options[CURLOPT_WRITEFUNCTION])($handle,$bytes)===strlen($bytes);
}
function curl_getinfo(stdClass $handle,int $key): int {return $handle->status;}
function curl_errno(stdClass $handle): int {return 0;}
function curl_close(stdClass $handle): void {}
