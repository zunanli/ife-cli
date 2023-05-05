const fs = require('fs');
const path = require('path');
const { log, setBabelSettingsOfCSR, formatLogWithWrapper, isDevEnv, isProdEnv } = require('../../lib/helpers');
const globalConfig = require('../../config/global');
const webpackCommonConfig = require('../../config/webpack');
const webpack = require('webpack');
const CaseSensitivePathsPlugin = require('case-sensitive-paths-webpack-plugin');
const TerserPlugin = require('terser-webpack-plugin');
const iconfontBuild = require('../style-compiler/iconfont');
const spritesBuild = require('../style-compiler/sprites');
const { commonResolve } = require('../../config/webpack');

module.exports = async ({ csrEntryList }) => {
  const {
    webappDirAbsolutePath,
    clientSrcDirPath,
    clientBuildDirPath,
    webappName,
    projectWebpackConfig,
    clientBuildPrefixWithWebappName,
  } = global.ifeCliConstants;
  const {
    webpackDevServerPort,
    cssAndScssRegexp,
    assetsResourceExtensionRegexp,
    commonStyleLoader,
    babelSettings,
    csrTarget,
    resolveLoader,
    imagemin,
    externals,
    assetFileHashLength,
    csrEntryFileNameWithoutExt,
  } = webpackCommonConfig;
  const assetFileNamePrefix = `[name]_[contenthash:${assetFileHashLength}]`;

  await iconfontBuild();
  await spritesBuild();

  setBabelSettingsOfCSR(webpackCommonConfig);

  const { cdnServer, jsExtensionRegexp, liveReloadPort } = globalConfig;
  const { outputHtmlFile } = global.ifeCliParams;
  const publicPath = isProdEnv() && !outputHtmlFile ? cdnServer : 'auto';

  const webpackConfig = {
    mode: process.env.NODE_ENV,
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
      publicPath,
    },
    module: {
      rules: [
        {
          test: assetsResourceExtensionRegexp,
          type: 'asset/resource',
        },
        {
          test: cssAndScssRegexp,
          use: ['style-loader', ...commonStyleLoader],
        },
        {
          test: jsExtensionRegexp,
          use: [babelSettings],
        },
      ],
    },
    plugins: [new CaseSensitivePathsPlugin()],
    target: csrTarget,
    cache: true,
    resolve: {
      ...commonResolve,
      alias: {
        '@src': clientSrcDirPath,
        '@build': path.join(clientBuildDirPath, webappName),
        ...(projectWebpackConfig.alias || {}),
      },
    },
    resolveLoader,
  };

  const generateCsrAssetsPathList = (stats) => {
    const csrAssets = Object.keys(stats.compilation.assets);
    log('webpack assets: ', csrAssets);

    // 生成静态资源映射表
    const csrEntryFileRelativePathList = csrAssets.filter(
      (assetFileRelativePath) =>
        path.extname(assetFileRelativePath) === '.js' &&
        path.basename(assetFileRelativePath).startsWith(`${csrEntryFileNameWithoutExt}_`),
    );

    const csrAssetFileRelativePathList = csrAssets.filter(
      (assetFileRelativePath) => path.extname(assetFileRelativePath) !== '.map',
    );

    return { csrEntryFileRelativePathList, csrAssetFileRelativePathList };
  };

  if (isDevEnv()) {
    const { startSSRLiveReloadWSServer } = require('../../lib/helpers');
    startSSRLiveReloadWSServer();
    const compileTemplate = require('compile-template');
    const WebpackDevServer = require('webpack-dev-server');
    const ReactRefreshWebpackPlugin = require('@pmmmwh/react-refresh-webpack-plugin');

    webpackConfig.plugins.push(
      new webpack.BannerPlugin({
        test: jsExtensionRegexp,
        banner() {
          const autorefreshHtmlRender = compileTemplate(
            fs.readFileSync(`${__dirname}/template/ssrlivereload.tpl`).toString(),
          );
          return autorefreshHtmlRender({ port: liveReloadPort });
        },
        raw: true,
        entryOnly: true,
        footer: true,
      }),
    );

    const { ie } = global.ifeCliParams;
    if (!ie) {
      webpackCommonConfig.babelSettings.options.plugins.push(require.resolve('react-refresh/babel'));
      webpackConfig.plugins.push(new ReactRefreshWebpackPlugin());
    } else {
      webpackConfig.plugins.push(
        new webpack.BannerPlugin({
          banner: () => {
            return 'if(!window.WebSocket){window.WebSocket=function(){};}';
          },
          raw: true,
          entryOnly: true,
        }),
      );
    }

    const devConfig = {
      devtool: 'inline-source-map',
      devServer: {
        hot: !ie,
        port: webpackDevServerPort,
        allowedHosts: 'auto',
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Methods': '*',
        },
      },
      watch: true,
      watchOptions: {
        poll: 200,
      },
      stats: 'none',
    };

    Object.assign(webpackConfig, devConfig);

    return new Promise((resolve, reject) => {
      new WebpackDevServer(
        webpackConfig.devServer,
        webpack(webpackConfig, (err, stats) => {
          if (err) {
            reject(err);
            return;
          }

          const wrapperLogInfo = `${webappName} csr compile`;
          const csrAssetsPathList = generateCsrAssetsPathList(stats);
          formatLogWithWrapper(wrapperLogInfo, stats.toString());
          resolve(csrAssetsPathList);
        }),
      ).start();
    });
  }

  const prodConfig = {
    externals,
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
  };

  Object.assign(webpackConfig, prodConfig);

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

        const csrAssetsPathList = generateCsrAssetsPathList(stats);
        resolve(csrAssetsPathList);
      });
    });
  });
};
