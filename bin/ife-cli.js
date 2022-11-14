const globalConfig = require('../config/global');
const scanner = require('../core/js-compiler/scanner');
const helpers = require('../lib/helpers');
const delAsync = require('del');

module.exports = async () => {
  helpers.nodeVersionCheck();
  helpers.setIfeCliParams();
  const { local } = global.ifeCliParams;
  const { csrEntryList, ssrEntryList } = scanner();
  const { env, clientBuildPrefix, serverBuildPrefix } = globalConfig;
  const { clientBuildDirPath, serverBuildDirPath } = global.ifeCliConstants;

  helpers.log('env:', process.env.NODE_ENV);
  helpers.log(`clean: ${clientBuildPrefix} ${serverBuildPrefix}`);
  await delAsync([clientBuildDirPath, serverBuildDirPath], { force: true });
  helpers.log('webpack compile start...');
  helpers.log('webapp js files to compile');
  helpers.log('ssr entry list:', ssrEntryList);
  helpers.log('csr entry list:', csrEntryList);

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

  const buildSuccessfullyMsg = `${process.env.NODE_ENV} environment build successfully!`;

  if (isProdEnv && !local) {
    const { uid, pwd } = global.ifeCliParams;
    if (typeof uid !== 'string') {
      helpers.log('param `-u` must be string!');
      process.exit(-1);
    }

    if (typeof pwd !== 'string') {
      helpers.log('param `-p` must be string!');
      process.exit(-1);
    }

    await require('../core/cos')(uploadFiles, uid, pwd);

    helpers.log(buildSuccessfullyMsg);
    // 为了结束COS连接需要手动调用process.exit
    process.exit(0);
  }

  helpers.log(buildSuccessfullyMsg);
  return buildSuccessfullyMsg;
};
