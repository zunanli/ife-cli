const fs = require('fs');
const path = require('path');
const { log, getAllFilesByDir, getScriptElements } = require('../../lib/helpers');
const globalConfig = require('../../config/global');
const { buildPrefix } = require('../../config/global');

module.exports = function () {
  const { webappDirPath } = global.ifeCliParams;

  if (!webappDirPath) {
    log('param `-w` is empty!');
    process.exit(-1);
  }

  const webappDirAbsolutePath = path.resolve(webappDirPath);
  if (!fs.existsSync(webappDirAbsolutePath)) {
    log(`can't find the webapp directory path: ${webappDirAbsolutePath}`);
    process.exit(-1);
  }

  const webappName = path.basename(webappDirAbsolutePath);
  // SSR模板目录在server/views目录下，静态资源目录在client目录
  const {
    ssrViewsSrcRelativePath,
    ssrViewsBuildRelativePath,
    serverSrcPrefix,
    serverBuildPrefix,
    appEntryFileName,
    jsExtensionRegexp,
    clientSrcResourcePrefix,
    clientBuildPrefix,
    clientSrcPrefix,
    srcPrefix,
  } = globalConfig;
  const ssrViewsSrcPath = path.join(webappDirAbsolutePath, ssrViewsSrcRelativePath);
  const csrEntryList = {};
  const ssrEntryList = {};

  const ssrEntryFilePathList = getAllFilesByDir(ssrViewsSrcPath).filter((filePath) => {
    const isJSFile = jsExtensionRegexp.test(filePath);
    const isLegalEntryFileName = path.basename(filePath, path.extname(filePath)) === 'main';
    return isJSFile && isLegalEntryFileName;
  });

  for (const ssrEntryFilePath of ssrEntryFilePathList) {
    const ssrEntryRelativePath = path.relative(ssrViewsSrcPath, ssrEntryFilePath);
    const ssrEntryKey = `${ssrViewsBuildRelativePath}${path.join(
      path.dirname(ssrEntryRelativePath),
      path.basename(ssrEntryRelativePath, path.extname(ssrEntryRelativePath)),
    )}`;

    // 一定要仔细阅读此处路径key与value的配置细节
    ssrEntryList[ssrEntryKey] = `./${ssrViewsSrcRelativePath}${ssrEntryRelativePath}`;

    const ssrTemplateContent = fs.readFileSync(ssrEntryFilePath).toString();

    const csrScriptList = getScriptElements(ssrTemplateContent);

    for (const csrScriptListItem of csrScriptList) {
      const srcAttribute = csrScriptListItem.attrs.src;
      if (!(srcAttribute && srcAttribute.startsWith(clientSrcResourcePrefix))) {
        continue;
      }

      // 一定要仔细阅读此处路径key与value的配置细节
      const csrEntryRelativePath = srcAttribute.replace(clientSrcResourcePrefix, '');
      const csrEntryRelativePathObj = path.parse(csrEntryRelativePath);
      const csrEntryRelativePathWithoutExt = path.join(csrEntryRelativePathObj.dir, csrEntryRelativePathObj.name);
      const csrEntryKey = `${clientBuildPrefix}${webappName}/${csrEntryRelativePathWithoutExt}`;
      csrEntryList[csrEntryKey] = `./${clientSrcPrefix}${csrEntryRelativePath}`;
    }
  }

  // app.js加入SSR构建
  for (const jsExtensionListItem of globalConfig.jsExtensionList) {
    const serverSrcDirPath = path.join(webappDirAbsolutePath, serverSrcPrefix);
    const appEntryFilePathWithoutExt = `${serverSrcDirPath}${appEntryFileName}`;
    const appEntryFilePath = `${appEntryFilePathWithoutExt}${jsExtensionListItem}`;

    if (fs.existsSync(appEntryFilePath)) {
      ssrEntryList[
        path.join(serverBuildPrefix, appEntryFileName)
      ] = `./${serverSrcPrefix}${appEntryFileName}${jsExtensionListItem}`;
      break;
    }
  }

  const ifeCliConstants = {};
  ifeCliConstants.webappDirPath = webappDirAbsolutePath;
  ifeCliConstants.ifeCliNodeModulesDirPath = `${__dirname}/../../node_modules/`;
  const clientDirPath = path.join(webappDirAbsolutePath, 'client');
  const serverDirPath = path.join(webappDirAbsolutePath, 'server');
  ifeCliConstants.clientDirPath = clientDirPath;
  ifeCliConstants.clientSrcDirPath = path.join(clientDirPath, srcPrefix);
  ifeCliConstants.serverSrcDirPath = path.join(serverDirPath, srcPrefix);
  ifeCliConstants.clientBuildDirPath = path.join(clientDirPath, buildPrefix);
  ifeCliConstants.serverBuildDirPath = path.join(serverDirPath, buildPrefix);
  ifeCliConstants.webappNodeModulesPath = path.join(webappDirAbsolutePath, 'node_modules');
  ifeCliConstants.clientBuildDirPath = path.join(webappDirAbsolutePath, clientBuildPrefix);
  ifeCliConstants.webappName = webappName;
  ifeCliConstants.clientBuildPrefixWithWebappName = `${clientBuildPrefix}${webappName}`;

  global.ifeCliConstants = ifeCliConstants;

  return {
    csrEntryList,
    ssrEntryList,
  };
};
