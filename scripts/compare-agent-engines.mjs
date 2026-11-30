import {readFile,writeFile} from 'node:fs/promises';
import {compareAgentEngines} from '../benchmark/agent-comparison.mjs';
const args=process.argv.slice(2),options={};
for(let i=0;i<args.length;i+=2){
 const key=args[i];
 if(!['--pipeline','--langgraph','--agents','--out','--html','--max-drop'].includes(key)||Object.hasOwn(options,key)||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Invalid option: '+key);
 options[key]=args[i+1];
}
const reports={};
for(const engine of ['pipeline','langgraph','agents']){
 if(!options['--'+engine])throw new Error('Supply --'+engine+' REPORT');
 reports[engine]=JSON.parse(await readFile(options['--'+engine],'utf8'));
}
const result=compareAgentEngines(reports,{maxDrop:options['--max-drop']===undefined?0:Number(options['--max-drop'])});
if(!options['--out'])throw new Error('Supply --out PATH');
await writeFile(options['--out'],JSON.stringify(result,null,2)+'\n');
if(options['--html']){
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const rows=Object.keys(result.engines.pipeline.metrics).map(metric=>'<tr><th>'+escape(metric)+'</th>'+Object.values(result.engines).map(e=>'<td>'+escape(e.metrics[metric]??'Unmeasured')+'</td>').join('')+'</tr>').join('');
 await writeFile(options['--html'],'<!doctype html><html lang="en"><meta charset="utf-8"><title>PageSignal benchmark</title><style>body{font:16px system-ui;margin:3rem;color:#172033}table{border-collapse:collapse}td,th{padding:12px;border:1px solid #ccd3df;text-align:left}</style><h1>PageSignal engine comparison</h1><p>'+escape(result.status)+'</p><table><thead><tr><th>Metric</th><th>Pipeline</th><th>LangGraph</th><th>Agents</th></tr></thead><tbody>'+rows+'</tbody></table><p>'+escape(result.note)+'</p></html>');
}
if(result.status==='needs_review')process.exitCode=1;
