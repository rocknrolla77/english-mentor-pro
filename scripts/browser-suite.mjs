import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const specs=readdirSync('tests/e2e').filter(name=>name.endsWith('.spec.ts')).sort();
for(const name of specs){
 const run=spawnSync(process.execPath,['node_modules/@playwright/test/cli.js','test','tests/e2e/'+name,'--output','test-results/'+name.replace('.spec.ts','')],
  {stdio:'inherit',env:process.env});
 if(run.error)throw run.error;
 if(run.status!==0)process.exitCode=1;
}
