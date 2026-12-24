import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const minimazCli = path.join(root, 'node_modules', '@minimaz', 'sitekit', 'dist', 'cli', 'main.js');

// `mz serve` reads its port from the config only, so it runs from a temporary copy of it.
async function writeServeConfig(port) {
  const config = JSON.parse(await readFile(path.join(root, 'minimaz.config.json'), 'utf8'));
  config.output.dir = path.join(root, 'dist');
  config.serve.port = port;

  const folder = await mkdtemp(path.join(os.tmpdir(), 'serve-dist-'));
  await writeFile(path.join(folder, 'minimaz.config.json'), JSON.stringify(config));
  return folder;
}

async function isAnswering(port) {
  try {
    return (await fetch(`http://localhost:${port}`)).ok;
  } catch {
    return false;
  }
}

export async function startDistServer(port) {
  // A server already on the port could be serving an old build or another site.
  if (await isAnswering(port)) throw new Error(`Port ${port} is already in use`);

  const folder = await writeServeConfig(port);
  const server = spawn(process.execPath, [minimazCli, 'serve'], { cwd: folder, stdio: 'ignore' });
  const exited = new Promise((resolve) => server.once('exit', resolve));
  const stop = async () => {
    server.kill();
    await exited;
    await rm(folder, { recursive: true, force: true });
  };

  for (let i = 0; i < 50 && server.exitCode === null; i++) {
    if (await isAnswering(port)) return stop;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  await stop();
  throw new Error('Local server did not start');
}
