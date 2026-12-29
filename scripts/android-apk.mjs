// Builds the APK of BitButler Developer into dist-electron. The interface is built here, the APK in
// a Docker container, so neither Java nor the Android SDK has to be installed.
// Usage: npm run dist:android
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'dist-electron');
const image = 'bitbutler-android-build';

function run(command, args, options = {}) {
  const { status, error } = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  if (error) console.error(error.message);
  if (status !== 0) process.exit(status ?? 1);
}

if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) {
  console.error('Docker is not running. Install or start it, then try again.');
  process.exit(1);
}

// npm is a .cmd file on Windows, which only starts through a shell.
run('npm run build:android', [], { shell: true });

// Read from the standard input, so that the project is not sent to Docker.
run('docker', ['build', '--tag', image, '-'], {
  input: readFileSync(path.join(import.meta.dirname, 'android-apk.Dockerfile')),
  stdio: ['pipe', 'inherit', 'inherit'],
});

mkdirSync(out, { recursive: true });
const owner = process.getuid ? ['--env', `HOST_OWNER=${process.getuid()}:${process.getgid()}`] : [];
run('docker', [
  ...['run', '--rm', '--init', ...owner],
  ...['--mount', `type=bind,source=${root},target=/src,readonly`],
  ...['--mount', `type=bind,source=${out},target=/out`],
  // Kept between builds: the SDK packages, Gradle and the libraries.
  ...['--mount', `type=volume,source=${image}-sdk,target=/opt/android-sdk`],
  ...['--mount', `type=volume,source=${image}-gradle,target=/root/.gradle`],
  ...[image, 'sh', '/src/scripts/android-apk.sh'],
]);

const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
console.log(`\nReady: ${path.join(out, `bitbutler-developer-${version}.apk`)}`);
