const globalConfig = require('../config/global');
const scanner = require('../core/js-compiler/scanner');
const helpers = require('../lib/helpers');
const program = require('commander');
const delAsync = require('del');

module.exports = async () => {
  program.version(require('../package').version);
  let programWithOptions = program.option('-w, --webapp-dir-path [absolute/relative path]', 'webapp directory path');

  const { env, clientBuildPrefix, serverBuildPrefix } = globalConfig;
  const isProdEnv = process.env.NODE_ENV === env.prod;

  if (process.env.NODE_ENV === env.dev) {
    programWithOptions = programWithOptions.option('-i, --ie', 'support debug for IE');
  }

  if (isProdEnv) {
    programWithOptions = programWithOptions
      .option('-l, --local', 'disable upload static files to cdn')
      .option('-u, --uid [string]', 'Rainbow userID')
      .option('-p, --pwd [string]', 'Rainbow secretKey');
  }

  programWithOptions.parse(process.argv);

  helpers.nodeVersionCheck();

  const cmdArguments = '_optionValues';
  const programArguments = program[cmdArguments];
  const { csrEntryList, ssrEntryList } = scanner(programArguments);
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

  if (isProdEnv) {
    // production环境下csrEntryFileRelativePathList才会有值
    ssrCompilerParams.csrEntryFileRelativePathList = csrAssets.csrEntryFileRelativePathList;
    // production环境下csrAssetFileRelativePathList才会有值
    ssrCompilerParams.csrAssetFileRelativePathList = csrAssets.csrAssetFileRelativePathList;
  }

  const uploadFiles = await require(ssrCompilerFilePath)(ssrCompilerParams);

  if (isProdEnv && !helpers.hasArgument(process.argv, '-l')) {
    const { uid, pwd } = programArguments;
    if (typeof uid !== 'string') {
      helpers.log('param `-u` must be string!');
      process.exit(-1);
    }

    if (typeof pwd !== 'string') {
      helpers.log('param `-p` must be string!');
      process.exit(-1);
    }

    await require('../core/cos')(uploadFiles, uid, pwd);

    // 为了结束COS连接需要手动调用process.exit
    process.exit(0);
  }
};
