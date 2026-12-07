import {tmpdir} from 'node:os';
import {join as joinTemp} from 'node:path';
import {defineConfig} from '@playwright/test';
import {mkdtempSync} from 'node:fs';
const testData=mkdtempSync(joinTemp(tmpdir(),'emp-e2e-'));
export default defineConfig({testDir:'tests/e2e',workers:1,timeout:90000,expect:{timeout:10000},use:{baseURL:'http://127.0.0.1:3100',channel:process.env.EMP_TEST_BROWSER??(process.platform==='darwin'?'chrome':undefined),headless:true,viewport:{width:1440,height:1050},trace:'retain-on-failure'},webServer:{command:'npm run start -- --port 3100',env:{EMP_DATA_DIR:testData,EMP_SECRET_DIR:testData+'/secrets',GEMINI_API_KEY:'',XAI_API_KEY:'fixture-e2e-text-provider',EMP_ALLOW_GROK_BILLING:'1',EMP_OLLAMA_LOCAL_ONLY:'0',NEXT_TELEMETRY_DISABLED:'1',NODE_OPTIONS:'--import=./tests/fixtures/gemini-key-http.mjs'},url:'http://127.0.0.1:3100/api/health',reuseExistingServer:false,timeout:60000},reporter:[['list'],['html',{open:'never'}]]});
