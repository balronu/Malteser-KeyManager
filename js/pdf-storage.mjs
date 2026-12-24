import {download} from './ui.mjs';

export async function savePDFFile(directory, result) {
  if (!directory) {
    download(result.blob,result.filename);
    return {fallback:true,name:result.filename};
  }
  if (await directory.queryPermission({mode:'readwrite'}) !== 'granted') {
    throw Error('Der PDF-Zielordner ist nicht freigegeben. Bitte in den Einstellungen erneut freigeben oder PDF herunterladen.');
  }
  const save = async () => {
    const base=result.filename.replace(/\.pdf$/i,'');
    for(let index=0;index<1000;index++) {
      const name=index===0?result.filename:base+' ('+(index+1)+').pdf';
      try {await directory.getFileHandle(name);continue;}
      catch(error){if(error.name!=='NotFoundError')throw error;}
      const handle=await directory.getFileHandle(name,{create:true});
      const file=await handle.getFile();
      if(file.size!==0)continue;
      try {
        const writer=await handle.createWritable();
        try {await writer.write(result.blob);await writer.close();}
        catch(error){await writer.abort().catch(()=>{});throw error;}
      } catch(error) {
        const current=await handle.getFile().catch(()=>null);
        if(current?.size===0)await directory.removeEntry(name).catch(()=>{});
        throw error;
      }
      return {fallback:false,name};
    }
    throw Error('Zu viele gleichnamige PDFs im Zielordner.');
  };
  return globalThis.navigator?.locks ? navigator.locks.request('km-pdf-directory',save) : save();
}
