const { spawn } = require('child_process');
const path = require('path');
const electron = require('electron');

// Remove ELECTRON_RUN_AS_NODE to allow electron to run properly
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electron, ['.'], {
  stdio: 'inherit',
  env,
  cwd: __dirname,
});

child.on('close', (code) => {
  process.exit(code || 0);
});
