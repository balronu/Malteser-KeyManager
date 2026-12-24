import {extraHistoricalGroups,historicalRoleLabel,historicalSourceFields} from './historical-document.mjs';
import {EXTRA_FIELDS,ITEM_FIELDS,MOVEMENTS,PERSON_FIELDS,ROLE_LABELS,SPLIT_NAME_FIELDS} from './model-core.mjs';
import {el,printDate,section} from './ui.mjs';

const personFields={name:'Name',...SPLIT_NAME_FIELDS,...PERSON_FIELDS};
const rows=entries=>entries.flatMap(([label,value])=>{
  const text=Array.isArray(value)?value.join(', '):value;
  return text?.trim()?[[label,text]]:[];
});
const itemCard=item=>[
  item.typeName,
  rows(Object.entries(ITEM_FIELDS).map(([field,label])=>[label,field==='until'?printDate(item[field]):item[field]]))
];
const groups=[
  ['return','Rückgaben'],['missing','Nicht zurückgegebene Schließmedien'],['issue','Ausgaben'],
  ['loss','Verlustmeldungen'],['change','Berechtigungsänderungen'],['confirm','Bestandsbestätigungen'],['transfer','Direkte Übergaben']
];

export function signingReview(record,operationName,role,historicalSource=null) {
  const roleName=key=>historicalSource?historicalRoleLabel(historicalSource.roleMode,key):ROLE_LABELS[record.mode][key];
  const info=(title,fields)=>[title,rows(fields),[]];
  const sections=[info('Vorgang',[
    ['Gliederung',record.organization],['Ansprechpartner',record.contact],['Vorgangsart',operationName],
    ['Datum',printDate(record.date)],['Vorgangsnummer',record.id],['Vorheriger Vorgang',record.ref]
  ])];
  const people=Object.entries(record.people).flatMap(([key,person])=>{
    const values=rows(Object.entries(personFields).map(([field,label])=>[label,person[field]]));
    return values.length?[[roleName(key),values]]:[];
  });
  sections.push(['Beteiligte Personen',[],people]);
  for(const [movement,title] of groups) {
    const items=record.movements.filter(item=>item.movement===movement);
    if(items.length)sections.push([title,[],items.map(itemCard),movement]);
  }
  if(historicalSource){
    const additional=[...historicalSourceFields(historicalSource),['Nachträgliche Ergänzung',record.historicalSupplement]];
    sections.push(info('Nachträglich erstelltes Übergabeprotokoll',additional));
    const media=[...extraHistoricalGroups(record.movements)].flatMap(([label,items])=>items.map(item=>{
      const [title,values]=itemCard(item);return [title||'Schließmedium',[['Historische Bewegung',label],...values]];
    }));
    if(media.length)sections.push(['Weitere historische Schließmedien',[],media]);
  }
  if(record.stock!==null) {
    const title='Bestätigter Restbestand';
    sections.push(record.stock.length?[title,[],record.stock.map(itemCard),'stock']:info(title,[['Bestand','Keine Schließmedien verbleibend.']]));
  }
  const additional=info('Weitere Vorgangsinformationen',Object.entries(EXTRA_FIELDS).filter(([field])=>field!=='date')
    .map(([field,label])=>[label,record[field]]));
  if(additional[1].length)sections.push(additional);
  if(record.confirmation)sections.push(['Bestätigung',[],[],'',record.confirmation]);
  if(record.terms)sections.push(['Nutzungsbedingungen',[],[],'',record.terms]);
  sections.push(info('Unterschrift',[
    ['Name',record.signers[role].name],['Rolle',roleName(role)],['Datum',printDate(record.signers[role].date)]
  ]));
  return sections;
}

const text=(value,max)=>typeof value==='string'&&value.length<=max;
const list=(value,max,check)=>Array.isArray(value)&&value.length<=max&&value.every(check);
const fields=value=>list(value,20,field=>Array.isArray(field)&&field.length===2&&text(field[0],80)&&text(field[1],25000));
export const validSigningReview=value=>list(value,15,part=>Array.isArray(part)&&part.length>=3&&part.length<=5&&
  text(part[0],80)&&fields(part[1])&&list(part[2],500,card=>Array.isArray(card)&&card.length===2&&text(card[0],400)&&fields(card[1]))&&
  (part.length<4||['','stock',...Object.keys(MOVEMENTS)].includes(part[3]))&&(part.length<5||text(part[4],5000)));

function definitions(entries) {
  const node=el('dl');
  for(const [label,value] of entries)node.append(el('dt',label),el('dd',value));
  return node;
}

export function reviewView(review) {
  const view=el('div');view.className='signing-review';
  for(const [title,entries,cards,kind,note] of review) {
    const part=section(title);
    if(kind)part.dataset.movement=kind;
    if(entries.length)part.append(definitions(entries));
    if(note)part.append(el('p',note));
    if(cards.length) {
      const list=el('ol');list.className='review-cards';
      for(const [label,fields] of cards) {
        const card=el('li');card.append(el('h3',label));
        if(fields.length)card.append(definitions(fields));
        list.append(card);
      }
      part.append(list);
    }
    view.append(part);
  }
  return view;
}
