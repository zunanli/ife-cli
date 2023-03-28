const path = require('path');
const webpack = require('webpack');
const CaseSensitivePathsPlugin = require('case-sensitive-paths-webpack-plugin');
const { setBabelSettingsOfSSR, log, runApp, triggerSSRLiveReload, formatLogWithWrapper } = require('../../lib/helpers');
const nodeExternals = require('webpack-node-externals');
const globalConfig = require('../../config/global');
const webpackCommonConfig = require('../../config/webpack');
const once = require('once');
const open = require('open');
const openOnce = once(open);

module.exports = ({ ssrEntryList }) => {
  const {
    webappDirAbsolutePath,
    ifeCliNodeModulesDirPath,
    clientSrcDirPath,
    serverSrcDirPath,
    webappNodeModulesPath,
    webappName,
    projectWebpackConfig,
  } = global.ifeCliConstants;
  const {
    env,
    jsExtensionRegexp,
    clientBuildPrefix,
    jsExtensionList,
    criticialCssAssetsBuildPrefix,
    serverBuildPrefix,
  } = globalConfig;
  const {
    ssrNodeModulesDirRegexp,
    cssAndScssRegexp,
    assetsResourceExtensionRegexp,
    styleCommonLoader,
    babelSettings,
    clientScriptSRCRegexp,
    headerLabelRegexp,
    ssrTarget,
    webpackDevServerPort,
  } = webpackCommonConfig;
  const ssrStaticServerPort = 6699;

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
      exclude: ssrNodeModulesDirRegexp,
    },
    {
      test: jsExtensionRegexp,
      loader: 'string-replace-loader',
      options: {
        multiple: [
          {
            search: clientScriptSRCRegexp,
            replace(match, relativePathWithoutExt, ext) {
              const hasRelativePathWithoutExt = typeof relativePathWithoutExt !== 'undefined';
              const hasExt = typeof ext !== 'undefined';
              if (hasRelativePathWithoutExt && hasExt) {
                return `crossOrigin="anonymous" src="http://127.0.0.1:${webpackDevServerPort}/${clientBuildPrefix}${webappName}/${relativePathWithoutExt}.js"`;
              }
              return match;
            },
          },
          {
            search: headerLabelRegexp,
            replace(match) {
              // 开发环境注入vconsole，只在移动端实例化vconsole
              const vconsoleInitHandler = 'if(/iphone|ipad|android/ig.test(navigator.userAgent))new window.VConsole()';
              return `<script src="//ife.gtimg.com/js/lib/vconsole/3.15.0/vconsole.min.js"></script><script>${vconsoleInitHandler}</script>${match}`;
            },
          },
        ],
      },
    },
  ];

  const webpackConfig = {
    mode: env.dev,
    devtool: 'source-map',
    context: webappDirAbsolutePath,
    entry: ssrEntryList,
    cache: true,
    resolve: {
      modules: [ifeCliNodeModulesDirPath, webappNodeModulesPath],
      extensions: jsExtensionList,
      alias: {
        '@clientsrc': clientSrcDirPath,
        '@src': serverSrcDirPath,
        ...(projectWebpackConfig.alias || {}),
      },
    },
    resolveLoader: {
      modules: [ifeCliNodeModulesDirPath, webappNodeModulesPath],
    },
    plugins: [new CaseSensitivePathsPlugin()],
    output: {
      path: webappDirAbsolutePath,
      filename: '[name].js',
      assetModuleFilename: `${criticialCssAssetsBuildPrefix}${webappName}/assets/[name][ext]`,
      chunkFilename: `${serverBuildPrefix}[name].chunk.js`,
      libraryTarget: 'commonjs2',
      publicPath: `http://127.0.0.1:${ssrStaticServerPort}/`,
    },
    optimization: {
      chunkIds: 'named',
      moduleIds: 'named',
    },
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
    watch: true,
    watchOptions: {
      poll: 200,
    },
  };

  const runSSRStaticServerOnce = once(() => {
    const express = require('express');
    const serveStatic = require('serve-static');
    const app = express();
    const cors = require('cors');

    app.use(cors());
    app.use(serveStatic(webappDirAbsolutePath));
    app.listen(ssrStaticServerPort);
  });

  const appPort = require(path.join(webappDirAbsolutePath, 'package.json')).port;
  const restartServer = () => {
    log('server dir has changed, now restart app.js');
    runApp(webappDirAbsolutePath, () => {
      openOnce(`http://127.0.0.1:${appPort}`);

      // 必须要等待SSR构建完成后才触发刷新页面操作
      triggerSSRLiveReload();
    });
  };

  return new Promise((resolve, reject) => {
    webpack(webpackConfig, (err, stats) => {
      if (err) {
        reject(err);
        return;
      }

      runSSRStaticServerOnce();
      const wrapperLogInfo = `${webappName} ssr compile`;
      formatLogWithWrapper(wrapperLogInfo, stats.toString());
      restartServer();

      resolve();
    });
  });
};
