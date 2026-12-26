// T3 and other Electron-based terminals can pass this flag into child processes.
delete process.env.ELECTRON_RUN_AS_NODE
require('node:child_process')
  .spawn(require('electron'), ['.'], { stdio: 'inherit' })
  .on('exit', (code) => (process.exitCode = code ?? 1))
