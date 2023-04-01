const globalConfig = {
  env: {
    prod: 'production',
    dev: 'development',
  },
  srcPrefix: 'src/',
  buildPrefix: 'build/',
  clientResourcePrefix: '@client/',
  clientSrcResourcePrefix: '@clientsrc/',
  clientSrcDirName: 'client',
  serverSrcDirName: 'server',
  serverBuildPrefix: 'build/server/',
  appEntryFileName: 'app',
  clientBuildPrefix: 'build/client/',
  criticialCssAssetsBuildPrefix: 'build/client/fromcc/',
  ssrViewsSrcRelativePath: 'src/server/views/',
  ssrViewsBuildRelativePath: 'build/server/views/',
  liveReloadPort: 8999,
  jsExtensionList: ['.js', '.jsx', '.ts', '.tsx'],
  svgRegexp: /\.svg$/,
  pngRegexp: /\.png$/,
  logSplitStr: '****************',
  cdnServer: '//ife.gtimg.com/',
  runAppCommandList: {
    setEnv: `export NODE_ENV=${process.env.NODE_ENV || 'development'}`,
    start: 'node ./build/server/app.js',
  },
  csrEntryFileNameWithoutExt: 'main',
};

globalConfig.jsExtensionRegexp = new RegExp(`(${globalConfig.jsExtensionList.join('|')})$`);

module.exports = globalConfig;
