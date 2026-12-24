<?php
declare(strict_types=1);
function fail(int $code,string $text): never {throw new RuntimeException($text,$code);}
function identifier(mixed $id): int {
    if(!is_int($id)||$id<1)fail(400,'ID');
    return $id;
}
function nameValue(mixed $value): string {
    if(!is_string($value)||$value==='')fail(400,'Name');
    return $value;
}
function must(bool $value): void {if(!$value)throw new RuntimeException('Sicherheitsprüfung fehlgeschlagen.');}
require __DIR__.'/../booking-security.php';
$plan=['version'=>1,'organization'=>'12','transaction'=>'test','mode'=>'production','person'=>['id'=>18,'type'=>2],
    'old'=>['id'=>20],'next'=>['id'=>30,'serial'=>'AABB','name'=>'Test'],'automaticGroups'=>true,'prior'=>[5],'desired'=>[6]];
$steps=approvedBookingSteps($plan,'12','test');
$hashes=array_map('bookingFingerprint',$steps);
must(matchingBookingStep($hashes,'assign',['name'=>'Test','deviceId'=>30,'userId'=>18,'managed'=>true]));
foreach ([['userId',19],['deviceId',31],['managed',false]] as [$field,$value]){
    must(!matchingBookingStep($hashes,'assign',array_replace($steps['assign'],[$field=>$value])));
}
must(!matchingBookingStep($hashes,'deleteUser',['userId'=>18]));
must(!matchingBookingStep($hashes,'group-6',['groupId'=>6,'userId'=>18,'member'=>false]));
must(!matchingBookingStep($hashes,'group-7',['groupId'=>7,'userId'=>18,'member'=>true]));
must(bookingFingerprint(['pdf'=>'a','intent'=>$plan])!==bookingFingerprint(['pdf'=>'b','intent'=>$plan]));
echo "8 Freigabe-Prüfungen bestanden\n";
