const fs = require('fs');
const path = require('path');
const ip = require('ip');
const {
  log,
  getAllFilesByDir,
  getScriptElements,
  getProjectWebpackConfig,
  normalizePath,
} = require('../../lib/helpers');
const globalConfig = require('../../config/global');

module.exports = () => {
  const { webappDirPath } = normalizePath(global.ifeCliParams);
  const webappDirAbsolutePath = normalizePath(path.resolve(webappDirPath));
  if (!fs.existsSync(webappDirAbsolutePath)) {
    log(`can't find the webapp directory path: ${webappDirAbsolutePath}`);
    process.exit(-1);
  }

  const webappName = path.basename(require(path.join(webappDirAbsolutePath, 'package.json')).name);
  if (!webappName) {
    log('package.json name is empty!');
    process.exit(-1);
  }
  // SSR模板目录在server/src/views目录下，JS/CSS/图片/Iconfont等静态资源文件在client目录下
  const {
    ssrViewsSrcRelativePath,
    ssrViewsBuildRelativePath,
    serverSrcDirName,
    serverBuildPrefix,
    appEntryFileName,
    jsExtensionRegexp,
    clientSrcResourcePrefix,
    clientBuildPrefix,
    clientSrcDirName,
    srcPrefix,
  } = globalConfig;
  const srcDirPath = path.join(webappDirAbsolutePath, srcPrefix);
  const serverSrcDirPath = path.join(srcDirPath, serverSrcDirName);
  const csrEntryList = {};
  const ssrEntryList = {};

  const ssrViewsSrcPath = path.join(webappDirAbsolutePath, ssrViewsSrcRelativePath);
  const ssrEntryFileParentPath = fs.existsSync(ssrViewsSrcPath) ? getAllFilesByDir(ssrViewsSrcPath) : [];
  const ssrEntryFilePathList = ssrEntryFileParentPath.filter((filePath) => {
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
      csrEntryList[csrEntryKey] = `./${srcPrefix}${clientSrcDirName}/${csrEntryRelativePath}`;
    }
  }

  // app.js加入SSR构建
  for (const jsExtensionListItem of globalConfig.jsExtensionList) {
    const appEntryFilePathWithoutExt = `${serverSrcDirPath}/${appEntryFileName}`;
    const appEntryFilePath = `${appEntryFilePathWithoutExt}${jsExtensionListItem}`;

    if (fs.existsSync(appEntryFilePath)) {
      ssrEntryList[
        path.join(serverBuildPrefix, appEntryFileName)
      ] = `./${srcPrefix}${serverSrcDirName}/${appEntryFileName}${jsExtensionListItem}`;
      break;
    }
  }

  const ifeCliConstants = {
    localIp: `${ip.address()}`,
  };
  global.ifeCliConstants = ifeCliConstants;
  ifeCliConstants.webappDirAbsolutePath = webappDirAbsolutePath;
  const webappNodeModulesPath = path.join(webappDirAbsolutePath, 'node_modules');
  // 蓝盾流水线环境特别说明：ife-cli会在业务工程目录下安装
  ifeCliConstants.ifeCliNodeModulesDirPath = `${__dirname}/../../node_modules/`;
  ifeCliConstants.clientSrcDirPath = path.join(srcDirPath, clientSrcDirName);
  ifeCliConstants.serverSrcDirPath = serverSrcDirPath;
  ifeCliConstants.webappNodeModulesPath = webappNodeModulesPath;
  ifeCliConstants.clientBuildDirPath = path.join(webappDirAbsolutePath, clientBuildPrefix);
  ifeCliConstants.serverBuildDirPath = path.join(webappDirAbsolutePath, serverBuildPrefix);
  ifeCliConstants.isomorphicDirPath = path.join(srcDirPath, 'isomorphic');
  ifeCliConstants.webappName = webappName;
  ifeCliConstants.clientBuildPrefixWithWebappName = `${clientBuildPrefix}${webappName}`;
  ifeCliConstants.projectWebpackConfig = getProjectWebpackConfig();

  Object.keys(ifeCliConstants).forEach((ifeCliConstantsItemKey) => {
    const ifeCliConstantsItem = ifeCliConstants[ifeCliConstantsItemKey];
    if (typeof ifeCliConstantsItem === 'string') {
      ifeCliConstants[ifeCliConstantsItemKey] = normalizePath(ifeCliConstantsItem);
    }
  });

  // normalizePath for Windows/Mac
  const csrEntryListAfterNormalized = {};
  const ssrEntryListAfterNormalized = {};

  Object.keys(csrEntryList).forEach((csrEntryListItemKey) => {
    const csrEntryListItem = csrEntryList[csrEntryListItemKey];
    csrEntryListAfterNormalized[normalizePath(csrEntryListItemKey)] = normalizePath(csrEntryListItem);
  });

  Object.keys(ssrEntryList).forEach((ssrEntryListItemKey) => {
    const ssrEntryListItem = ssrEntryList[ssrEntryListItemKey];
    ssrEntryListAfterNormalized[normalizePath(ssrEntryListItemKey)] = normalizePath(ssrEntryListItem);
  });

  return {
    csrEntryListAfterNormalized,
    ssrEntryListAfterNormalized,
  };
};
