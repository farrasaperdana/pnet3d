// Membuat paket rilis dist/pnet3d.tar.gz: isi di folder pnet3d-bridge/ (dipakai deploy/install.sh),
// tanpa node_modules, .env, layouts, dist, .git.   Jalankan: npm run pack
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = path.basename(root);
const out = path.join(root, 'dist', 'pnet3d.tar.gz');
mkdirSync(path.dirname(out), { recursive: true });
const gnu = execFileSync('tar', ['--version']).toString().includes('GNU');
const ex = ['node_modules', '.env', 'layouts', 'dist', '.git', '*.log'].flatMap(e => ['--exclude', `${base}/${e}`]);
const rename = base === 'pnet3d-bridge' ? [] : gnu ? [`--transform=s,^${base},pnet3d-bridge,`] : ['-s', `,^${base},pnet3d-bridge,`];
// jalur relatif dari folder induk (GNU tar di Windows salah membaca 'D:' sebagai host jarak jauh)
execFileSync('tar', ['-czf', `${base}/dist/pnet3d.tar.gz`, ...ex, ...rename, base], { stdio: 'inherit', cwd: path.dirname(root) });
console.log('Paket:', out);
