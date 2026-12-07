import {defineConfig} from 'vitest/config';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export default defineConfig({test:{
 include:['tests/**/*.test.ts'],fileParallelism:false,
 env:{EMP_DATA_DIR:mkdtempSync(join(tmpdir(),'emp-vitest-')),XAI_API_KEY:'',EMP_ALLOW_GROK_BILLING:'0',EMP_OLLAMA_LOCAL_ONLY:'0'},
}});
