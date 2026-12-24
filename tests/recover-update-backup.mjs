// Run on a trusted administration workstation, outside a web root.
import {createDecipheriv,pbkdf2Sync} from 'node:crypto';
import {readFile,mkdir,writeFile,stat} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';

const [bundle,destination]=process.argv.slice(2);
if(!bundle||!destination||(await stat(bundle)).size>64*1048576)throw Error('Aufruf: node recover-update-backup.mjs Sicherung.json NeuerOrdner < passwortdatei');
let password='';
process.stdin.setEncoding('utf8');
for await(const chunk of process.stdin){
  password+=chunk;
  if(password.length>2048)throw Error('Das Sicherungspasswort ist zu lang.');
}
password=password.replace(/\r?\n$/,'');
const packet=JSON.parse(await readFile(bundle,'utf8'));
if(packet.format!=='km-update-backup'||packet.version!==1||packet.iterations!==600000)throw Error('Unbekanntes Sicherungsformat.');
const salt=Buffer.from(packet.salt,'base64');
const sealed=Buffer.from(packet.data,'base64');
if(salt.length!==16||sealed.length<28)throw Error('Beschädigte Sicherung.');
const key=pbkdf2Sync(password,salt,packet.iterations,32,'sha256');
const decipher=createDecipheriv('aes-256-gcm',key,sealed.subarray(0,12));
decipher.setAAD(Buffer.from('km-update-export-v1'));
decipher.setAuthTag(sealed.subarray(12,28));
const backup=JSON.parse(Buffer.concat([decipher.update(sealed.subarray(28)),decipher.final()]));
if(backup.schema!==1)throw Error('Unbekanntes Datenformat.');
const root=resolve(destination);
const outputs=[];
const allowedProgram=/^(?:(?:js|terminal|vendor)\/)?[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*\.(?:php|mjs|js|html|css|json|sig|webmanifest|png|jpg|md|LICENSE)$/;
const allowedPrivate=/^(?:(?:booking|evidence)\/)?[a-z0-9][a-z0-9._-]{0,127}$/;
for(const [area,entries] of Object.entries({program:backup.program,private:backup.private})){
  for(const [name,value] of Object.entries(entries)){
    const allowed=area==='program'?allowedProgram:allowedPrivate;
    if(!allowed.test(name))throw Error('Ungültiger Pfad in der Sicherung.');
    outputs.push([join(root,area,name),Buffer.from(area==='program'?value.data:value,'base64')]);
  }
}
process.umask(0o077);
await mkdir(root,{mode:0o700});
for(const [path,value] of outputs){
  await mkdir(dirname(path),{mode:0o700,recursive:true});
  await writeFile(path,value,{mode:0o600,flag:'wx'});
}
process.stdout.write('Sicherung in getrennte Ordner für Programm und private Daten entpackt.\n');
