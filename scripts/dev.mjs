import { spawn } from 'child_process';

const children = [];

function run(name, args) {
  const proc = spawn('npm', args, {
    stdio: 'inherit',
    shell: true,
  });
  children.push(proc);
  proc.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return proc;
}

run('server', ['--prefix', 'server', 'run', 'dev']);
run('client', ['--prefix', 'client', 'run', 'dev']);

process.on('SIGINT', () => {
  for (const c of children) {
    c.kill('SIGINT');
  }
  process.exit(0);
});
