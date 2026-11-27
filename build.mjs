import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const appDir = resolve(root, 'frontend-angular');
const distDir = resolve(root, 'dist');

execSync('npm exec -- ng build --base-href /app/', { cwd: appDir, stdio: 'inherit' });

rmSync(distDir, { recursive: true, force: true });
mkdirSync(resolve(distDir, 'app'), { recursive: true });
cpSync(resolve(root, 'landing'), distDir, { recursive: true });
cpSync(resolve(appDir, 'dist', 'frontend-angular', 'browser'), resolve(distDir, 'app'), {
  recursive: true,
});
