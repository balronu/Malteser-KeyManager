import {printDate} from './ui.mjs';
import {extraHistoricalGroups,historicalRoleLabel,historicalSourceFields} from './historical-document.mjs';
import {PDF_MARK, ATTACHMENT_NAME, attachmentStream, qrMatrix} from './formats.mjs';
import {ITEM_FIELDS, PERSON_FIELDS, MOVEMENTS, EXTRA_FIELDS, itemQRValue, SPLIT_NAME_FIELDS, attachmentRecord, feature} from './model-core.mjs';

const WIDTH=595, HEIGHT=842, LEFT=42, RIGHT=553, BODY_WIDTH=511, BOTTOM=56;
const extraAnsi = new Map(Array.from('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ').map((ch,i)=>[ch,[128,130,131,132,133,134,135,136,137,138,139,140,142,145,146,147,148,149,150,151,152,153,154,155,156,158,159][i]]));
const ansi=ch=>extraAnsi.get(ch)??((ch.codePointAt(0)<256&&ch.codePointAt(0)>=32)?ch.codePointAt(0):undefined);
const hex=value=>Array.from(value,ch=>ansi(ch).toString(16).padStart(2,'0')).join('');
const pt = value => Number(value.toFixed(3));
const dateText=printDate;
function canvas(width,height) {
  const cv=document.createElement('canvas');
  cv.width=width;
  cv.height=height;
  return cv;
}
function pdfWriter(record,previewPages) {
  const objects=[null];
  const add=object=>(objects.push(object),objects.length-1);
  const attachment=record?add(attachmentStream(record)):null;
  const spec=attachment?add('<< /Type /Filespec /F ('+ATTACHMENT_NAME+') /UF ('+ATTACHMENT_NAME+') /EF << /F '+attachment+' 0 R >> >>'):null;
  const tree=add('');
  const font=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const bold=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const pages=[];
  let commands=[],images=[],paint=[];
  const previewImages=new Map();
  const measure=canvas(1,1).getContext('2d');
  function image(source) {
    const w=source.naturalWidth??source.width, h=source.naturalHeight??source.height;
    const scale=Math.min(1,1600/Math.max(w,h)), width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
    const cv=canvas(width,height),ctx=cv.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,width,height);ctx.drawImage(source,0,0,width,height);
    const sourceURL=cv.toDataURL('image/jpeg',.92);
    const data=atob(sourceURL.split(',')[1]);
    const id=add(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n${data}\nendstream`);
    if(previewPages)previewImages.set(id,sourceURL);
    return id;
  }
  function drawImage(id,x,y,w,h) {
    const name='Im'+id;
    if (!images.some(i=>i===id)) images.push(id);
    commands.push(`q ${pt(w)} 0 0 ${pt(h)} ${pt(x)} ${pt(y)} cm /${name} Do Q`);
    if(previewPages) {
      const url=previewImages.get(id);
      paint.push(async ctx=>{
        const img=new Image();img.src=url;await img.decode();
        ctx.drawImage(img,x,HEIGHT-y-h,w,h);
      });
    }
  }
  function drawText(value,x,y,size=10,strong=false) {
    if (Array.from(value).some(ch=>ansi(ch)===undefined)) {
      measure.font=`${strong?'bold ':''}${size}px Arial`;
      const width=Math.max(1,Math.ceil(measure.measureText(value).width+2)), height=size+6;
      const cv=canvas(width*3,height*3),ctx=cv.getContext('2d');
      ctx.scale(3,3);ctx.fillStyle='white';ctx.fillRect(0,0,width,height);
      ctx.fillStyle='#222';ctx.font=measure.font;ctx.fillText(value,0,size+1);
      drawImage(image(cv),x,y-5,width,height);
      return;
    }
    if(previewPages)paint.push(ctx=>{
      ctx.fillStyle='#212121';ctx.font=`${strong?'bold ':''}${size}px Arial, sans-serif`;
      ctx.fillText(value,x,HEIGHT-y);
    });
    commands.push(`0.13 g BT /${strong?'B':'F'} ${size} Tf 1 0 0 1 ${pt(x)} ${pt(y)} Tm <${hex(value)}> Tj ET`);
  }
  function wrap(value,width,size=10,strong=false) {
    measure.font=`${strong?'bold ':''}${size}px Arial`;
    const lines=[];
    for (const paragraph of String(value).split(/\r?\n/)) {
      let line='';
      for(const token of paragraph.split(/\s+/).filter(Boolean)) {
        const candidate=line?line+' '+token:token;
        if (measure.measureText(candidate).width<=width-4) {line=candidate;continue;}
        if (line) lines.push(line);
        line='';
        for (const ch of token) {
          if (measure.measureText(line+ch).width>width-4&&line) {lines.push(line);line='';}
          line+=ch;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  function qr(matrix,x,top,width) {
    const {size,dark}=matrix,unit=width/(size+8);
    if(previewPages)paint.push(ctx=>{
      ctx.fillStyle='#fff';ctx.fillRect(x,HEIGHT-top,width,width);
      ctx.fillStyle='#000';ctx.beginPath();
      for(let r=0;r<size;r++)for(let c=0;c<size;c++)
        if(dark(r,c))ctx.rect(x+(c+4)*unit,HEIGHT-top+(r+4)*unit,unit,unit);
      ctx.fill();
    });
    commands.push(`1 g ${pt(x)} ${pt(top-width)} ${pt(width)} ${pt(width)} re f\n0 g`);
    for (let r=0;r<size;r++) {
      let c=0;
      while(c<size) {
        if (!dark(r,c)) {c++;continue;}
        const start=c;
        while(c<size&&dark(r,c)) c++;
        commands.push(`${pt(x+(start+4)*unit)} ${pt(top-(r+5)*unit)} ${pt((c-start)*unit)} ${pt(unit)} re`);
      }
    }
    commands.push('f');
  }
  function finish() {
    const content=commands.join('\n');
    const stream=add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    pages.push(add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Resources << /Font << /F ${font} 0 R /B ${bold} 0 R >> /XObject << ${images.map(id=>'/Im'+id+' '+id+' 0 R').join(' ')} >> >> /Contents ${stream} 0 R >>`));
    if(previewPages) {
      const draw=paint;
      previewPages.push(async()=>{
        const cv=canvas(WIDTH*2,HEIGHT*2),ctx=cv.getContext('2d');
        ctx.scale(2,2);ctx.fillStyle='white';ctx.fillRect(0,0,WIDTH,HEIGHT);
        for(const command of draw)await command(ctx);
        return cv;
      });
    }
    commands=[];images=[];paint=[];
  }
  function save() {
    objects[tree]=`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map(id=>id+' 0 R').join(' ')}] >>`;
    const names=spec?` /Names << /EmbeddedFiles << /Names [(${ATTACHMENT_NAME}) ${spec} 0 R] >> >>`:'';
    const root=add(`<< /Type /Catalog /Pages ${tree} 0 R${names} >>`);
    const parts=[record?PDF_MARK:'%PDF-1.7\n'];
    const offsets=[];
    let position=parts[0].length;
    for(const [index,object] of objects.entries()) {
      if (!index) continue;
      offsets.push(position);
      const part=`${index} 0 obj\n${object}\nendobj\n`;
      parts.push(part);
      position+=part.length;
    }
    parts.push(`xref\n0 ${objects.length}\n0000000000 65535 f \n`+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+
      `trailer\n<< /Size ${objects.length} /Root ${root} 0 R >>\nstartxref\n${position}\n%%EOF\n`);
    return new Blob(parts.map(part=>Uint8Array.from(part,ch=>ch.charCodeAt(0))),{type:'application/pdf'});
  }
  function box(x,y,w,h) {
    commands.push(`0.94 g ${pt(x)} ${pt(y)} ${pt(w)} ${pt(h)} re f`);
    if(previewPages)paint.push(ctx=>{ctx.fillStyle='#f0f0f0';ctx.fillRect(x,HEIGHT-y-h,w,h);});
  }
  function rule(y,red=false) {
    commands.push(`${red?'0.71 0.06 0.15 RG 2':'0.8 G 0.5'} w ${LEFT} ${pt(y)} m ${RIGHT} ${pt(y)} l S`);
    if(previewPages)paint.push(ctx=>{
      ctx.strokeStyle=red?'#b50f26':'#ccc';ctx.lineWidth=red?2:.5;
      ctx.beginPath();ctx.moveTo(LEFT,HEIGHT-y);ctx.lineTo(RIGHT,HEIGHT-y);ctx.stroke();
    });
  }
  return {image,drawImage,drawText,wrap,qr,finish,save,box,rule};
}

const shortId=id=>id?'KM-'+id.slice(-8,-4)+'-'+id.slice(-4):'';
export async function buildPDF({record,profile,signatures,transactionQR,qrOmitted=false,qrReduced=false,qrModeLabel='',previewPages,reissued=false,historicalSource=null}) {
  const writer=pdfWriter(feature(profile,'attachment')?attachmentRecord(record,profile):null,previewPages);
  const op=profile.operations[record.mode], options=profile.pdf;
  let y=0,page=0,repeat='';
  const logo=new Image();
  logo.src=profile.logo||'malteser-logo.jpg';
  await logo.decode();
  const logoId=writer.image(logo);
  function closePage() {
    writer.rule(39);
    writer.drawText('Malteser KeyManager | '+dateText(record.date),LEFT,25,8);
    writer.drawText('Seite '+page,505,25,8);
    writer.finish();
  }
  function startPage() {
    page++;
    const scale=Math.min(143/logo.naturalWidth,37/logo.naturalHeight);
    const w=logo.naturalWidth*scale,h=logo.naturalHeight*scale;
    writer.drawImage(logoId,RIGHT-w,812-h,w,h);
    let orgY=805;
    if(options.organization)for(const line of writer.wrap(record.organization,350,10,true)) {
      writer.drawText(line,LEFT,orgY,10,true);orgY-=13;
    }
    if(options.contact&&record.contact)for(const line of writer.wrap('Ansprechpartner: '+record.contact,350,9)) {
      writer.drawText(line,LEFT,orgY,9);orgY-=11;
    }
    const headerY=Math.min(770,orgY-5);
    writer.rule(headerY,true);
    y=headerY-20;
    for(const line of writer.wrap(op.title,BODY_WIDTH,page===1?17:13,true)) {
      writer.drawText(line,LEFT,y,page===1?17:13,true);y-=20;
    }
    if(reissued){
      writer.drawText('Nachträglich erstelltes Übergabeprotokoll',LEFT,y+4,10,true);y-=13;
      for(const line of writer.wrap('Ursprünglicher Vorgang: '+(record.id||'nicht erfasst')+'  |  Datum: '+(dateText(record.date)||'nicht erfasst'),BODY_WIDTH,8)){
        writer.drawText(line,LEFT,y,8);y-=11;
      }
    } else {
      writer.drawText('Vorgang '+shortId(record.id)+'  |  '+dateText(record.date),LEFT,y+4,9);
      y-=9;
    }
    if(repeat) header(repeat);
  }
  function space(height) {
    if(y-height<BOTTOM) {closePage();startPage();}
  }
  function header(title,width=BODY_WIDTH) {
    writer.box(LEFT,y-17,width,17);
    writer.drawText(title,LEFT+6,y-12,10,true);
    y-=22;
  }
  function heading(title,need=15,width=BODY_WIDTH) {space(22+need);header(title,width);}
  function lines(value,width=BODY_WIDTH,size=9,strong=false) {
    return writer.wrap(value,width,size,strong).map(line=>({line,size,strong,height:size+3}));
  }
  function row({line,size,strong,height},x=LEFT) {
    space(height);writer.drawText(line,x,y-size,size,strong);y-=height;
  }
  function paragraph(value,opts={}) {
    for(const line of lines(value,opts.width,opts.size,opts.strong))row(line,opts.x);
  }
  const valueOf=value=>Array.isArray(value)?value.join(', '):value;
  const labeled=(label,value)=>value?label+': '+value:'';
  const compact=values=>values.filter(Boolean).join('  ·  ');
  startPage();
  if(record.ref)paragraph('Vorheriger Vorgang: '+shortId(record.ref),{size:8});
  const people=Object.entries(record.people).filter(([,person])=>person.name);
  if(people.length) {
    heading('Beteiligte Personen');
    for(const [role,person] of people) {
      const fields=[];
      if(op.splitNames&&options.people)for(const [key,label] of Object.entries(SPLIT_NAME_FIELDS))fields.push(labeled(label,person[key]));
      for(const [key,label] of Object.entries(PERSON_FIELDS)) {
        if(key!=='name'&&op.people[key]!=='hidden'&&(options.people||op.people[key]==='required'))fields.push(labeled(label,valueOf(person[key])));
      }
      const subline=compact(fields);
      space(subline?27:13);
      paragraph(historicalRoleLabel(historicalSource?.roleMode??record.mode,role)+': '+person.name,{strong:true});
      if(subline)paragraph(subline);
      y-=2;
    }
  }
  for(const [key,label] of Object.entries(EXTRA_FIELDS)) {
    if(key!=='date'&&record[key]&&op.fields[key]!=='hidden'&&(key!=='notes'||options.notes||op.fields[key]==='required'))
      paragraph(labeled(label,record[key]));
  }
  if(historicalSource)for(const [label,value] of historicalSourceFields(historicalSource))if(value)paragraph(labeled(label,value));
  if(record.reissue?.supplement&&options.notes)paragraph(labeled('Nachträgliche Ergänzung',record.reissue.supplement));
  y-=4;

  function itemContent(item,fullWidth,matrix) {
    const type=profile.types.find(t=>t.id===item.type);
    const values=Object.fromEntries(Object.keys(ITEM_FIELDS).map(key=>{
      const policy=type?.fields[key];
      const hidden=policy==='hidden'||(policy!=='required'&&((key==='notes'&&!options.notes)||(key==='permissions'&&!options.permissions)));
      return [key,hidden?'':key==='until'?dateText(item[key]):valueOf(item[key])];
    }));
    const qr=matrix,qrWidth=qr?Math.max(78,(qr.size+8)*1.45):0;
    const width=fullWidth-(qr?qrWidth+10:0);
    const fields=[
      ...lines(compact([item.typeName,values.label]),width,10,true),
      ...[
        ['serial','identifier'],['system','site','condition','until'],['permissions'],['notes']
      ].flatMap(keys=>{
        const text=compact(keys.map(key=>labeled(ITEM_FIELDS[key],values[key])));
        return text?lines(text,width):[];
      })
    ];
    return {qr,qrWidth,fields,height:Math.max(qrWidth,fields.reduce((sum,line)=>sum+line.height,0))};
  }
  function itemTable(title,items) {
    const all=items.map(item=>({item,matrix:options.itemQR&&itemQRValue(item)?qrMatrix(itemQRValue(item),65):null}));
    const gap=14,colWidth=(BODY_WIDTH-gap)/2,bands=[];
    for(let i=0;i<all.length;) {
      const pair=all.slice(i,i+2).map(({item,matrix})=>itemContent(item,colWidth,matrix));
      if(pair.length===2&&pair.every(block=>block.height<=110)) {
        bands.push({columns:pair,width:colWidth,height:Math.max(...pair.map(block=>block.height))});i+=2;
      } else {
        const {item,matrix}=all[i++],block=itemContent(item,BODY_WIDTH,matrix);
        bands.push({columns:[block],width:BODY_WIDTH,height:block.height});
      }
    }
    const needed=band=>band.height<=300?band.height:Math.max(band.columns[0].qrWidth,26);
    heading(title,needed(bands[0]));
    repeat=title+' (Fortsetzung)';
    for(const band of bands) {
      space(needed(band));
      const top=y,start=page;
      for(const [index,{qr,qrWidth,fields}] of band.columns.entries()) {
        y=top;
        const x=LEFT+index*(band.width+gap);
        if(qr)writer.qr(qr,x+band.width-qrWidth,top,qrWidth);
        for(const line of fields)row(line,x);
      }
      if(start===page)y=top-band.height;
      y-=7;
    }
    repeat='';
  }
  const movementGroups=[
    ['return','Rückgaben'],['missing','Nicht zurückgegebene Schließmedien'],['issue','Ausgaben'],
    ['loss','Verlustmeldungen'],['change','Berechtigungsänderungen'],['confirm','Bestandsbestätigungen'],['transfer','Direkte Übergaben']
  ];
  for(const [movement,title] of movementGroups) {
    const items=record.movements.filter(item=>item.movement===movement);
    if(items.length)itemTable(title,items);
  }
  if(historicalSource)for(const [label,items] of extraHistoricalGroups(record.movements))itemTable(label,items);
  if(record.stock!==null) {
    if(record.stock.length)itemTable('Bestätigter verbleibender Bestand',record.stock);
    else {heading('Bestätigter verbleibender Bestand');paragraph('Keine Schließmedien verbleibend.');}
    y-=2;
  }
  const signed=Object.entries(signatures).filter(([,signature])=>signature);
  const codes=transactionQR?(Array.isArray(transactionQR)?transactionQR:[transactionQR]):[];
  const qrWidth=175,sideWidth=BODY_WIDTH-qrWidth-15;
  const reducedText=feature(profile,'attachment')?'Kompakter Datensatz. Weitere Angaben im PDF-Anhang.':'Kompakter Datensatz.';
  function signLayout(width) {
    const gap=12,colWidth=signed.length?(width-gap*(signed.length-1))/signed.length:width;
    const columns=signed.map(([role,signature])=>({
      signature,
      lines:[
        ...lines(historicalRoleLabel(historicalSource?.roleMode??record.mode,role),colWidth,9,true),
        ...lines(record.signers[role].name,colWidth,9),
        ...lines(dateText(record.signers[role].date),colWidth,8)
      ]
    }));
    const textHeight=Math.max(0,...columns.map(column=>column.lines.reduce((sum,line)=>sum+line.height,0)));
    return {colWidth,gap,columns,textHeight};
  }
  const combinedSign=signLayout(sideWidth);
  const paragraphHeight=(value,width)=>value?lines(value,width).reduce((sum,line)=>sum+line.height,0):0;
  const leftHeight=22+paragraphHeight(record.confirmation,sideWidth)+(record.terms?26+paragraphHeight(record.terms,sideWidth):0)
    +5+(signed.length?22+combinedSign.textHeight+62:0);
  const rightHeight=22+paragraphHeight(qrModeLabel,qrWidth)+(qrReduced?paragraphHeight(reducedText,qrWidth):0)+qrWidth+6;
  const sideBySide=codes.length===1&&y-Math.max(leftHeight,rightHeight)>BOTTOM+4;
  const textWidth=sideBySide?sideWidth:BODY_WIDTH;
  const endTop=y;
  heading('Bestätigung',15,textWidth);
  paragraph(record.confirmation,{width:textWidth});
  if(record.terms){y-=4;heading('Nutzungsbedingungen',15,textWidth);paragraph(record.terms,{width:textWidth});}
  y-=5;

  if(signed.length) {
    const {gap,colWidth,columns,textHeight}=sideBySide?combinedSign:signLayout(textWidth);
    const imageHeight=56;
    heading('Unterschriften',textHeight+imageHeight+5,textWidth);
    for(const [index,column] of columns.entries()) {
      const x=LEFT+index*(colWidth+gap);
      let at=y;
      for(const line of column.lines) {writer.drawText(line.line,x,at-line.size,line.size,line.strong);at-=line.height;}
      const width=Math.min(colWidth-3,imageHeight*column.signature.width/column.signature.height);
      const height=width*column.signature.height/column.signature.width;
      writer.drawImage(writer.image(column.signature),x,y-textHeight-2-height,width,height);
    }
    y-=textHeight+imageHeight+6;
  }

  if(sideBySide) {
    const x=RIGHT-qrWidth;
    writer.box(x,endTop-17,qrWidth,17);
    writer.drawText('Vorgangs-QR-Code',x+6,endTop-12,10,true);
    let at=endTop-22;
    for(const value of [qrModeLabel,qrReduced?reducedText:''].filter(Boolean))for(const line of lines(value,qrWidth)) {
      writer.drawText(line.line,x,at-line.size,line.size,line.strong);at-=line.height;
    }
    writer.qr(codes[0],x,at,qrWidth);
    y=Math.min(y,at-qrWidth-6);
  } else if(codes.length) {
    for(let index=0;index<codes.length;index+=2) {
      const pair=codes.slice(index,index+2);
      heading('Vorgangs-QR-Code'+(codes.length>1?' · '+(pair.length>1?'Teile ':'Teil ')+(index+1)+(pair.length>1?' und '+(index+2):'')+' von '+codes.length:''),qrWidth+34);
      paragraph(compact([qrModeLabel,codes.length>1?'Alle Teile für den Import erfassen.':'']));
      if(qrReduced)paragraph(reducedText);
      space(qrWidth);
      pair.forEach((matrix,column)=>writer.qr(matrix,LEFT+column*(qrWidth+12),y,qrWidth));
      y-=qrWidth+6;
    }
  } else if(qrOmitted) paragraph(feature(profile,'attachment')?'Der Vorgangs-QR-Code entfällt. Für die Weiterverarbeitung das PDF importieren.':'Dieses Dokument enthält keinen Vorgangs-QR-Code oder strukturierten Anhang.');
  closePage();
  return writer.save();
}
export function buildLabels(items,{width,height,caption}) {
  if(!items.length||items.length>500||!Number.isFinite(width)||!Number.isFinite(height)||width<20||width>175||height<20||height>245) throw Error('Etikettenmaße oder Anzahl sind ungültig.');
  const writer=pdfWriter();
  const w=width*72/25.4,h=height*72/25.4;
  const cols=Math.floor((BODY_WIDTH+4)/(w+4)),rows=Math.floor((750+4)/(h+4));
  items.forEach(({value,label},index)=>{
    const matrix=qrMatrix(value,65);
    const lines=caption?writer.wrap(label,w-8,8):[];
    const size=Math.min(w-8,h-lines.length*10-8);
    if(size/(matrix.size+8)<1.15) throw Error('Etikett ist für die Kennung oder Beschriftung zu klein. Bitte Maße vergrößern.');
    const slot=index%(cols*rows),x=LEFT+slot%cols*(w+4),y=795-Math.floor(slot/cols)*(h+4);
    writer.qr(matrix,x+(w-size)/2,y-3,size);
    lines.forEach((line,i)=>writer.drawText(line,x+4,y-size-12-i*10,8));
    if(slot===cols*rows-1||index===items.length-1) writer.finish();
  });
  return writer.save();
}
