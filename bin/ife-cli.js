const globalConfig = require('../config/global');
const scanner = require('../core/js-compiler/scanner');
const {
  nodeVersionCheck,
  setIfeCliParams,
  log,
  huskyInstall,
  runApp,
  killApp,
  buildHtmlFile,
  checkDependenciesIsLocked,
} = require('../lib/helpers');
const delAsync = require('del');
const packageConfig = require('../package.json');

module.exports = async () => {
  nodeVersionCheck();
  // 检查npm依赖包版本号是否固定
  checkDependenciesIsLocked();
  setIfeCliParams();
  const { local, webappDirPath, outputHtmlFile } = global.ifeCliParams;
  if (!webappDirPath) {
    log('param `-w` is empty!');
    process.exit(-1);
  }

  const { csrEntryList, ssrEntryList } = scanner();
  const { webappDirAbsolutePath, clientBuildDirPath, serverBuildDirPath } = global.ifeCliConstants;
  const isIfeDev = require.main.filename.endsWith(packageConfig.bin['ife-dev']);
  // ife-dev启动的时候先强制安装husky
  if (isIfeDev) {
    await huskyInstall(webappDirAbsolutePath);
  }
  const { clientBuildPrefix, serverBuildPrefix } = globalConfig;

  log('env:', process.env.NODE_ENV);
  log(`clean: ${clientBuildPrefix} ${serverBuildPrefix}`);
  await delAsync([clientBuildDirPath, serverBuildDirPath], { force: true });
  log('webpack compile start...');
  log('webapp js files to compile');
  log('ssr entry list:', ssrEntryList);
  log('csr entry list:', csrEntryList);

  const csrCompilerFilePath = `../core/js-compiler/csr-${process.env.NODE_ENV}`;
  const csrAssets = await require(csrCompilerFilePath)({
    csrEntryList,
  });

  const ssrCompilerFilePath = `../core/js-compiler/ssr-${process.env.NODE_ENV}`;
  const ssrCompilerParams = {
    ssrEntryList,
  };

  const isProdEnv = process.env.NODE_ENV === globalConfig.env.prod;
  if (isProdEnv) {
    // production环境下csrEntryFileRelativePathList才会有值
    ssrCompilerParams.csrEntryFileRelativePathList = csrAssets.csrEntryFileRelativePathList;
    // production环境下csrAssetFileRelativePathList才会有值
    ssrCompilerParams.csrAssetFileRelativePathList = csrAssets.csrAssetFileRelativePathList;
  }

  const uploadFiles = await require(ssrCompilerFilePath)(ssrCompilerParams);

  const isNeedUploadBuildFilesToCDN = isProdEnv && !local;
  // 纯静态项目无需上传静态资源文件至CDN
  if (isNeedUploadBuildFilesToCDN && !outputHtmlFile) {
    const { uid, pwd } = global.ifeCliParams;
    if (typeof uid !== 'string') {
      log('param `-u` must be string!');
      process.exit(-1);
    }

    if (typeof pwd !== 'string') {
      log('param `-p` must be string!');
      process.exit(-1);
    }

    await require('../core/cos')(uploadFiles, uid, pwd);

    setTimeout(() => {
      // 为了结束COS连接需要手动调用process.exit(0)，调用间隔：3秒
      process.exit(0);
    }, 3000);
  }

  const buildSuccessfullyMsg = `${process.env.NODE_ENV} environment build successfully!`;

  if (isProdEnv && outputHtmlFile) {
    runApp(webappDirAbsolutePath, async () => {
      await buildHtmlFile();
      log(`[build html file]${buildSuccessfullyMsg}`);
      killApp();
    });
  } else {
    const buildSuccessfullyMsg = `${process.env.NODE_ENV} environment build successfully!`;
    log(buildSuccessfullyMsg);
    return { code: 0, msg: buildSuccessfullyMsg, files: uploadFiles };
  }
};
