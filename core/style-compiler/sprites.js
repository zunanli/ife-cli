const gulp = require('gulp');
const spritesmith = require('gulp.spritesmith');
const path = require('path');
const globalConfig = require('../../config/global');
const { log, getAllFilesByDir, checkFilePathIsExists } = require('../../lib/helpers');

module.exports = async () => {
  const { clientSrcDirPath, clientBuildDirPath, webappName } = global.ifeCliConstants;
  const { pngRegexp, env } = globalConfig;
  const spritesRelativePath = 'assets/sprites/';
  const spritesSrcDirPath = path.join(clientSrcDirPath, spritesRelativePath);
  const spritesBuildDirPath = path.join(clientBuildDirPath, webappName, spritesRelativePath);

  // 判断sprites目录是否存在
  const spritesDirExists = checkFilePathIsExists(spritesSrcDirPath);
  if (!spritesDirExists) {
    log(`no such file or directory, open: '${spritesSrcDirPath}'`);
    return;
  }

  const spritesBuild = () =>
    new Promise((resolve, reject) => {
      // 判断是否有sprites需要处理
      log('sprites build start');
      const spritesFileList = getAllFilesByDir(spritesSrcDirPath).filter((filePath) => {
        return pngRegexp.test(filePath);
      });

      if (!spritesFileList.length) {
        log('sprites dir is empty!');
        resolve();
        return;
      }

      log('spritesFileList: ', spritesFileList);
      gulp
        .src(path.join(spritesSrcDirPath, '*.png'))
        .pipe(
          spritesmith({
            imgName: 'sprite.png',
            cssName: 'sprite.scss',
            imgPath: `@build/${spritesRelativePath}sprite.png`,
            retinaSrcFilter: [path.join(spritesSrcDirPath, '*@2x.png')],
            retinaImgName: 'sprite@2x.png',
            retinaImgPath: `@build/${spritesRelativePath}sprite@2x.png`,
          }),
        )
        .pipe(gulp.dest(`${spritesBuildDirPath}`))
        .on('error', (error) => {
          log('sprites build error!');
          reject(error);
        })
        .on('end', () => {
          log('sprites build end');
          resolve();
        });
    });

  if (process.env.NODE_ENV !== env.prod) {
    const chokidar = require('chokidar');
    const lodash = require('lodash');
    const watchCallback = lodash.debounce(() => {
      spritesBuild();
    }, 300);

    chokidar
      .watch(spritesSrcDirPath, { ignoreInitial: true })
      .on('add', watchCallback)
      .on('change', watchCallback)
      .on('unlink', watchCallback);
  }

  return spritesBuild();
};
