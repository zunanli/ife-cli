const ImageMinimizerPlugin = require('image-minimizer-webpack-plugin');
const { projectWebpackConfig, ifeCliNodeModulesDirPath, webappNodeModulesPath, isomorphicDirPath } =
  global.ifeCliConstants;
const { clientSrcResourcePrefix, jsExtensionList, csrEntryFileNameWithoutExt } = require('./global');
const { resolveBabelPluginsAndPresetsPath } = require('../lib/helpers');
const TerserPlugin = require('terser-webpack-plugin');
const webpack = require('@rspack/core');

const postcssPlugins = [['postcss-preset-env']];

if (projectWebpackConfig.pxtorem) {
  postcssPlugins.push([
    'postcss-pxtorem',
    {
      ...projectWebpackConfig.pxtorem,
    },
  ]);
}

const imagemin = new ImageMinimizerPlugin({
  minimizer: {
    implementation: ImageMinimizerPlugin.imageminMinify,
    options: {
      plugins: [
        ['jpegtran', { progressive: true }],
        ['optipng', { optimizationLevel: 3 }],
      ],
    },
  },
});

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
      },
      {
        test: /\.(jpe?g|png|svg|webp)$/i,
        type: 'asset',
        parser: {
          dataUrlCondition: {
            maxSize: 5 * 1024,
          },
        },
      },
      {
        test: /iconfont.svg/i,
        type: 'asset/resource',
      },
      {
        test: /\.(htm|html)$/i,
        type: 'asset/source',
      },
      {
        test: /\.(jpe?g|png|gif|svg)$/i,
        loader: ImageMinimizerPlugin.loader,
        enforce: 'pre',
        options: {
          minimizer: {
            implementation: ImageMinimizerPlugin.imageminMinify,
            options: {
              plugins: [
                ['jpegtran', { progressive: true }],
                ['optipng', { optimizationLevel: 3 }],
              ],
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
      // Enable source map
      sourceMap: true,
      target: 'es5',
      jsc: {
        parser: {
          syntax: 'ecmascript',
          jsx: true,
        },
        externalHelpers: true,
        preserveAllComments: false,
        transform: {
          react: {
            runtime: 'automatic',
            pragma: 'React.createElement',
            pragmaFrag: 'React.Fragment',
            throwIfNamespace: true,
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
  webpackDevServerPort: 9989,
  resolveLoader: {
    modules: [ifeCliNodeModulesDirPath, webappNodeModulesPath],
  },
  commonResolve: {
    modules: [ifeCliNodeModulesDirPath, webappNodeModulesPath],
    extensions: jsExtensionList,
  },
  commonAlias: {
    '@isomorphic': isomorphicDirPath,
  },
  csrEntryFileNameWithoutExt,
  // performance: {
  //   // 资源体积安全拦截机制，默认值：maxAssetSize:244KiB maxEntrypointSize:244KiB
  //   assetFilter(assetFilename) {
  //     return assetFilename !== 'app.js' && !assetFilename.endsWith('.map');
  //   },
  //   hints: 'error',
  //   maxAssetSize: projectWebpackConfig.performance?.maxAssetSize || 250000,
  //   maxEntrypointSize: projectWebpackConfig.performance?.maxEntrypointSize || 250000,
  // },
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
      // imagemin,
    ],
    chunkIds: 'deterministic',
    moduleIds: 'deterministic',
  },
};
