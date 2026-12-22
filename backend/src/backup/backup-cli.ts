import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ConfigError, loadConfig } from '../config/app-config';
import { findRepoRoot } from '../config/find-repo-root';
import { BackupError, runBackup } from './backup';

const target = process.argv[2];
if (!target) {
  console.error('Usage: npm run backup -- <folder for the backup, outside the project>');
  console.error('Example: npm run backup -- D:\\Backups');
  process.exit(1);
}

runBackupCli(target).catch((e: unknown) => {
  if (e instanceof BackupError || e instanceof ConfigError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
});

async function runBackupCli(parent: string): Promise<void> {
  const envFile = join(findRepoRoot(__dirname), '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const config = loadConfig(process.env, findRepoRoot(__dirname));
  // npm runs the script from backend/; INIT_CWD is where the user typed the command
  const r = await runBackup(config, resolve(process.env.INIT_CWD ?? process.cwd(), parent));
  const mb = (r.bytes / 1024 / 1024).toFixed(1);
  console.log(`Backup written to ${r.folder}`);
  console.log(`${r.documents} documents, ${r.files} PDF files, ${mb} MB.`);
}
