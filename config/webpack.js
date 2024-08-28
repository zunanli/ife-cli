const ImageMinimizerPlugin = require('image-minimizer-webpack-plugin');
const { projectWebpackConfig, ifeCliNodeModulesDirPath, webappNodeModulesPath, isomorphicDirPath, clientBuildDirPath } =
  global.ifeCliConstants;
const {
  clientSrcResourcePrefix,
  jsExtensionList,
  csrEntryFileNameWithoutExt,
  imageDefaultCompressQuality,
} = require('./global');
const { resolveBabelPluginsAndPresetsPath, getIncludeCallback, normalizePath, getHaveHash } = require('../lib/helpers');
const webpack = require('@rspack/core');
const path = require('path');
const fs = require('fs');
const isAnimated = require('is-animated');

const postcssPlugins = [['postcss-preset-env']];
const excludeMinimizerPath = '/apng';

if (projectWebpackConfig.pxtorem) {
  postcssPlugins.push([
    'postcss-pxtorem',
    {
      ...projectWebpackConfig.pxtorem,
    },
  ]);
}

const [presetEnv, presetTypescript, presetReact] = [
  ...['@babel/preset-env', '@babel/preset-typescript', '@babel/preset-react'].map((presetItem) => {
    return resolveBabelPluginsAndPresetsPath(presetItem);
  }),
];

module.exports = {
  csrTarget: ['web', 'es5'],
  ssrTarget: ['node', 'es2022'],
  csrNodeModulesDirRegexp: /node_modules(?!\/@tencent\/ife)/,
  ssrNodeModulesDirRegexp: /node_modules/,
  moduleRule: {
    assetRuleList: [
      {
        test: /\.(jpe?g|png|gif|svg|webp|ttf|woff|woff2|ico)$/i,
        type: 'asset/resource',
        include: getIncludeCallback(false),
      },
      {
        test: /\.(jpe?g|png|svg|webp)$/i,
        type: 'asset',
        include: (path) => {
          const pathNormalized = normalizePath(path);
          return pathNormalized.indexOf('assets/svg') === -1;
        },
        parser: {
          dataUrlCondition: {
            maxSize: 5 * 1024,
          },
        },
      },
      {
        test: /\.(htm|html)$/i,
        type: 'asset/source',
      },
      {
        test: /\.(jpe?g|png)$/,
        loader: ImageMinimizerPlugin.loader,
        exclude: (path) => path.includes(excludeMinimizerPath),
        options: {
          minimizer: {
            implementation: ImageMinimizerPlugin.sharpMinify,
            filter: (source, sourcePath) => {
              const extName = path.extname(sourcePath.toLowerCase());
              return extName === '.png' && !isAnimated(fs.readFileSync(sourcePath));
            },
            options: {
              encodeOptions: {
                jpeg: {
                  // https://sharp.pixelplumbing.com/api-output#jpeg
                  quality: projectWebpackConfig.quality?.jpeg || imageDefaultCompressQuality,
                },
                // https://sharp.pixelplumbing.com/api-output#png
                png: { quality: projectWebpackConfig.quality?.png || imageDefaultCompressQuality },
              },
            },
          },
        },
      },
    ],
  },
  cssAndScssRegexp: /\.(css|scss)$/,
  externals: {
    react: 'React',
    'react-dom': 'ReactDOM',
    redux: 'Redux',
    'react-redux': 'ReactRedux',
    'redux-thunk': 'ReduxThunk',
    'react-router': 'ReactRouter',
    'react-router-dom': 'ReactRouterDOM',
    immutable: 'Immutable',
    antd: 'antd',
    ...(projectWebpackConfig.externals || {}),
  },
  babelSettings: {
    loader: 'babel-loader',
    options: {
      cacheDirectory: true,
      presets: [
        [
          presetEnv,
          {
            modules: false,
          },
        ],
        presetTypescript,
        presetReact,
      ],
      compact: false,
      plugins: [],
    },
  },
  swcTsSettings: {
    loader: 'builtin:swc-loader',
    options: {
      sourceMap: true,
      target: 'es5',
      jsc: {
        parser: {
          syntax: 'typescript',
        },
      },
    },
  },
  swcReactSettings: {
    loader: 'builtin:swc-loader',
    options: {
      sourceMap: true,
      target: 'es5',
      jsc: {
        parser: {
          syntax: 'ecmascript',
          jsx: true,
        },
        transform: {
          react: {
            pragma: 'React.createElement',
            pragmaFrag: 'React.Fragment',
            throwIfNamespace: true,
            development: false,
            useBuiltins: false,
          },
        },
      },
    },
  },
  commonStyleLoader: [
    {
      loader: 'css-loader',
      options: {
        esModule: false,
        sourceMap: false,
      },
    },
    {
      loader: 'postcss-loader',
      options: {
        postcssOptions: {
          plugins: postcssPlugins,
        },
      },
    },
    {
      loader: 'sass-loader',
      options: {
        sourceMap: false,
      },
    },
  ],
  clientScriptSRCRegexp: new RegExp(
    `src="${clientSrcResourcePrefix}(.+/${csrEntryFileNameWithoutExt})(${jsExtensionList.join('|')})"`,
    'ig',
  ),
  headerLabelRegexp: /<\/head>/i,
  assetFileHashLength: 7,
  haveHash: getHaveHash(),
  webpackDevServerPort: 9989,
  resolveLoader: {
    modules: [ifeCliNodeModulesDirPath, webappNodeModulesPath],
  },
  commonResolve: {
    modules: ['node_modules', ifeCliNodeModulesDirPath],
    extensions: jsExtensionList,
  },
  commonAlias: {
    '@isomorphic': isomorphicDirPath,
  },
  csrEntryFileNameWithoutExt,
  performance: {
    // 资源体积安全拦截机制，默认值：maxAssetSize:244KiB maxEntrypointSize:244KiB
    assetFilter(assetFilename) {
      return (
        assetFilename !== 'app.js' &&
        !assetFilename.endsWith('.map') &&
        assetFilename === '.png' &&
        !isAnimated(fs.readFileSync(clientBuildDirPath))
      );
    },
    hints: 'error',
    maxAssetSize: projectWebpackConfig.performance?.maxAssetSize || 250000,
    maxEntrypointSize: projectWebpackConfig.performance?.maxEntrypointSize || 250000,
  },
  optimization: {
    minimize: true,
    minimizer: [
      new webpack.SwcJsMinimizerRspackPlugin({
        parallel: true,
        extractComments: false,
        terserOptions: {
          compress: {
            drop_debugger: true,
          },
        },
      }),
    ],
    chunkIds: 'deterministic',
    moduleIds: 'deterministic',
  },
  experiments: {
    css: false,
  },
};
