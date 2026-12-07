import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';

const input=process.argv[2];
if(!input)throw Error('Usage: node scripts/release-snapshot.mjs /outside/repository/new-folder');
const top=execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();
const destination=path.resolve(input);
if(destination===top||destination.startsWith(top+path.sep))throw Error('Choose a directory outside the source repository.');
const current=process.cwd();
const prefix=path.relative(top,current).split(path.sep).filter(Boolean).join('/');
const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const args=prefix?['-C',top,'ls-tree','-r','-z',commit,'--',prefix+'/']:['-C',top,'ls-tree','-r','-z',commit];
const rows=execFileSync('git',args,{encoding:'utf8',maxBuffer:2*1024*1024}).split('\0').filter(Boolean);
const prefixes=['src/','tests/','public/','prompts/','docs/screenshots/','.github/workflows/'];
const files=new Set([
 'LICENSE','.env.example','.gitignore','AGENTS.md','README.md','CONTRIBUTING.md','SECURITY.md','CHANGELOG.md','ROADMAP.md',
 'package.json','package-lock.json','tsconfig.json','next.config.ts','next-env.d.ts','playwright.config.ts','vitest.config.ts',
 'docs/ARCHITECTURE.md','docs/AI_PROVIDERS.md','docs/GROK_INTEGRATION.md','docs/INSTALLATION.md','docs/LICENSE_OPTIONS.md',
 'backup.sh','restore.sh','start.sh','stop.sh',
 'scripts/backup.mjs','scripts/restore.mjs','scripts/launch.mjs','scripts/stop.mjs','scripts/server.mjs',
 'scripts/demo.ts','scripts/release-archive.py','scripts/browser-suite.mjs','scripts/release-snapshot.mjs',
]);
const macMetadata=/(?:^|\/)(?:\._[^/]*|\.DS_Store|__MACOSX|\.AppleDouble|\.LSOverride|\.Spotlight-V100|\.Trashes|\.fseventsd)(?:\/|$)/i;
const rejected=/(?:^|\/)(?:data|models|private-config|node_modules|\.runtime|\.git|\.next|backups?)(?:\/|$)|(?:^|\/)\.env(?!\.example$)|\.(?:sqlite3?|db|pem|key|log)(?:$|[-.])/i;
mkdirSync(destination,{mode:0o700});
const manifest=[];
for(const row of rows){
 const [header,name]=row.split('\t');
 const local=prefix?name.slice(prefix.length+1):name;
 if(!files.has(local)&&!prefixes.some(directory=>local.startsWith(directory)))continue;
 const [mode,type,blob]=header.split(' ');
 if(macMetadata.test(local)||rejected.test(local)||type!=='blob'||!['100644','100755'].includes(mode))throw Error('Unexpected public entry: '+local);
 const content=execFileSync('git',['-C',top,'cat-file','blob',blob],{maxBuffer:5*1024*1024});
 const out=path.join(destination,local);
 mkdirSync(path.dirname(out),{recursive:true});
 writeFileSync(out,content,{flag:'wx',mode:mode==='100755'?0o755:0o644});
 manifest.push(createHash('sha256').update(content).digest('hex')+'  '+local);
}
for(const required of ['LICENSE','README.md','package-lock.json','src/app/page.tsx','docs/screenshots/dashboard.webp']){
 readFileSync(path.join(destination,required));
}
writeFileSync(destination+'.manifest.txt',manifest.sort((a,b)=>a.slice(66).localeCompare(b.slice(66))).join('\n')+'\n',{mode:0o600,flag:'wx'});
console.log('Candidate files:',manifest.length);
