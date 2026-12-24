<?php
declare(strict_types=1);

function groupItemIds(mixed $items): array {
    if (!is_array($items) || !array_is_list($items)) fail(502,'KleverKey-Gruppendaten sind unvollständig.');
    $ids = [];
    foreach ($items as $item) {
        $id = $item['id'] ?? null;
        if (!is_int($id) || $id < 1 || $id > 2147483647 || isset($ids[$id])) fail(502,'Ungültige oder doppelte ID in der Zutrittsgruppe.');
        $ids[$id] = $id;
    }
    sort($ids,SORT_NUMERIC);
    return $ids;
}

function timedGroup(array $group): bool {
    $profile = $group['permissionTimeProfile'] ?? null;
    return ($group['permissionType'] ?? null) === 2 ||
        ($profile !== null && (!is_array($profile) ||
            !empty($profile['items']) || !empty($profile['weeklyItems']) ||
            !empty($profile['startDate']) || !empty($profile['endDate'])));
}

function groupPolicy(?array $group, int $id): array {
    if (($group['id'] ?? null) !== $id || !is_string($group['name'] ?? null) || trim($group['name']) === '' ||
        !in_array($group['permissionType'] ?? null,[1,2],true) || !is_array($group['permissionOptions'] ?? null))
        fail(502,'KleverKey-Gruppeneinstellungen sind unvollständig.');
    return [$group['name'],groupItemIds($group['locks'] ?? null),$group['permissionType'],
        orderedGroupFields($group['permissionOptions']),orderedGroupFields($group['permissionTimeProfile'] ?? null)];
}

function orderedGroupFields(mixed $value): mixed {
    if (!is_array($value)) return $value;
    if (!array_is_list($value)) ksort($value);
    return array_map('orderedGroupFields',$value);
}

function changeGroup(string $base, string $key, array $input): ?array {
    fields($input,['groupId','userId','member']);
    $id = identifier($input['groupId']);
    $user = identifier($input['userId']);
    if (!is_bool($input['member'])) fail(400,'Ungültige Gruppenmitgliedschaft.');
    $path = '/access-groups/'.$id;
    $before = requestKleverKey($base,$key,'GET',$path);
    if (($before['id'] ?? null) !== $id) fail(502,'Die gewünschte KleverKey-Zutrittsgruppe fehlt.');
    $member = $input['member'];
    if (in_array($user,groupItemIds($before['users'] ?? null),true) === $member) return $before;
    if (timedGroup($before))
        fail(412,'Automatische Mitgliedschaftsänderung für Zeitprofile ist noch nicht freigegeben. Bitte im KleverKey-Portal bearbeiten.');
    $policy = groupPolicy($before,$id);
    $GLOBALS['checkingGroup'] = true;
    requestKleverKey($base,$key,'PATCH',$path,[
        ['op'=>$member ? 'Add' : 'Remove','path'=>'/userId','value'=>(string)$user],
    ]);
    $after = requestKleverKey($base,$key,'GET',$path);
    if (groupPolicy($after,$id) !== $policy || in_array($user,groupItemIds($after['users'] ?? null),true) !== $member) {
        journalState($GLOBALS['creationJournal'],'manual');
        fail(412,'KleverKey hat die gewünschte Mitgliedschaft oder die unveränderten Gruppeneinstellungen nicht bestätigt. Bitte im Portal prüfen.');
    }
    $GLOBALS['checkingGroup'] = false;
    return $after;
}
