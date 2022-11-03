const { resolve } = require('path');
const path = require('path');
const globalConfig = require('../../config/global');
const helpers = require('../../lib/helpers');

module.exports = async () => {
  const { clientSrcDirPath, clientBuildDirPath, webappName } = global.ifeCliConstants;
  const { svgRegexp, env } = globalConfig;
  const iconfontRelativePath = 'assets/iconfont';
  const iconfontSrcDirPath = path.join(clientSrcDirPath, iconfontRelativePath);
  const iconfontBuild = async () => {
    // 判断是否有iconfont需要处理
    const svgFileList = helpers.getAllFilesByDir(iconfontSrcDirPath).filter((filePath) => {
      return svgRegexp.test(filePath);
    });

    if (!svgFileList.length) {
      helpers.log('iconfont dir is empty!');
      resolve();
      return;
    }

    helpers.log('iconfont build start');
    const svgtofont = require('ife-svgtofont');
    return svgtofont({
      src: path.join(clientSrcDirPath, iconfontRelativePath),
      dist: path.join(clientBuildDirPath, webappName, iconfontRelativePath),
      fontName: 'iconfont',
      css: {
        cssPath: '@build/assets/iconfont/',
      },
      svg2ttf: {
        ts: 2022,
      },
      svgicons2svgfont: {
        fontHeight: 1000,
        normalize: true,
      },
    })
      .then(() => {
        helpers.log('iconfont build end');
      })
      .catch((e) => {
        helpers.log('iconfont build error!', e);
      });
  };

  if (process.env.NODE_ENV !== env.prod) {
    const chokidar = require('chokidar');
    const lodash = require('lodash');
    const watchCallback = lodash.debounce(() => {
      iconfontBuild();
    }, 300);

    chokidar
      .watch(iconfontSrcDirPath, { ignoreInitial: true })
      .on('add', watchCallback)
      .on('change', watchCallback)
      .on('unlink', watchCallback);
  }

  return iconfontBuild();
};
