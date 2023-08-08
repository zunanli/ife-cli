#!/usr/bin/env node

const { checkIfeCliVersion, pullESLintCodeAndInstallNPMPackage } = require('../lib/helpers');

const { devCheckIntervals, env } = require('../config/global');
process.env.NODE_ENV = env.dev;

// 每小时定时检测@tencent/ife-cli是否存在版本
// 如存在则给出升级提示
setInterval(() => {
  checkIfeCliVersion();
}, devCheckIntervals);

// 每小时拉取团队ESLint配置工程最新代码并安装NPM依赖
setInterval(() => {
  pullESLintCodeAndInstallNPMPackage();
}, devCheckIntervals);

require('./ife-cli')();
