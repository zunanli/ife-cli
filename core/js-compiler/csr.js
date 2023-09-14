const fs = require('fs');
const path = require('path');
const lodash = require('lodash');
const {
  log,
  formatLogWithWrapper,
  isDevEnv,
  getWebpackPublicPath,
  getWebpackDevtool,
  resolveBabelPluginsAndPresetsPath,
} = require('../../lib/helpers');
const globalConfig = require('../../config/global');
const webpackCommonConfig = require('../../config/webpack');
const webpack = require('webpack');
const CaseSensitivePathsPlugin = require('case-sensitive-paths-webpack-plugin');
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
    localIp,
  } = global.ifeCliConstants;
  const {
    webpackDevServerPort,
    cssAndScssRegexp,
    assetsResourceExtensionRegexp,
    commonStyleLoader,
    babelSettings,
    csrTarget,
    resolveLoader,
    externals,
    assetFileHashLength,
    csrEntryFileNameWithoutExt,
    performance,
    optimization,
    commonAlias,
  } = webpackCommonConfig;
  const assetFileNamePrefix = `[name]_[contenthash:${assetFileHashLength}]`;

  await iconfontBuild();
  await spritesBuild();

  // 设置CSR构建策略下的`Babel Options
  const babelSettingsCP = lodash.cloneDeep(babelSettings);
  babelSettingsCP.options.plugins = [
    [resolveBabelPluginsAndPresetsPath('@babel/plugin-proposal-decorators'), { legacy: true }],
  ];

  const { cdnServer, jsExtensionRegexp, liveReloadPort } = globalConfig;
  const publicPath = getWebpackPublicPath(cdnServer);
  const webpackDevtool = getWebpackDevtool();

  // IFE_APP_开头的环境变量，可以在浏览器脚本中引入，如: process.env.IFE_APP_BASEURL+ '/api/';
  const DefineAppEnv = Object.keys(process.env).reduce((env, key) => {
    const newEnv = env;
    if (key.startsWith('IFE_APP_')) {
      newEnv[`process.env.${key}`] = JSON.stringify(process.env[key]);
    }
    return newEnv;
  }, {});

  const webpackConfig = {
    mode: process.env.NODE_ENV,
    devtool: webpackDevtool,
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
        { test: /isomorphic(.+).(s?)css/i, use: 'null-loader' },
        {
          test: cssAndScssRegexp,
          use: [
            {
              loader: 'style-loader',
            },
            ...commonStyleLoader,
          ],
        },
        {
          test: jsExtensionRegexp,
          use: [babelSettingsCP],
        },
      ],
    },
    plugins: [new CaseSensitivePathsPlugin(), new webpack.DefinePlugin(DefineAppEnv)],
    target: csrTarget,
    cache: true,
    resolve: {
      ...commonResolve,
      alias: {
        ...commonAlias,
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
          return autorefreshHtmlRender({ localIp, port: liveReloadPort });
        },
        raw: true,
        entryOnly: true,
        footer: true,
      }),
    );

    const { ie } = global.ifeCliParams;
    if (!ie) {
      babelSettingsCP.options.plugins.push(require.resolve('react-refresh/babel'));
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
      output: {
        path: webappDirAbsolutePath,
        filename: '[name].js',
        assetModuleFilename: `${clientBuildPrefixWithWebappName}/assets/[name]-[contenthash:5][ext]`,
        chunkFilename: `${clientBuildPrefixWithWebappName}/[name]-[contenthash:5].chunk.js`,
        publicPath: 'auto',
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
        client: {
          overlay: false,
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
    performance,
    optimization,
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
