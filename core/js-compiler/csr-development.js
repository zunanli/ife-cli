const fs = require('fs');
const path = require('path');
const { startSSRLiveReloadWSServer, setBabelSettingsOfCSR, formatLogWithWrapper } = require('../../lib/helpers');
const globalConfig = require('../../config/global');
const webpackCommonConfig = require('../../config/webpack');
const compileTemplate = require('compile-template');
const webpack = require('webpack');
const WebpackDevServer = require('webpack-dev-server');
const CaseSensitivePathsPlugin = require('case-sensitive-paths-webpack-plugin');
const ReactRefreshWebpackPlugin = require('@pmmmwh/react-refresh-webpack-plugin');
const iconfontBuild = require('../style-compiler/iconfont');
const spritesBuild = require('../style-compiler/sprites');

module.exports = async ({ csrEntryList }) => {
  startSSRLiveReloadWSServer();

  const {
    webappDirAbsolutePath,
    ifeCliNodeModulesDirPath,
    clientSrcDirPath,
    clientBuildDirPath,
    webappNodeModulesPath,
    webappName,
    projectWebpackConfig,
    clientBuildPrefixWithWebappName,
  } = global.ifeCliConstants;
  const { webpackDevServerPort } = webpackCommonConfig;
  const {
    csrNodeModulesDirRegexp,
    cssAndScssRegexp,
    assetsResourceExtensionRegexp,
    styleCommonLoader,
    babelSettings,
    csrTarget,
    externals,
  } = webpackCommonConfig;

  await iconfontBuild();
  await spritesBuild();

  setBabelSettingsOfCSR(webpackCommonConfig);

  const { ie } = global.ifeCliParams;
  if (!ie) {
    webpackCommonConfig.babelSettings.options.plugins.push(require.resolve('react-refresh/babel'));
  }

  const { env, jsExtensionRegexp, jsExtensionList, liveReloadPort } = globalConfig;

  const webpackConfig = {
    mode: env.dev,
    devtool: 'inline-source-map',
    context: webappDirAbsolutePath,
    entry: csrEntryList,
    output: {
      path: webappDirAbsolutePath,
      filename: '[name].js',
      assetModuleFilename: `${clientBuildPrefixWithWebappName}/assets/[name]-[hash:5][ext]`,
      chunkFilename: `${clientBuildPrefixWithWebappName}/[name]-[hash:5].chunk.js`,
      publicPath: 'auto',
    },
    optimization: {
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
          exclude: csrNodeModulesDirRegexp,
        },
      ],
    },
    plugins: [
      new CaseSensitivePathsPlugin(),
      new webpack.BannerPlugin({
        banner: () => {
          const autorefreshHtmlRender = compileTemplate(
            fs.readFileSync(`${__dirname}/template/ssrlivereload.tpl`).toString(),
          );
          return autorefreshHtmlRender({ port: liveReloadPort });
        },
        raw: true,
        entryOnly: true,
        footer: true,
      }),
    ],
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

  if (!ie) {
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

  return new Promise((resolve, reject) => {
    new WebpackDevServer(
      webpackConfig.devServer,
      webpack(webpackConfig, (err, stats) => {
        if (err) {
          reject(err);
          return;
        }

        const wrapperLogInfo = `${webappName} csr compile`;
        formatLogWithWrapper(wrapperLogInfo, stats.toString());
        resolve();
      }),
    ).start();
  });
};
