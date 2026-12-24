<?php
declare(strict_types=1);

function updateGateLock(bool $exclusive) {
    $root=serverDirectory();
    $lock=@fopen(serverFile($root,'update-install.lock'),'c');
    if (!$lock||!flock($lock,($exclusive?LOCK_EX:LOCK_SH)|LOCK_NB)) {
        if ($lock) fclose($lock);
        serverError(503,'Der KeyManager wird gerade gewartet. Der lokale Arbeitsbereich bleibt geöffnet.');
    }
    return $lock;
}

function updatePermit(): void {
    $lock=updateGateLock(false);
    if (is_file(serverFile(serverDirectory(),'update-active.json'))) {
        fclose($lock);
        require_once __DIR__.'/update-lib.php';
        $lock=updateGateLock(true);
        try {updateRollback();}
        catch (Throwable) {serverError(503,'Die Wiederherstellung wartet auf den Administrator. Bitte die Notfallseite öffnen.');}
        finally {fclose($lock);}
        $lock=updateGateLock(false);
    }
    // Held until response completion, including all provider requests.
    $GLOBALS['kmUpdateRequestLock']=$lock;
}

function updateBookingActivity(): void {
    serverWrite(serverFile(serverDirectory(),'update-booking-at'),(string)time());
}
