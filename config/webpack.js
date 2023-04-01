const ImageMinimizerPlugin = require('image-minimizer-webpack-plugin');
const { projectWebpackConfig, ifeCliNodeModulesDirPath, webappNodeModulesPath } = global.ifeCliConstants;
const { clientSrcResourcePrefix, jsExtensionList, csrEntryFileNameWithoutExt } = require('./global');
const { resolveBabelPluginsAndPresetsPath } = require('../lib/helpers');

const postcssPlugins = [['postcss-preset-env']];

if (projectWebpackConfig.pxtorem) {
  postcssPlugins.push([
    'postcss-pxtorem',
    {
      ...projectWebpackConfig.pxtorem,
    },
  ]);
}

module.exports = {
  csrTarget: ['web', 'es5'],
  ssrTarget: ['node', 'es2022'],
  csrNodeModulesDirRegexp: /node_modules(?!\/@tencent\/ife)/,
  ssrNodeModulesDirRegexp: /node_modules/,
  assetsResourceExtensionRegexp: /\.(jpe?g|png|gif|svg|webp|ttf|woff|woff2|ico)$/i,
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
          resolveBabelPluginsAndPresetsPath('@babel/preset-env'),
          {
            modules: false,
          },
        ],
        resolveBabelPluginsAndPresetsPath('@babel/preset-typescript'),
        resolveBabelPluginsAndPresetsPath('@babel/preset-react'),
      ],
      compact: false,
      plugins: [],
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
  imagemin: new ImageMinimizerPlugin({
    minimizer: {
      implementation: ImageMinimizerPlugin.imageminMinify,
      options: {
        plugins: [
          ['jpegtran', { progressive: true }],
          ['optipng', { optimizationLevel: 3 }],
        ],
      },
    },
  }),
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
  csrEntryFileNameWithoutExt,
};
