const { exec } = require('child_process');
const path = require('path');
const log = require('fancy-log');

/**
 *  dev 环境中执行 husky install
 */
const installHusky = () => {
  log('husky install start ...');
  exec('husky install', { cwd: path.join(process.cwd()) })
    .on('error', (err) => log(`husky install error: ${err.message}`))
    .on('exit', (code) => log(`husky install exit: ${code}`));
};

module.exports = {
  installHusky,
};
