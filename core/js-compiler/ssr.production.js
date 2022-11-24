const path = require('path');
const webpack = require('webpack');
const TerserPlugin = require('terser-webpack-plugin');
const CaseSensitivePathsPlugin = require('case-sensitive-paths-webpack-plugin');
const { setBabelSettingsOfSSR, formatLogWithWrapper, log } = require('../../lib/helpers');
const nodeExternals = require('webpack-node-externals');
const globalConfig = require('../../config/global');
const webpackCommonConfig = require('../../config/webpack');

module.exports = ({ ssrEntryList, csrEntryFileRelativePathList, csrAssetFileRelativePathList }) => {
  const {
    webappDirPath,
    ifeCliNodeModulesDirPath,
    clientSrcDirPath,
    serverSrcDirPath,
    webappNodeModulesPath,
    webappName,
  } = global.ifeCliConstants;
  const {
    env,
    jsExtensionRegexp,
    jsExtensionList,
    clientBuildPrefix,
    cdnServer,
    serverBuildPrefix,
    criticialCssAssetsBuildPrefix,
  } = globalConfig;
  const {
    nodeModulesDirRegexp,
    cssAndScssRegexp,
    assetsResourceExtensionRegexp,
    styleCommonLoader,
    babelSettings,
    clientScriptSRCRegexp,
    imagemin,
    assetFileHashLength,
    ssrTarget,
  } = webpackCommonConfig;

  setBabelSettingsOfSSR(webpackCommonConfig);

  const rules = [
    {
      test: assetsResourceExtensionRegexp,
      type: 'asset/resource',
    },
    {
      test: cssAndScssRegexp,
      use: [...styleCommonLoader],
    },
    {
      test: jsExtensionRegexp,
      use: [babelSettings],
      exclude: nodeModulesDirRegexp,
    },
    {
      test: jsExtensionRegexp,
      loader: 'string-replace-loader',
      options: {
        search: clientScriptSRCRegexp,
        replace(match, relativePathWithoutExt, ext) {
          for (const assetFileRelativePath of csrEntryFileRelativePathList) {
            const csrEntryCDNPrefix = `${clientBuildPrefix}${webappName}/`;
            const isLegalRelativePath = assetFileRelativePath.startsWith(
              `${csrEntryCDNPrefix}${relativePathWithoutExt}`,
            );
            const hasExt = typeof ext !== 'undefined';

            if (isLegalRelativePath && hasExt) {
              return `crossOrigin="anonymous" src="${cdnServer}${assetFileRelativePath}"`;
            }
          }

          return match;
        },
      },
    },
  ];

  const webpackConfig = {
    mode: env.prod,
    devtool: 'source-map',
    context: webappDirPath,
    entry: ssrEntryList,
    cache: true,
    resolve: {
      modules: [webappNodeModulesPath],
      extensions: jsExtensionList,
      alias: {
        '@clientsrc': clientSrcDirPath,
        '@src': serverSrcDirPath,
      },
    },
    resolveLoader: {
      modules: [ifeCliNodeModulesDirPath],
    },
    plugins: [new CaseSensitivePathsPlugin()],
    output: {
      path: webappDirPath,
      filename: '[name].js',
      chunkFilename: `${serverBuildPrefix}[name].chunk.js`,
      assetModuleFilename: `${criticialCssAssetsBuildPrefix}${webappName}/assets/[name]_[contenthash:${assetFileHashLength}][ext]`,
      libraryTarget: 'commonjs2',
      publicPath: `${cdnServer}`,
    },
    optimization: {
      minimize: true,
      minimizer: [
        new TerserPlugin({
          parallel: true,
          extractComments: false,
        }),
        imagemin,
      ],
      chunkIds: 'named',
      moduleIds: 'named',
    },
    performance: {},
    target: ssrTarget,
    externalsPresets: { node: true },
    externals: [
      nodeExternals({
        allowlist: [],
        additionalModuleDirs: [webappNodeModulesPath],
      }),
    ],
    module: {
      rules,
    },
  };

  const compiler = webpack(webpackConfig);

  return new Promise((resolve, reject) => {
    compiler.run((err, stats) => {
      if (err) {
        reject(err);
        return;
      }

      const wrapperLogInfo = `${webappName} ssr compile`;

      if (stats.hasErrors() || stats.hasWarnings()) {
        throw new Error(`${wrapperLogInfo} error!`);
      }

      formatLogWithWrapper(wrapperLogInfo, stats.toString());

      const uploadFiles = [];
      const ssrAssets = Object.keys(stats.compilation.assets);
      log('webpack assets: ', ssrAssets);

      // 生成静态资源映射表
      const ssrAssetFileRelativePathList = ssrAssets.filter(
        (assetFileRelativePath) =>
          path.extname(assetFileRelativePath) !== '.map' && !assetFileRelativePath.startsWith(serverBuildPrefix),
      );

      const assetFileRelativePathList = ssrAssetFileRelativePathList.concat(csrAssetFileRelativePathList);
      assetFileRelativePathList.forEach((csrAssetFileRelativePath) => {
        const uploadFile = {};
        const cdnPath = `/${csrAssetFileRelativePath}`;
        uploadFile[cdnPath] = path.join(webappDirPath, csrAssetFileRelativePath);
        uploadFiles.push(uploadFile);
      });

      log('uploadFiles: ', uploadFiles);

      compiler.close((err) => {
        if (err) {
          throw err;
        }

        resolve(uploadFiles);
      });
    });
  });
};
