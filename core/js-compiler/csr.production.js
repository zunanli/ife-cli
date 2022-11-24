const path = require('path');
const { log, setBabelSettingsOfCSR, formatLogWithWrapper } = require('../../lib/helpers');
const globalConfig = require('../../config/global');
const webpackCommonConfig = require('../../config/webpack');
const webpack = require('webpack');
const TerserPlugin = require('terser-webpack-plugin');
const CaseSensitivePathsPlugin = require('case-sensitive-paths-webpack-plugin');
const iconfontBuild = require('../style-compiler/iconfont');
const spritesBuild = require('../style-compiler/sprites');

module.exports = async ({ csrEntryList }) => {
  const {
    webappDirPath,
    ifeCliNodeModulesDirPath,
    clientSrcDirPath,
    clientBuildDirPath,
    webappNodeModulesPath,
    webappName,
    clientBuildPrefixWithWebappName,
  } = global.ifeCliConstants;
  const { env, cdnServer, jsExtensionRegexp, jsExtensionList } = globalConfig;
  const {
    nodeModulesDirRegexp,
    cssAndScssRegexp,
    assetsResourceExtensionRegexp,
    externals,
    styleCommonLoader,
    babelSettings,
    csrTarget,
    imagemin,
    assetFileHashLength,
  } = webpackCommonConfig;
  const assetFileNamePrefix = `[name]_[contenthash:${assetFileHashLength}]`;

  await iconfontBuild();
  await spritesBuild();

  setBabelSettingsOfCSR(webpackCommonConfig);

  const webpackConfig = {
    mode: env.prod,
    devtool: 'source-map',
    context: webappDirPath,
    entry: csrEntryList,
    output: {
      path: webappDirPath,
      crossOriginLoading: 'anonymous',
      filename: `${assetFileNamePrefix}.js`,
      hashFunction: 'sha256',
      hashDigest: 'hex',
      chunkFilename: `${clientBuildPrefixWithWebappName}/${assetFileNamePrefix}.chunk.js`,
      assetModuleFilename: `${clientBuildPrefixWithWebappName}/assets/${assetFileNamePrefix}[ext]`,
      publicPath: `${cdnServer}`,
    },
    optimization: {
      minimize: true,
      minimizer: [
        new TerserPlugin({
          parallel: true,
          extractComments: false,
          terserOptions: {
            compress: {
              drop_console: true,
              drop_debugger: true,
              pure_funcs: ['console.log'],
            },
          },
        }),
        imagemin,
      ],
      chunkIds: 'named',
      moduleIds: 'named',
    },
    externals,
    module: {
      rules: [
        {
          test: assetsResourceExtensionRegexp,
          type: 'asset/resource',
        },
        {
          test: cssAndScssRegexp,
          use: ['style-loader', ...styleCommonLoader],
        },
        {
          test: jsExtensionRegexp,
          use: [babelSettings],
          exclude: nodeModulesDirRegexp,
        },
      ],
    },
    plugins: [new CaseSensitivePathsPlugin()],
    performance: {},
    target: csrTarget,
    cache: true,
    resolve: {
      modules: [ifeCliNodeModulesDirPath, webappNodeModulesPath],
      extensions: jsExtensionList,
      alias: {
        '@src': clientSrcDirPath,
        '@build': path.join(clientBuildDirPath, webappName),
      },
    },
    resolveLoader: {
      modules: [ifeCliNodeModulesDirPath],
    },
  };

  const compiler = webpack(webpackConfig);

  return new Promise((resolve, reject) => {
    compiler.run((err, stats) => {
      if (err) {
        reject(err);
        return;
      }

      const wrapperLogInfo = `${webappName} csr compile`;

      if (stats.hasErrors() || stats.hasWarnings()) {
        throw new Error(`${wrapperLogInfo} error!`);
      }

      formatLogWithWrapper(wrapperLogInfo, stats.toString());

      compiler.close((err) => {
        if (err) {
          throw err;
        }

        const csrAssets = Object.keys(stats.compilation.assets);
        log('webpack assets: ', csrAssets);

        // 生成静态资源映射表
        const csrEntryFileRelativePathList = csrAssets.filter(
          (assetFileRelativePath) =>
            path.extname(assetFileRelativePath) === '.js' && path.basename(assetFileRelativePath).startsWith('main_'),
        );

        const csrAssetFileRelativePathList = csrAssets.filter(
          (assetFileRelativePath) => path.extname(assetFileRelativePath) !== '.map',
        );

        resolve({ csrEntryFileRelativePathList, csrAssetFileRelativePathList });
      });
    });
  });
};
