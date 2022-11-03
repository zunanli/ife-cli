const fs = require('fs');
const path = require('path');
const helpers = require('../../lib/helpers');
const globalConfig = require('../../config/global');
const { buildPrefix } = require('../../config/global');

module.exports = function (options) {
  const { webappDirPath } = options;

  if (!webappDirPath) {
    helpers.log('param `-w` is empty!');
    process.exit(-1);
  }

  if (!fs.existsSync(webappDirPath)) {
    helpers.log(`can't find the webapp directory path: ${webappDirPath}`);
    process.exit(-1);
  }

  const webappName = path.basename(webappDirPath);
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
  const ssrViewsSrcPath = path.join(webappDirPath, ssrViewsSrcRelativePath);
  const csrEntryList = {};
  const ssrEntryList = {};

  const ssrEntryFilePathList = helpers.getAllFilesByDir(ssrViewsSrcPath).filter((filePath) => {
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

    const csrScriptList = helpers.getScriptElements(ssrTemplateContent);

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
    const serverSrcDirPath = path.join(webappDirPath, serverSrcPrefix);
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
  ifeCliConstants.webappDirPath = webappDirPath;
  ifeCliConstants.ifeCliNodeModulesDirPath = `${__dirname}/../../node_modules/`;
  const clientDirPath = path.join(webappDirPath, 'client');
  const serverDirPath = path.join(webappDirPath, 'server');
  ifeCliConstants.clientDirPath = clientDirPath;
  ifeCliConstants.clientSrcDirPath = path.join(clientDirPath, srcPrefix);
  ifeCliConstants.serverSrcDirPath = path.join(serverDirPath, srcPrefix);
  ifeCliConstants.clientBuildDirPath = path.join(clientDirPath, buildPrefix);
  ifeCliConstants.serverBuildDirPath = path.join(serverDirPath, buildPrefix);
  ifeCliConstants.webappNodeModulesPath = path.join(webappDirPath, 'node_modules');
  ifeCliConstants.clientBuildDirPath = path.join(webappDirPath, clientBuildPrefix);
  ifeCliConstants.webappName = webappName;
  ifeCliConstants.clientBuildPrefixWithWebappName = `${clientBuildPrefix}${webappName}`;

  global.ifeCliConstants = ifeCliConstants;

  return {
    csrEntryList,
    ssrEntryList,
  };
};
