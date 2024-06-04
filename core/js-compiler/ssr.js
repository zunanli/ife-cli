const path = require('path');
const webpack = require('@rspack/core');
const CaseSensitivePathsPlugin = require('case-sensitive-paths-webpack-plugin');
const { log, formatLogWithWrapper, isDevEnv, getWebpackPublicPath, getWebpackDevtool } = require('../../lib/helpers');
const nodeExternals = require('webpack-node-externals');
const globalConfig = require('../../config/global');
const webpackCommonConfig = require('../../config/webpack');
const { commonResolve } = require('../../config/webpack');

module.exports = ({ ssrEntryList, csrEntryFileRelativePathList, csrAssetFileRelativePathList }) => {
  const {
    webappDirAbsolutePath,
    clientSrcDirPath,
    serverSrcDirPath,
    webappNodeModulesPath,
    webappName,
    projectWebpackConfig,
    localIp,
    clientBuildPrefixWithWebappName,
  } = global.ifeCliConstants;
  const { jsExtensionRegexp, clientBuildPrefix, criticialCssAssetsBuildPrefix, serverBuildPrefix, cdnServer } =
    globalConfig;
  const {
    ssrNodeModulesDirRegexp,
    cssAndScssRegexp,
    moduleRule,
    commonStyleLoader,
    babelSettings,
    clientScriptSRCRegexp,
    headerLabelRegexp,
    assetFileHashLength,
    ssrTarget,
    webpackDevServerPort,
    resolveLoader,
    // performance,
    optimization,
    commonAlias,
    experiments,
  } = webpackCommonConfig;

  // 设置SSR构建策略下的`Babel Options`
  babelSettings.options.presets[0][1].targets = {
    node: 'current',
  };

  const rules = [
    ...moduleRule.assetRuleList,
    {
      test: cssAndScssRegexp,
      use: [...commonStyleLoader],
    },
    {
      test: jsExtensionRegexp,
      use: [babelSettings],
      exclude: ssrNodeModulesDirRegexp,
    },
  ];

  const ssrStaticServerPort = 6699;
  const { outputHtmlFile } = global.ifeCliParams;
  const publicPath = getWebpackPublicPath(cdnServer);
  const webpackDevtool = getWebpackDevtool();

  const webpackConfig = {
    mode: process.env.NODE_ENV,
    devtool: webpackDevtool,
    context: webappDirAbsolutePath,
    entry: ssrEntryList,
    cache: true,
    resolve: {
      ...commonResolve,
      alias: {
        ...commonAlias,
        '@clientsrc': clientSrcDirPath,
        '@src': serverSrcDirPath,
        ...(projectWebpackConfig.alias || {}),
      },
    },
    resolveLoader,
    plugins: [new CaseSensitivePathsPlugin()],
    output: {
      path: webappDirAbsolutePath,
      filename: '[name].js',
      chunkFilename: `${serverBuildPrefix}[name].chunk.js`,
      assetModuleFilename: `${criticialCssAssetsBuildPrefix}${webappName}/assets/[name]_[contenthash:${assetFileHashLength}][ext]`,
      libraryTarget: 'commonjs2',
      publicPath,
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
    experiments,
  };

  if (isDevEnv()) {
    webpackConfig.output.publicPath = `//${localIp}:${ssrStaticServerPort}/`;
    webpackConfig.module.rules.push({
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
                return `crossOrigin="anonymous" src="//${localIp}:${webpackDevServerPort}/${clientBuildPrefix}${webappName}/v1/${relativePathWithoutExt}.js"`;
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
    });

    const once = require('once');
    const open = require('open');
    const openOnce = once(open);
    const runSSRStaticServerOnce = once(() => {
      const express = require('express');
      const serveStatic = require('serve-static');
      const app = express();
      const cors = require('cors');

      app.use(cors());
      app.use(serveStatic(webappDirAbsolutePath));
      app.listen(ssrStaticServerPort);
    });

    const { runApp, triggerSSRLiveReload } = require('../../lib/helpers');
    const appPort = require(path.join(webappDirAbsolutePath, 'package.json')).port;
    const restartServer = () => {
      log('server dir has changed, now restart app.js');
      runApp(webappDirAbsolutePath, () => {
        openOnce(`http://127.0.0.1:${appPort}`);

        // 必须要等待SSR构建完成后才触发刷新页面操作
        triggerSSRLiveReload();
      });
    };

    const devServerConfig = {
      watch: true,
      watchOptions: {
        poll: 200,
      },
    };

    Object.assign(webpackConfig, devServerConfig);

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
  }

  webpackConfig.module.rules.push({
    test: jsExtensionRegexp,
    loader: 'string-replace-loader',
    options: {
      search: clientScriptSRCRegexp,
      replace(match, relativePathWithoutExt) {
        for (const assetFileRelativePath of csrEntryFileRelativePathList) {
          const csrEntryCDNPrefix = `${clientBuildPrefix}${webappName}/`;
          const isLegalRelativePath = assetFileRelativePath.startsWith(`${csrEntryCDNPrefix}${relativePathWithoutExt}`);
          if (!isLegalRelativePath) {
            continue;
          }
          if (outputHtmlFile) {
            return `src="${publicPath}${assetFileRelativePath}"`;
          }
          return `crossOrigin="anonymous" src="${cdnServer}${assetFileRelativePath}"`;
        }
        return match;
      },
    },
  });

  const prodConfig = {
    // performance, 因Rspack兼容性问题暂时注释，后续ToDo：可以在构建完成时对stats.compilation.assets进行文件大小判断，但这会增加耗时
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

      const wrapperLogInfo = `${webappName} ssr compile`;
      formatLogWithWrapper(wrapperLogInfo, stats.toString());
      if (stats.hasErrors() || stats.hasWarnings()) {
        throw new Error(`${wrapperLogInfo} error!`);
      }

      const uploadFiles = [];
      const ssrAssets = Object.keys(stats.compilation.assets);
      log('webpack assets: ', ssrAssets);

      // 生成静态资源映射表
      const ssrAssetFileRelativePathList = ssrAssets.filter(
        (assetFileRelativePath) =>
          path.extname(assetFileRelativePath) !== '.map' && !assetFileRelativePath.startsWith(serverBuildPrefix),
      );

      const assetFileRelativePathList = ssrAssetFileRelativePathList.concat(csrAssetFileRelativePathList);
      const mainJsRegex = /\/pages\/main_(.+)\.js/;
      const { appVersion } = projectWebpackConfig;
      assetFileRelativePathList.forEach((csrAssetFileRelativePath) => {
        const uploadFile = {};
        let cdnPath = `/${csrAssetFileRelativePath}`;
        // 添加版本配置逻辑
        if (appVersion && mainJsRegex.test(cdnPath)) {
          cdnPath = cdnPath.replace(
            clientBuildPrefixWithWebappName,
            `${clientBuildPrefixWithWebappName}/${appVersion}`,
          );
        }
        uploadFile[cdnPath] = path.join(webappDirAbsolutePath, csrAssetFileRelativePath);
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
