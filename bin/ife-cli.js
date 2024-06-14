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
  isProdEnv,
} = require('../lib/helpers');
const delAsync = require('del');
const packageConfig = require('../package.json');

module.exports = async () => {
  const buildStartTime = Date.now();
  nodeVersionCheck();
  setIfeCliParams();
  const { local, webappDirPath, outputHtmlFile } = global.ifeCliParams;

  if (typeof webappDirPath !== 'string') {
    log('param `-w` is empty!');
    process.exit(-1);
  }

  const { csrEntryListAfterNormalized, ssrEntryListAfterNormalized } = scanner();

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
  log('ssr entry list:', ssrEntryListAfterNormalized);
  log('csr entry list:', csrEntryListAfterNormalized);

  const csrBuildStartTime = Date.now();

  const csrAssets = await require('../core/js-compiler/csr')({
    csrEntryListAfterNormalized,
  });

  const csrBuildEndTime = Date.now();

  log(`项目 csr 构建完成！耗时 ${csrBuildEndTime - csrBuildStartTime}ms `);

  const ssrCompilerParams = {
    ssrEntryListAfterNormalized,
  };

  ssrCompilerParams.csrEntryFileRelativePathList = csrAssets.csrEntryFileRelativePathList;
  ssrCompilerParams.csrAssetFileRelativePathList = csrAssets.csrAssetFileRelativePathList;

  const uploadFiles = await require('../core/js-compiler/ssr')(ssrCompilerParams);
  const buildEndTime = Date.now();
  log(`项目 ssr 构建完成！耗时 ${buildEndTime - csrBuildEndTime}ms `);

  log(`项目构建完成！耗时 ${buildEndTime - buildStartTime}ms `);

  const isNeedUploadBuildFilesToCDN = isProdEnv() && !local;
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

  if (isProdEnv() && outputHtmlFile) {
    runApp(webappDirAbsolutePath, async () => {
      await buildHtmlFile();
      log(`[build html file]${buildSuccessfullyMsg}`);
      killApp();
    });
  } else {
    log(buildSuccessfullyMsg);
    return { code: 0, msg: buildSuccessfullyMsg, files: uploadFiles };
  }
};
