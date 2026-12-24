const norm = value => String(value ?? '').trim().normalize('NFC').toLocaleLowerCase('de');
export const serial = value => String(value ?? '').trim().toUpperCase();
export const userName = user => [user.firstName, user.lastName].filter(Boolean).join(' ');
export const groupLabel = group => group.name + ' [#' + group.id + ']';
const validId = id => Number.isInteger(id) && id > 0 && id <= 2147483647;
const ids = value => [...value].sort((a,b) => a-b);
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const stable = value => Array.isArray(value) ? value.map(stable) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key,stable(value[key])])) : value;

export function nextMovement(mode,items,moves) {
  return mode === 'swap' ? (items.length ? 'issue' : 'return') : moves[0];
}

export async function collectPages(read, pageSize = 100) {
  const items = [], seen = new Set();
  let totalItems;
  for (let page = 1; page <= 200; page++) {
    const data = await read(page,pageSize);
    if (!Array.isArray(data?.items) || !Number.isSafeInteger(data.totalItems) || data.totalItems < 0 ||
        data.items.length > pageSize || (totalItems !== undefined && data.totalItems !== totalItems)) {
      throw Error('KleverKey-Liste unvollständig oder während des Abrufs verändert.');
    }
    totalItems = data.totalItems;
    for (const item of data.items) {
      if (!validId(item?.id) || seen.has(item.id)) throw Error('KleverKey-Liste enthält ungültige oder doppelte IDs.');
      items.push(item);
      seen.add(item.id);
    }
    if (items.length === totalItems) return {totalItems,items};
    if (!data.items.length || items.length > totalItems) break;
  }
  throw Error('KleverKey-Liste konnte nicht vollständig geladen werden.');
}

export function groupIds(userId, groups) {
  if (!groups.every(g => validId(g.id) && typeof g.name === 'string' && g.name.trim() &&
      Array.isArray(g.users) && g.users.every(u => validId(u?.id)))) throw Error('KleverKey-Gruppenliste unvollständig.');
  return ids(groups.filter(g => g.users.some(u => u.id === userId)).map(g => g.id));
}

function permissionState(userId, permissions) {
  if (!permissions.every(p => validId(p?.id) && validId(p?.user?.id) && validId(p?.lock?.id))) {
    throw Error('KleverKey-Einzelberechtigungen unvollständig.');
  }
  return permissions.filter(p => p.user.id === userId && p.permissionStatus !== 4 && !p.accessGroupId && !p.accessGroup && !p.managedByAccessGroup)
    .map(p => stable({id:p.id,lock:p.lock.id,type:p.permissionTypeRequested ?? p.permissionTypeSet,
      time:p.permissionTimeProfileRequested ?? p.permissionTimeProfileSet,
      options:p.permissionOptionsRequested ?? p.permissionOptionsSet,notifications:p.isNotificationEnabled}))
    .sort((a,b) => a.id-b.id);
}

function cardBySerial(cards, value) {
  const matches = cards.filter(c => serial(c.deviceHexId) === value);
  if (matches.length > 1) throw Error('KleverKey-Medium nicht eindeutig.');
  return matches[0];
}
function validateState({users,cards,groups,permissions}) {
  if (!users.every(u => validId(u.id) && [1,2,3].includes(u.type) && typeof u.firstName === 'string' && typeof u.lastName === 'string') ||
      !cards.every(c => validId(c.id) && typeof c.deviceHexId === 'string' && c.deviceHexId.trim() &&
        (c.user == null || validId(c.user.id)))) throw Error('KleverKey-Benutzerliste oder Medienliste unvollständig.');
  groupIds(null,groups);
  permissionState(null,permissions);
}

export function bookingActions(intent) {
  const {person,old,next,prior,desired,groupNames,retained} = intent;
  const actions = [];
  if (next?.register) actions.push((next.register.kind === 'generic' ? 'Generische Smartcard registrieren' : 'Originales KleverKey-Medium übernehmen') + ' · ' + next.serial + ' · ' + next.register.name);
  if (old) actions.push('Bisheriges Medium entziehen · ' + old.serial);
  if (next?.assigned) actions.push('Bestehende Zuordnung übernehmen · '+next.serial+' · '+userName(person));
  else if (next) actions.push((person.id ? 'Medium zuweisen' : 'Verwalteten Benutzer anlegen und Medium zuweisen') + ' · ' +
    userName(person) + (person.id ? ' [#'+person.id+']' : '') + ' · ' + next.serial + ' · ' + next.name);
  for (const group of groupNames) {
    const verb = desired.includes(group.id) ? (prior.includes(group.id) ? 'Zutrittsgruppe erhalten' : 'Zutrittsgruppe hinzufügen') : 'Zutrittsgruppe entziehen';
    actions.push(verb + ' · ' + groupLabel(group));
  }
  actions.push('Einzelberechtigungen erhalten · ' + retained.length);
  if (old?.loss) actions.push('Verlust im lokalen Bestand dokumentieren · physischer Sperrstatus separat');
  return actions;
}

export function planKleverKey(tx, items, state, {organization, mode, userId, registration, groupEdited = item => !!item?.permissions?.length, lost = () => false} = {}) {
  const errors = [];
  const actions = [];
  if (!items.length) return {errors,actions};
  try {
    validateState(state);
    const {users,cards,groups,permissions} = state;
    const incoming = items.filter(i => i.movement === 'issue');
    const outgoing = items.filter(i => ['return','loss'].includes(i.movement) && i.condition !== 'Nicht zurückgegeben');
    if (items.some(i => !['issue','return','loss','missing'].includes(i.movement))) throw Error('Diese KleverKey-Bewegung wird nicht unterstützt.');
    if (incoming.length > 1 || outgoing.length > 1) throw Error('KleverKey erlaubt nur ein Medium pro Benutzer.');
    if (!incoming.length && !outgoing.length) return {errors,actions};
    const person = tx.people.person;
    const candidates = users.filter(u => norm(userName(u)) === norm(person.name));
    if (candidates.length > 1 && !userId) return {errors,actions,candidates};
    const user = userId ? candidates.find(u => u.id === userId) : candidates[0];
    if (userId && !user) throw Error('Ausgewählter Benutzer passt nicht mehr zur Person.');
    if (user?.type === 3) throw Error('KleverKey-Dienstbenutzer können keine Medien erhalten oder zurückgeben.');
    const held = cards.filter(c => user && c.user?.id === user.id);
    if (held.length > 1) throw Error('Mehrere vorhandene Medien gemeldet. Bitte Zuordnung klären.');
    const old = outgoing[0], next = incoming[0];
    const oldSerial = old && serial(old.serial), newSerial = next && serial(next.serial);
    const oldCard = old && oldSerial && cardBySerial(cards,oldSerial);
    const newCard = next && newSerial && cardBySerial(cards,newSerial);
    if (next && (!newSerial || newSerial === oldSerial)) throw Error('Bitte eine andere eindeutige Mediennummer für die Ausgabe angeben.');
    if (next && (next.condition === 'Verloren' || lost(newSerial))) throw Error('Dieses Medium ist im Bestand als verloren dokumentiert.');
    if (next && newCard?.user && newCard.user.id!==user?.id) {
      const holder=users.find(entry=>entry.id===newCard.user.id)??newCard.user;
      throw Error('Medium '+newSerial+' ist bereits '+(userName(holder)||'dem Benutzer')+' [#'+holder.id+'] zugeordnet.');
    }
    const assigned=!!(next&&user&&newCard?.user?.id===user.id);
    const swapAlreadyCompleted = old?.movement === 'return' && assigned && oldCard && oldCard.user == null;
    if (old && (!user || !oldCard || (oldCard.user?.id !== user.id && !swapAlreadyCompleted)))
      throw Error('Rückgabe oder Verlust stimmt nicht mit der KleverKey-Zuordnung überein.');
    const previous=oldCard??(next&&!assigned?held[0]:null);
    const name = next && (next.label?.trim() || newCard?.name || newSerial);
    let register = null;
    if (next && !newCard) {
      if (!registration || registration.serial !== newSerial) return {errors,actions,unknown:newSerial};
      if (!['generic','claim'].includes(registration.kind) || !/^[0-9A-F]{1,64}$/.test(newSerial) ||
          !registration.name?.trim() || [...registration.name].length > 40) throw Error('Registrierung erfordert eine gültige Hex-UID und einen Namen mit höchstens 40 Zeichen.');
      register = {kind:registration.kind,name:registration.name};
    }
    const parts = person.name.trim().split(/\s+/);
    const firstName = person.firstName?.trim() || parts.slice(0,-1).join(' ');
    const lastName = person.lastName?.trim() || parts.at(-1);
    if (!user && (!firstName || !lastName || firstName.length > 300 || lastName.length > 300)) throw Error('Zum Anlegen eines Benutzers sind Vorname und Nachname erforderlich.');
    const prior = groupIds(user?.id,groups);
    const selected = (next?.permissions ?? old?.permissions ?? []).map(label => {
      const tagged=label.match(/\[#([1-9]\d*)\]$/);
      const match = groups.filter(g => tagged ? g.id === Number(tagged[1]) : g.name === label);
      if (match.length !== 1) throw Error('Zutrittsgruppe fehlt oder ist mehrdeutig · ' + label);
      return match[0].id;
    });
    const desired = old?.movement==='loss' ? prior :
      next ? ids(new Set((previous||assigned)&&groupEdited(next) ? selected : [...prior,...selected])) :
      groupEdited(old) ? ids(new Set(selected)) : prior;
    if(desired.length>500||prior.length>500)throw Error('Zu viele KleverKey-Zutrittsgruppen für eine einzelne Buchung.');
    const affected = ids(new Set([...prior,...desired]));
    const groupNames = groups.filter(g => affected.includes(g.id)).sort((a,b) => a.id-b.id).map(g => ({id:g.id,name:g.name}));
    const retained = permissionState(user?.id,permissions);
    const intent = {version:1,automaticGroups:true,organization,mode,transaction:tx.id,person:user ? {id:user.id,type:user.type,firstName:user.firstName,lastName:user.lastName} : {id:null,type:2,firstName,lastName},
      candidates:ids(candidates.map(u => u.id)),old:previous ? {id:previous.id,serial:serial(previous.deviceHexId),loss:old?.movement === 'loss',...(old?{}:{implicit:true})} : null,
      next:next ? {id:newCard?.id ?? null,serial:newSerial,name,register,...(assigned?{assigned:true}:{})} : null,prior,desired,groupNames,retained};
    return {errors,actions:bookingActions(intent),intent};
  } catch (error) {
    return {errors:[error.message],actions:[]};
  }
}

export const sameIntent = equal;
export const bookingClosed = b => ['success','manualClosed','discarded'].includes(b?.status);
export const statuses = {
  manualClosed: 'Manuell abgeschlossen (nicht API-verifiziert)', discarded: 'Verworfen (keine weiteren API-Aktionen)',
  none:'Nicht erforderlich', simulation:'Simulation erfolgreich', pending:'Ausführung ausstehend',
  running:'Überprüfung erforderlich', success:'Erfolgreich ausgeführt und überprüft',
  partial:'Teilweise ausgeführt', failed:'Fehlgeschlagen', review:'Überprüfung erforderlich'
};
const sync = value => value === true ? 'Synchronisation bestätigt' : value === false ? 'Synchronisation ausstehend' : 'Synchronisationsstatus unbekannt';

class ReviewError extends Error {}
function requireState(condition, message) { if (!condition) throw new ReviewError(message); }

export async function executeBooking(booking, {read,write,save,allowed,lost,onStage=()=>{}}) {
  const intent = booking.intent;
  if (intent?.version !== 1 || intent.mode !== 'production' || !allowed(intent) || bookingClosed(booking)) return booking;
  const progress = {...booking.progress};
  let activeStep = '';
  let lastState;
  const update = async (status,message='',synchronization='') => {
    booking = {...booking,status,message,synchronization,progress:{...progress},updated:new Date().toISOString()};
    await save(booking);
  };
  const load = async () => {
    if (!allowed(intent)) throw new ReviewError('Arbeitsbereich gesperrt oder Produktivmodus beendet.');
    const state = await read();
    validateState(state);
    const {person,old,next,retained,groupNames,prior,desired} = intent;
    const incoming = next && cardBySerial(state.cards,next.serial);
    const outgoing = old && cardBySerial(state.cards,old.serial);
    let uid = person.id ?? progress.userId ?? null;
    if (person.id === null && uid === null && incoming?.user && progress.create) {
      const match = state.users.find(u => u.id === incoming.user.id);
      if (match?.type === 2 && norm(userName(match)) === norm(userName(person))) {
        uid = match.id;
        progress.userId = uid;
      }
    }
    if (person.id !== null) {
      const matches = state.users.filter(u => norm(userName(u)) === norm(userName(person)));
      requireState(equal(ids(matches.map(u => u.id)),intent.candidates),'Die bestätigte Benutzerzuordnung hat sich verändert.');
    }
    if (uid !== null) {
      const current = state.users.find(u => u.id === uid);
      requireState(current && current.type === person.type && norm(userName(current)) === norm(userName(person)), 'Die bestätigte Person wurde verändert.');
    } else {
      requireState(!state.users.some(u => norm(userName(u)) === norm(userName(person))), 'Es gibt inzwischen einen Namensgleichstand. Bitte Benutzerzuordnung prüfen.');
    }

    requireState(!next || !incoming || (next.id ?? progress.cardId ?? incoming.id) === incoming.id, 'ID des neuen Mediums hat sich geändert.');
    requireState(!next || !next.id || !!incoming, 'Das bestätigte neue Medium fehlt.');
    requireState(!next || next.id || !incoming || !!progress.register, 'Das neue Medium wurde zwischenzeitlich registriert.');
    if (incoming && next && !next.id && progress.register) progress.cardId = incoming.id;
    const assigned = uid !== null && incoming?.user?.id === uid;
    if (incoming?.user && !assigned) {
      const holder=state.users.find(u=>u.id===incoming.user.id)??incoming.user;
      throw new ReviewError('Das neue Medium ist bereits '+(userName(holder)||'einer anderen Person')+' [#'+holder.id+'] zugeordnet.');
    }
    requireState(!next?.assigned || assigned,'Die bestätigte Zuordnung des neuen Mediums ist nicht mehr vorhanden.');
    requireState(!old || (uid !== null && outgoing?.id === old.id &&
      (outgoing.user?.id === uid || (outgoing.user == null && (progress.detach || assigned)))),
      'Zuordnung des bisherigen Mediums hat sich geändert.');
    requireState(!uid || state.cards.every(c => c.user?.id !== uid || [old?.id,incoming?.id].includes(c.id)), 'Die Person besitzt inzwischen ein anderes Medium.');
    if (progress.detach === 'done') requireState(outgoing?.user == null, 'Das bereits entzogene Medium wurde erneut zugeordnet.');
    if (progress.assign === 'done' || progress.create === 'done') requireState(incoming?.user?.id === uid, 'Das überprüfte neue Medium ist nicht mehr zugeordnet.');
    lastState = {uid,incoming,outgoing};
    const membership = groupIds(uid,state.groups);
    const currentPermissions=permissionState(uid,state.permissions);
    requireState(retained.every(permission=>currentPermissions.some(current=>equal(current,permission))),
      'Die bestätigten Einzelberechtigungen haben sich verändert.');
    const adjustable=new Set(groupNames.map(group=>group.id));
    if(intent.automaticGroups)requireState(membership.every(id=>adjustable.has(id)),
      'Die Gruppenmitgliedschaften dieser Person haben sich seit der Bestätigung verändert.');
    lastState = {uid,incoming,outgoing,membership};
    return lastState;
  };

  const step = async (key, reached, request) => {
    activeStep = key;
    let state = await load();
    if (reached(state)) {
      progress[key] = 'done';
      await update('running');
      return;
    }
    if (progress[key] === 'attempted' && ['create','register'].includes(key)) {
      throw new ReviewError('Die Anlage war nicht eindeutig überprüfbar. Vor einer erneuten Anlage muss der Betreiber den Zustand in KleverKey klären.');
    }
    if (!allowed(intent)) throw new ReviewError('Arbeitsbereich gesperrt oder Produktivmodus beendet.');
    onStage(key.startsWith('group-')?'groups':key);
    progress[key] = 'attempted';
    await update('running');
    try {
      await write(request(state));
    } catch (error) {
      if (error.manual) {
        progress[key]='manual';
        throw new ReviewError(error.message);
      }
      if (error.definitive) progress[key] = 'rejected';
      state = await load();
      if (!reached(state)) throw error;
    }
    if (!reached(await load())) throw new ReviewError('Die Änderung ist im erneuten API-Abruf noch nicht bestätigt.');
    progress[key] = 'done';
    await update('running');
  };

  try {
    requireState(!Object.entries(progress).some(([key,value]) => value === 'manual' && !key.startsWith('group-')),'Eine Änderung erfordert einen manuellen Abgleich in KleverKey.');
    requireState(!intent.next || !lost(intent.next.serial), 'Das neue Medium ist im lokalen Bestand als verloren erfasst.');
    await load();
    if (intent.next?.register) await step('register',s => !!s.incoming,() => ({action:intent.next.register.kind,uid:intent.next.serial,name:intent.next.register.name}));
    if (intent.old) await step('detach',s => s.outgoing?.user == null,s => ({action:'detach',userId:s.uid,deviceId:s.outgoing.id}));
    if (intent.next && intent.person.id === null) {
      await step('create',s => !!s.uid && s.incoming?.user?.id === s.uid,s => ({
        action:'create',firstName:intent.person.firstName,lastName:intent.person.lastName,deviceId:s.incoming.id,name:intent.next.name,
        ...(intent.automaticGroups&&intent.desired.length?{accessGroupIds:intent.desired}:{})
      }));
    } else if (intent.next && !intent.next.assigned) {
      await step('assign',s => s.incoming?.user?.id === s.uid,s => ({
        action:'assign',managed:intent.person.type === 2,userId:s.uid,deviceId:s.incoming.id,name:intent.next.name
      }));
    }
    if(intent.automaticGroups)for(const id of ids(new Set([...intent.prior,...intent.desired]))){
      const member=intent.desired.includes(id);
      await step('group-'+id,s=>s.membership.includes(id)===member,
        s=>({action:'group',groupId:id,userId:s.uid,member}));
    }
    onStage('verify');
    const final = await load();
    if(intent.next)requireState(final.uid !== null && final.incoming?.user?.id === final.uid,'Die Zuordnung des neuen Mediums ist nicht bestätigt.');
    const manualGroups = !equal(final.membership,intent.desired);
    const notice = [
      intent.next && 'Neues Medium: ' + sync(final.incoming?.isSynced),
      intent.old && 'Entzogenes Medium: ' + sync((final.outgoing?.isSynced === false || final.outgoing?.status === 4) ? false : undefined)
    ].filter(Boolean).join(' · ');
    if(intent.automaticGroups)requireState(!manualGroups,'Die bestätigten Zutrittsgruppen stimmen im Kontrollabruf nicht überein.');
    await update('success',manualGroups ? 'Medienänderung bestätigt. Bei diesem älteren Auftrag bleiben Gruppenänderungen manuell.' :
      'Medienzuordnung und Zustand der Zutrittsgruppen bestätigt.',notice);
  } catch (error) {
    const done = Object.values(progress).includes('done') || !!(progress.detach && lastState?.outgoing?.user == null && lastState?.outgoing) ||
      !!(progress.register && lastState?.incoming) || !!(lastState?.incoming?.user && (progress.assign || progress.create));
    const uncertain = error instanceof ReviewError || !!(activeStep && progress[activeStep] === 'attempted');
    await update(done ? 'partial' : uncertain ? 'review' : 'failed',error.message);
  }
  return booking;
}
