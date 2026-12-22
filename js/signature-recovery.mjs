import {encryptProject,decryptProject} from './project-files.mjs';

export const validRecoveryId=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export const validRecoveryVersion=value=>Number.isSafeInteger(value)&&value>=0;
export const recoveryKey=(path,id)=>'km-signature-recovery:'+path.slice(0,path.lastIndexOf('/')+1)+':'+id;

export async function readRecovery(raw,password,id) {
  if(!raw)return null;
  const envelope=JSON.parse(raw);
  if(envelope.format!=='km-encrypted')throw Error('Ungültige lokale Unterschriftssicherung.');
  const saved=await decryptProject(envelope,password);
  if(saved?.format!=='km-signature-recovery'||saved.id!==id||!validRecoveryVersion(saved.revision))
    throw Error('Die lokale Unterschriftssicherung passt nicht zur Projektdatei.');
  return saved;
}

export async function writeRecovery(password,id,revision,signatureJobs,historicalDrafts) {
  return JSON.stringify(await encryptProject({
    format:'km-signature-recovery',id,revision,signatureJobs,historicalDrafts
  },password));
}
