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
  getIncludeCallback,
} = require('../../lib/helpers');
const globalConfig = require('../../config/global');
const webpackCommonConfig = require('../../config/webpack');
const webpack = require('@rspack/core');
const CaseSensitivePathsPlugin = require('case-sensitive-paths-webpack-plugin');
const iconfontBuild = require('../style-compiler/iconfont');
const spritesBuild = require('../style-compiler/sprites');
const { commonResolve } = require('../../config/webpack');

module.exports = async ({ csrEntryListAfterNormalized }) => {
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
    moduleRule,
    commonStyleLoader,
    babelSettings,
    swcTsSettings,
    swcReactSettings,
    csrTarget,
    resolveLoader,
    externals,
    assetFileHashLength,
    csrEntryFileNameWithoutExt,
    performance,
    optimization,
    commonAlias,
    experiments,
    haveHash,
  } = webpackCommonConfig;
  const assetFileNamePrefix = `[name]${haveHash ? `_[contenthash:${assetFileHashLength}]` : ''}`;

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
    entry: csrEntryListAfterNormalized,
    output: {
      path: webappDirAbsolutePath,
      crossOriginLoading: 'anonymous',
      filename: `${assetFileNamePrefix}.js`,
      hashFunction: 'xxhash64',
      hashDigest: 'hex',
      chunkFilename: `${clientBuildPrefixWithWebappName}/${assetFileNamePrefix}.chunk.js`,
      assetModuleFilename: `${clientBuildPrefixWithWebappName}/assets/${assetFileNamePrefix}[ext]`,
      publicPath,
    },
    module: {
      rules: [
        ...moduleRule.assetRuleList,
        {
          test: /\.svg$/i,
          include: getIncludeCallback(true),
          issuer: /\.[jt]sx?$/,
          use: ['@svgr/webpack'],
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
          use: swcTsSettings,
        },
        {
          test: jsExtensionRegexp,
          use: swcReactSettings,
        },
      ],
    },
    plugins: [
      new webpack.CssExtractRspackPlugin({}),
      new CaseSensitivePathsPlugin(),
      new webpack.DefinePlugin(DefineAppEnv),
    ],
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
    experiments,
  };

  const generateCsrAssetsPathList = (stats) => {
    const csrAssets = Object.keys(stats.compilation.assets);
    log('webpack assets: ', csrAssets);

    // 生成静态资源映射表
    const csrEntryFileRelativePathList = csrAssets.filter((assetFileRelativePath) => {
      const isMain = haveHash ? `${csrEntryFileNameWithoutExt}_` : csrEntryFileNameWithoutExt;
      return (
        path.extname(assetFileRelativePath) === '.js' && path.basename(assetFileRelativePath).startsWith(`${isMain}`)
      );
    });

    const csrAssetFileRelativePathList = csrAssets.filter(
      (assetFileRelativePath) => path.extname(assetFileRelativePath) !== '.map',
    );

    return { csrEntryFileRelativePathList, csrAssetFileRelativePathList };
  };

  if (isDevEnv()) {
    const { startSSRLiveReloadWSServer } = require('../../lib/helpers');
    startSSRLiveReloadWSServer();
    const compileTemplate = require('compile-template');
    const WebpackDevServer = require('@rspack/dev-server').RspackDevServer;
    const ReactRefreshPlugin = require('@rspack/plugin-react-refresh');

    const getBannerContent = () => {
      const autorefreshHtmlRender = compileTemplate(
        fs.readFileSync(`${__dirname}/template/ssrlivereload.tpl`).toString(),
      );
      return autorefreshHtmlRender({ localIp, port: liveReloadPort });
    };

    webpackConfig.plugins.push(
      new webpack.BannerPlugin({
        test: jsExtensionRegexp,
        banner: getBannerContent(),
        raw: true,
        entryOnly: true,
        footer: true,
      }),
    );

    webpackConfig.plugins.push(new ReactRefreshPlugin());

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
        hot: true,
        port: webpackDevServerPort,
        allowedHosts: 'all',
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
