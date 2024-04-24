#!/usr/bin/env node

const { checkIfeCliVersion, pullESLintCodeAndInstallNPMPackage, checkDependenciesIsLocked } = require('../lib/helpers');

const { devCheckIntervals, env } = require('../config/global');
process.env.NODE_ENV = env.dev;

// 每小时定时检测@tencent/ife-cli是否存在版本
// 如存在则给出升级提示
setInterval(() => {
  checkIfeCliVersion();
}, devCheckIntervals);

setInterval(() => {
  // 每小时拉取团队ESLint配置工程最新代码并安装NPM依赖
  pullESLintCodeAndInstallNPMPackage();
  // 每小时检查npm依赖包版本号是否固定
  checkDependenciesIsLocked();
}, devCheckIntervals);

require('./ife-cli')();
