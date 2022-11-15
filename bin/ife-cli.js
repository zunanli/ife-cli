const globalConfig = require('../config/global');
const scanner = require('../core/js-compiler/scanner');
const { nodeVersionCheck, setIfeCliParams, log } = require('../lib/helpers');
const delAsync = require('del');

module.exports = async () => {
  nodeVersionCheck();
  setIfeCliParams();
  const { local } = global.ifeCliParams;
  const { csrEntryList, ssrEntryList } = scanner();
  const { env, clientBuildPrefix, serverBuildPrefix } = globalConfig;
  const { clientBuildDirPath, serverBuildDirPath } = global.ifeCliConstants;

  log('env:', process.env.NODE_ENV);
  log(`clean: ${clientBuildPrefix} ${serverBuildPrefix}`);
  await delAsync([clientBuildDirPath, serverBuildDirPath], { force: true });
  log('webpack compile start...');
  log('webapp js files to compile');
  log('ssr entry list:', ssrEntryList);
  log('csr entry list:', csrEntryList);

  const csrCompilerFilePath = `../core/js-compiler/csr.${process.env.NODE_ENV}`;
  const csrAssets = await require(csrCompilerFilePath)({
    csrEntryList,
  });

  const ssrCompilerFilePath = `../core/js-compiler/ssr.${process.env.NODE_ENV}`;
  const ssrCompilerParams = {
    ssrEntryList,
  };

  const isProdEnv = process.env.NODE_ENV === env.prod;
  if (isProdEnv) {
    // production环境下csrEntryFileRelativePathList才会有值
    ssrCompilerParams.csrEntryFileRelativePathList = csrAssets.csrEntryFileRelativePathList;
    // production环境下csrAssetFileRelativePathList才会有值
    ssrCompilerParams.csrAssetFileRelativePathList = csrAssets.csrAssetFileRelativePathList;
  }

  const uploadFiles = await require(ssrCompilerFilePath)(ssrCompilerParams);

  const isNeedUploadBuildFilesToCDN = isProdEnv && !local;
  if (isNeedUploadBuildFilesToCDN) {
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
  log(buildSuccessfullyMsg);

  return { code: 0, msg: buildSuccessfullyMsg, files: uploadFiles };
};
