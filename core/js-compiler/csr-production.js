const path = require('path');
const { log, setBabelSettingsOfCSR, formatLogWithWrapper, getProjectWebpackConfig } = require('../../lib/helpers');
const globalConfig = require('../../config/global');
const webpackCommonConfig = require('../../config/webpack');
const webpack = require('webpack');
const TerserPlugin = require('terser-webpack-plugin');
const CaseSensitivePathsPlugin = require('case-sensitive-paths-webpack-plugin');
const iconfontBuild = require('../style-compiler/iconfont');
const spritesBuild = require('../style-compiler/sprites');

module.exports = async ({ csrEntryList }) => {
  const {
    webappDirAbsolutePath,
    ifeCliNodeModulesDirPath,
    clientSrcDirPath,
    clientBuildDirPath,
    webappNodeModulesPath,
    webappName,
    clientBuildPrefixWithWebappName,
    projectWebpackConfig,
  } = global.ifeCliConstants;
  const { env, cdnServer, jsExtensionRegexp, jsExtensionList } = globalConfig;
  const {
    csrNodeModulesDirRegexp,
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
    context: webappDirAbsolutePath,
    entry: csrEntryList,
    output: {
      path: webappDirAbsolutePath,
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
      chunkIds: 'deterministic',
      moduleIds: 'deterministic',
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
          exclude: csrNodeModulesDirRegexp,
        },
      ],
    },
    plugins: [new CaseSensitivePathsPlugin()],
    performance: {
      // CSR资源体积安全拦截机制，默认值：maxAssetSize:250k maxEntrypointSize:250k
      hints: 'error',
      maxAssetSize: projectWebpackConfig.performance?.maxAssetSize || 250000,
      maxEntrypointSize: projectWebpackConfig.performance?.maxEntrypointSize || 250000,
    },
    target: csrTarget,
    cache: true,
    resolve: {
      modules: [ifeCliNodeModulesDirPath, webappNodeModulesPath],
      extensions: jsExtensionList,
      alias: {
        '@src': clientSrcDirPath,
        '@build': path.join(clientBuildDirPath, webappName),
        ...(projectWebpackConfig.alias || {}),
      },
    },
    resolveLoader: {
      modules: [ifeCliNodeModulesDirPath],
    },
  };

  const { outputHtmlFile } = global.ifeCliParams;
  if (outputHtmlFile) {
    webpackConfig.devtool = false;
    webpackConfig.externals = {};
    webpackConfig.output.publicPath = 'auto';
  }

  const compiler = webpack(webpackConfig);

  return new Promise((resolve, reject) => {
    compiler.run((err, stats) => {
      if (err) {
        reject(err);
        return;
      }

      const wrapperLogInfo = `${webappName} csr compile`;
      formatLogWithWrapper(wrapperLogInfo, stats.toString());
      if (stats.hasErrors() || stats.hasWarnings()) {
        throw new Error(`${wrapperLogInfo} error!`);
      }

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
