#!/usr/bin/env node

const { log, checkIfeCliVersion, pullESLintCodeAndInstallNPMPackage } = require('../lib/helpers');
// 进程级异常处理
process.on('uncaughtException', (e) => {
  log('uncaughtException', e);
});

process.on('unhandledRejection', (e) => {
  log('unhandledRejection', e);
});

const globalConfig = require('../config/global');
process.env.NODE_ENV = globalConfig.env.dev;

// 每小时定时检测@tencent/ife-cli是否存在版本
// 如存在则给出升级提示
setInterval(() => {
  checkIfeCliVersion();
}, 3600000);

// 每小时拉取团队ESLint配置工程最新代码并安装NPM依赖
setInterval(() => {
  pullESLintCodeAndInstallNPMPackage();
}, 3600000);

require('./ife-cli')();
