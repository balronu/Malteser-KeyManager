import {execFileSync} from 'node:child_process';
import {readFile,mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';

const [version,output]=process.argv.slice(2);
if(!/^\d+\.\d+\.\d+$/.test(version)||!output)throw Error('Stable-Version und Ausgabeordner erforderlich.');
const source=resolve('docs',version,'HANDBUCH.md');
const directory=await mkdtemp(join(tmpdir(),'km-handbook-'));
const {stdout}=await import('node:process');
let browser;
try{
  const markdown=(await readFile(source,'utf8')).replace(/!\[([^\]]+)\]\(bilder\/([^)]+)\)/g,
    (_,caption,name)=>'!['+caption+']('+pathToFileURL(resolve('docs',version,'bilder',name))+')');
  const cover='<header><h1>Malteser KeyManager</h1><p>Version '+version+'</p><p>Installation, Bedienung und Administration</p></header>';
  const content=execFileSync('pandoc',['--from=gfm','--to=html5','--standalone','--toc','--metadata','title=Malteser KeyManager'],
    {input:markdown,encoding:'utf8'}).replace('<body>','<body>'+cover);
  const css='<style>body{font:11pt/1.45 Arial,sans-serif;color:#252126}header{break-after:page;padding-top:50mm;color:#a71732}'+
    'h1,h2,h3{color:#a71732;break-after:avoid}h2{break-before:page}nav{break-after:page}a{color:#85162a}'+
    'img{max-width:100%;max-height:105mm}figure,pre,blockquote{break-inside:avoid}'+
    'blockquote,pre{background:#f4f1f2;padding:3mm}code,td,li{overflow-wrap:anywhere}table{border-collapse:collapse;width:100%}'+
    'td,th{border:1px solid #d5ced0;padding:2mm;text-align:left}thead{display:table-header-group}</style>';
  const file=join(directory,'manual.html');
  await writeFile(file,content.replace('</head>',css+'</head>'));
  await mkdir(output,{recursive:true});
  browser=await chromium.launch();
  const page=await browser.newPage();
  await page.goto(pathToFileURL(file).href);
  await page.pdf({path:join(output,'Malteser_KeyManager_'+version+'_Handbuch.pdf'),format:'A4',tagged:true,outline:true,
    printBackground:true,displayHeaderFooter:true,headerTemplate:'<div></div>',
    footerTemplate:'<div style="width:100%;padding:0 15mm;font:9px Arial;color:#555">Malteser KeyManager · Handbuch '+version+
      ' <span style="float:right" class="pageNumber"></span></div>',margin:{top:'16mm',bottom:'17mm',left:'16mm',right:'16mm'}});
  stdout.write('Handbuch für '+version+' erstellt.\n');
}finally{
  await browser?.close();
  await rm(directory,{force:true,recursive:true});
}
