const globalConfig = {
  env: {
    prod: 'production',
    dev: 'development',
  },
  srcPrefix: 'src/',
  buildPrefix: 'build/',
  clientResourcePrefix: '@client/',
  clientSrcResourcePrefix: '@clientsrc/',
  clientSrcPrefix: 'client/src/',
  serverSrcPrefix: 'server/src/',
  serverBuildPrefix: 'server/build/',
  appEntryFileName: 'app',
  clientBuildPrefix: 'client/build/',
  criticialCssAssetsBuildPrefix: 'client/build/fromcc/',
  ssrViewsSrcRelativePath: 'server/src/views/',
  ssrViewsBuildRelativePath: 'server/build/views/',
  liveReloadPort: 8999,
  jsExtensionList: ['.js', '.jsx', '.ts', '.tsx'],
  svgRegexp: /\.svg$/,
  pngRegexp: /\.png$/,
  logSplitStr: '****************',
  cdnServer: '//ife.gtimg.com/',
  runAppCommandList: {
    setEnv: `export NODE_ENV=${process.env.NODE_ENV || 'development'}`,
    start: 'node ./server/build/app.js',
  },
};

globalConfig.jsExtensionRegexp = new RegExp(`(${globalConfig.jsExtensionList.join('|')})$`);

module.exports = globalConfig;
