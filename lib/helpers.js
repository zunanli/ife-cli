const fs = require('fs');
const path = require('path');
const http = require('http');
const got = require('got');
const semver = require('semver');
const log = require('fancy-log');
const { execSync, exec } = require('child_process');
const program = require('commander');
const cheerio = require('cheerio');
const packageConfig = require('../package.json');
const { liveReloadPort, clientBuildPrefix, isDevopsEnv, cdnServer: globalCdnServer } = require('../config/global');

function isDevEnv() {
  const mainFileName = normalizePath(require.main.filename);
  return mainFileName.endsWith(normalizePath(packageConfig.bin['ife-dev']));
}

function isProdEnv() {
  const mainFileName = normalizePath(require.main.filename);
  return mainFileName.endsWith(normalizePath(packageConfig.bin['ife-prod']));
}

function setIfeCliParams() {
  program.version(require('../package').version);
  let programWithOptions = program.option('-w, --webapp-dir-path [absolute/relative path]', 'webapp directory path');

  if (isProdEnv()) {
    programWithOptions = programWithOptions
      .option('-o, --output-html-file', 'support output html file')
      .option('-l, --local', 'disable upload static files to cdn')
      .option('-a, --full-update-cdn', 'full update cdn files')
      .option('-u, --uid [string]', 'Rainbow userID')
      .option('-p, --pwd [string]', 'Rainbow secretKey')
      .option('-nh, --nohash', 'file output have contenthash');
  }

  programWithOptions.parse(process.argv);

  const cmdArguments = '_optionValues';
  global.ifeCliParams = program[cmdArguments];
}

/**
 * 统一路径字符串格式
 * @param path
 * @returns {string}
 */
function normalizePath(path) {
  if (typeof path === 'string') {
    return path.replace(/[\\|\\\\|//|////]/gi, '/');
  }

  return path;
}

/**
 * 根据文件夹路径获取所有文件列表
 * @param {*} dir
 * @returns
 */
function getAllFilesByDir(dir) {
  let list = [];
  const fileList = fs.readdirSync(dir);

  for (let i = fileList.length - 1; i >= 0; i--) {
    const filePath = path.join(dir, fileList[i]);

    const stat = fs.statSync(filePath);

    if (stat.isDirectory()) {
      list = list.concat(getAllFilesByDir(filePath));
    } else {
      list.push(normalizePath(filePath));
    }
  }

  return list;
}

/**
 * 判断cli是否存在某个参数
 * @param argv
 * @param search
 * @returns {boolean}
 */
function hasArgument(argv, search) {
  let ret = false;

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === search) {
      ret = true;
      break;
    }
  }
  return ret;
}

/**
 * Node.js版本检查
 * @returns
 */
function nodeVersionCheck() {
  const nodeVersion = process.versions.node;
  const rightVersionReg = /(18|20)\.\d+\.\d+/;

  if (!rightVersionReg.test(nodeVersion)) {
    log(`Node.js版本必须是v18.x 或 v20.x, 当前Node.js运行版本: ${nodeVersion}`);
    process.exit(-1);
  }

  return true;
}

/**
 * 检测本地版本与最新版本是否一致并给出升级提示
 * @returns {boolean}
 */
async function checkIfeCliVersion() {
  let latestVersion;
  try {
    const jsonRes = await got(`${packageConfig.publishConfig.registry}@tencent/ife-cli`, {
      timeout: {
        request: 10000,
      },
    }).json();
    latestVersion = jsonRes['dist-tags'].latest;
  } catch (e) {
    log('latest version fetch failed, please check your network or try again');
    return false;
  }

  const localVersion = packageConfig.version;
  if (semver.lt(localVersion, latestVersion)) {
    log(`
        **************************************************************
        *                                                            *
        *   .=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-.       *
        *    |                     ______                     |      *
        *    |                  .-"      "-.                  |      *
        *    |                 /            \\                 |      *
        *    |     _          |              |          _     |      *
        *    |    ( \\         |,  .-.  .-.  ,|         / )    |      *
        *    |     > "=._     | )(__/  \\__)( |     _.=" <     |      *
        *    |    (_/"=._"=._ |/     /\\     \\| _.="_.="\\_)    |      *
        *    |           "=._"(_     ^^     _)"_.="           |      *
        *    |               "=\\__|IIIIII|__/="               |      *
        *    |              _.="| \\IIIIII/ |"=._              |      *
        *    |    _     _.="_.="\\          /"=._"=._     _    |      *
        *    |   ( \\_.="_.="     \`--------\`     "=._"=._/ )   |      *
        *    |    > _.="                            "=._ <    |      *
        *    |   (_/                                    \\_)   |      *
        *    |                                                |      *
        *    '-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-='      *
        *                                                            *
        *      ife-cli当前版本(${localVersion})不是最新版本，          *
        * 请执行 tnpm i -g @tencent/ife-cli 升级到最新版本(${latestVersion})。*
        **************************************************************
        `);
    return false;
  }

  return true;
}

/**
 * 获取SSR模板中的script标签元素列表
 * @param {*} htmlStr
 * @returns {Array}
 */
function getScriptElements(htmlStr) {
  const $ = cheerio.load(htmlStr);
  const scriptElements = [];
  $('script').each((i, elem) => {
    const $elem = $(elem);
    scriptElements[i] = {
      attrs: elem.attribs,
      html: $elem.html(),
      text: $elem.text(),
    };
  });

  return scriptElements;
}

/**
 * 校正Babel Plugins/Presets路径
 * @param {*} pathOfPluginsOrPresets
 * @returns
 */
function resolveBabelPluginsAndPresetsPath(pathOfPluginsOrPresets) {
  let resolvePathOfPluginsOrPresets = pathOfPluginsOrPresets;
  const { ifeCliNodeModulesDirPath, webappNodeModulesPath } = global.ifeCliConstants;
  [ifeCliNodeModulesDirPath, webappNodeModulesPath].some((itemPath) => {
    resolvePathOfPluginsOrPresets = path.join(itemPath, pathOfPluginsOrPresets);
    return fs.existsSync(resolvePathOfPluginsOrPresets);
  });
  return resolvePathOfPluginsOrPresets;
}

/**
 * 拉取团队ESLint配置工程最新代码并安装NPM依赖
 */
function pullESLintCodeAndInstallNPMPackage() {
  const { exec } = require('child_process');
  const eslintDirPath = isWindows() ? 'c:/eslint' : '/usr/local/eslint';
  const cmd = exec(`cd ${eslintDirPath} && git pull && npm i --registry=${packageConfig.publishConfig.registry}`);

  cmd.stdout.on('data', (data) => {
    log(data);
  });

  cmd.stderr.on('data', (data) => {
    log(`stderr: ${data}`);
  });

  cmd.on('close', (code) => {
    log(`pullESLintCodeAndInstallNPMPackage process exited with code ${code}`);
  });
}

/**
 * 启动WebSocket服务, 用于监听server目录文件修改
 */
function startSSRLiveReloadWSServer() {
  const app = http.createServer();
  const io = require('socket.io')(app, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
      allowedHeaders: [],
    },
  });

  app.listen(liveReloadPort);

  io.on('connection', (socket) => {
    global.socket = socket;
  });

  log(`SSRLiveReload WebSocketServer running... port: ${liveReloadPort}`);
}

/**
 * SSRLiveReload
 */
function triggerSSRLiveReload() {
  if (global.socket) {
    global.socket.emit('refresh', {
      refresh: 1,
    });
    log('SSRLiveReload trigger refresh...');
  } else {
    log('SSRLiveReload not connected');
  }
}

function getRunAppCommandList() {
  const cmd = isWindows() ? 'set ' : 'export ';
  return {
    setEnv: `${cmd}NODE_ENV="${process.env.NODE_ENV || 'development'}"`,
    start: 'node ./build/server/app.js',
  };
}

function isWindows() {
  return require('os').platform() === 'win32';
}

/**
 * 清理Node.js服务
 */
async function killApp() {
  if (isDevopsEnv) return;
  const runAppCommandList = getRunAppCommandList();
  if (isWindows()) {
    const psList = require('@667/ps-list');
    const psArray = await psList();
    let pid = -1;
    const startCmdRegexp = /^node\s.*\.\/build\/server\/app\.js$/;
    const startPs = psArray.find((psItem) => startCmdRegexp.test(psItem));
    if (startPs) {
      pid = startPs.pid;
    }

    if (pid === -1) {
      return;
    }

    const terminate = require('terminate/promise');
    await terminate(pid);
    return;
  }

  execSync(`ps -ef | grep '${runAppCommandList.start}' | grep -v grep | awk '{print $2}' | xargs kill -9`);
}

/**
 * 运行Node.js服务
 * @param {*} cwd webapp工程根目录
 * @param {*} callback
 */
async function runApp(cwd, callback) {
  await killApp();
  const runAppCommandList = getRunAppCommandList();
  const cmd = exec(`cd ${cwd} && ${runAppCommandList.setEnv} && ${runAppCommandList.start}`, { encoding: 'buffer' });
  const iconv = require('iconv-lite');
  const chardet = require('chardet');

  cmd.stdout.on('data', (data) => {
    const encoding = chardet.detect(Buffer.from(data));
    const decodeData = iconv.decode(data, encoding);
    log(decodeData);
    if (decodeData.indexOf('Ready on') > -1) {
      typeof callback === 'function' && callback();
    }
  });

  cmd.stderr.on('data', (data) => {
    const encoding = chardet.detect(Buffer.from(data));
    const decodeData = iconv.decode(data, encoding);
    log(`stderr: ${decodeData}`);
  });

  cmd.on('close', (code) => {
    log(`runApp process exited with code ${code}`);
  });
}

/**
 * 输出日志块
 * @param {*} wrapperLogInfo
 * @param {*} detailLogInfo
 */
function formatLogWithWrapper(wrapperLogInfo, detailLogInfo) {
  log(`${wrapperLogInfo} start`);
  log(`${detailLogInfo}`);
  log(`${wrapperLogInfo} end`);
}

/**
 * 强制安装husky
 * @param {*} cwd webapp工程根目录
 */
function huskyInstall(cwd) {
  log('husky install start ...');
  execSync('node ./node_modules/.bin/husky install', { cwd });
  log('husky install success ...');
}

/**
 * 检查文件/文件夹是否存在
 * @param {*} filePath
 * @returns
 */
function filepathExists(filePath) {
  const isExists = fs.existsSync(filePath);
  if (!isExists) {
    log(`no such file or directory, open: '${filePath}'`);
  }
  return isExists;
}

/**
 * 构建HTML文件
 */
async function buildHtmlFile() {
  const delAsync = require('del');
  const htmlBuildDirPath = `${isWindows() ? 'c:' : ''}/tmp/html-build`;
  const { webappDirAbsolutePath } = global.ifeCliConstants;
  const appPort = require(path.join(webappDirAbsolutePath, 'package.json')).port;
  const { body } = await got(`http://127.0.0.1:${appPort}`, {
    timeout: {
      request: 10000,
    },
  });

  await delAsync([htmlBuildDirPath], { force: true });

  const cpOfClientBuildDirPath = `${htmlBuildDirPath}/${clientBuildPrefix}`;
  fs.mkdirSync(htmlBuildDirPath);
  fs.mkdirSync(path.dirname(cpOfClientBuildDirPath));
  fs.mkdirSync(cpOfClientBuildDirPath);
  fs.cpSync(path.join(webappDirAbsolutePath, clientBuildPrefix), cpOfClientBuildDirPath, {
    recursive: true,
    force: true,
  });

  const cdnLibList = [];
  const $ = cheerio.load(body);
  getScriptElements(body).forEach((scriptElement) => {
    const { src } = scriptElement.attrs;
    if (src && (src.includes(globalCdnServer) || src.includes('cdn-go.cn'))) {
      cdnLibList.push(src);
      const replaceScript = `<script src="${getOutputHtmlFilePublicPath()}${path.basename(src)}"></script>`;
      $(`script[src="${src}"]`).replaceWith(replaceScript);
    }
  });
  const download = require('download');
  const url = require('url');
  await Promise.all(
    cdnLibList.map(async (cdnLibUrl) => {
      let finalCdnLibUrl = cdnLibUrl;
      if (!url.parse(cdnLibUrl).protocol) {
        finalCdnLibUrl = `https:${finalCdnLibUrl}`;
      }

      await download(finalCdnLibUrl, htmlBuildDirPath);
    }),
  );

  fs.writeFileSync(`${htmlBuildDirPath}/index.html`, $.html());
  if (isDevopsEnv) {
    process.exit(0);
  }

  const open = require('open');
  await open(htmlBuildDirPath);
}

/**
 * 检查npm依赖包版本号是否固定
 * @returns
 */
function checkDependenciesIsLocked() {
  // 项目根目录
  const { webappDirAbsolutePath } = global.ifeCliConstants;
  const projectPackageConfig = require(`${webappDirAbsolutePath}/package.json`);
  const unLockedDependencies = [];
  // 获取项目依赖
  const { dependencies = {}, devDependencies = {} } = projectPackageConfig;
  const allDependencies = Object.assign(dependencies, devDependencies);
  for (const [dependencyKey, dependencyVersion] of Object.entries(allDependencies)) {
    if (dependencyVersion.startsWith('~') || dependencyVersion.startsWith('^')) {
      unLockedDependencies.push(`${dependencyKey}: ${dependencyVersion}`);
    }
  }
  // 判断项目依赖是否锁定
  if (unLockedDependencies.length) {
    log(
      `package.json中以下npm依赖包版本号未锁定,请检查:\n ****** unlock dependencies start ******\n ${unLockedDependencies.join(
        '\n ',
      )}\n ****** unlock dependencies end ****** \n`,
    );
    process.exit(-1);
  }

  return true;
}

/**
 * 获取项目webpack配置
 * @returns
 */
function getProjectWebpackConfig() {
  // 项目webpack配置文件路径
  const { webappDirAbsolutePath } = global.ifeCliConstants;
  const projectWebpackConfigPath = `${webappDirAbsolutePath}/webpack.config.js`;

  if (!filepathExists(projectWebpackConfigPath)) {
    return {};
  }
  const projectWebpackConfig = require(projectWebpackConfigPath);
  return projectWebpackConfig;
}

/**
 * 获取离线包publicPath
 * @returns {string}
 */
function getOutputHtmlFilePublicPath() {
  return getProjectWebpackConfig().cdnServer || '/';
}

/**
 * 获取webpack publicPath 配置
 * @param {string} cdnServer
 * @returns {string}
 */
function getWebpackPublicPath(cdnServer) {
  const { outputHtmlFile } = global.ifeCliParams;
  return outputHtmlFile ? getOutputHtmlFilePublicPath() : `${cdnServer}`;
}

/**
 * 获取webpack devtool 配置
 * 输出离线包的时候不生成 source-map
 * @returns
 */
function getWebpackDevtool() {
  const { outputHtmlFile } = global.ifeCliParams;
  return outputHtmlFile ? false : 'source-map';
}

/**
 * 获取项目 package.json name 属性值
 * @returns
 */
function getWebAppName() {
  const { webappDirPath } = global.ifeCliParams;
  const webappDirAbsolutePath = path.resolve(webappDirPath);
  const webappName = path.basename(require(path.join(webappDirAbsolutePath, 'package.json')).name);
  return webappName;
}

/**
 * 获取include回调函数
 */
function getIncludeCallback(mustInAssetsSvgDir) {
  if (typeof mustInAssetsSvgDir !== 'boolean') {
    throw new Error('mustInAssetsSvgDir must be boolean.');
  }
  const pathInfo = 'assets/svg';

  if (mustInAssetsSvgDir) {
    return (filePath) => {
      const filePathNormalized = normalizePath(filePath);
      return filePathNormalized.indexOf(pathInfo) > -1;
    };
  }
  return (filePath) => {
    const filePathNormalized = normalizePath(filePath);
    return filePathNormalized.indexOf(pathInfo) === -1;
  };
}

/**
 * 创建 Rainbow Admin实例
 * @returns Rainbow
 */
function createRainbowAdminInstance() {
  const { Rainbow } = require('@tencent/rainbow-node-admin-sdk');
  const rainbow = new Rainbow({
    connectStr: 'http://api.rainbow.oa.com:8080',
    isUsingLocalCache: false,
    isUsingFileCache: false,
    HeartbeatTimeOut: 1000,
    useLocalProxy: false,
  });
  return rainbow;
}

/**
 * 上传并更新七彩石配置文件
 */

async function changeKeyAutoRelease({ opts, key = getWebAppName(), value }) {
  const rainbow = createRainbowAdminInstance();
  // 七彩石admin api 文档
  // https://iwiki.woa.com/p/98145038#%E4%B8%80%E9%94%AE%E5%8F%91%E5%B8%83%E4%BB%BB%E5%8A%A1
  const STRING_VALUE_TYPE = 2;
  const MODIFY_OR_CREATE_TYPE = 4;
  try {
    await rainbow.changeKeyAutoRelease(
      [
        {
          config_op_type: MODIFY_OR_CREATE_TYPE,
          value_type: STRING_VALUE_TYPE,
          key,
          value: JSON.stringify(value),
        },
      ],
      opts,
    );
    log('七彩石配置更新成功');
  } catch (error) {
    throw new Error(`七彩石更新配置失败: ${error.message}`);
  }
}

/**
 * 获取参数是否需要hash值
 */
function getHaveHash() {
  const { nohash } = global.ifeCliParams;
  console.log('getHaveHashgetHaveHash', nohash);
  return !nohash;
}

module.exports = {
  isDevEnv,
  isProdEnv,
  setIfeCliParams,
  normalizePath,
  getAllFilesByDir,
  hasArgument,
  nodeVersionCheck,
  checkIfeCliVersion,
  getScriptElements,
  resolveBabelPluginsAndPresetsPath,
  pullESLintCodeAndInstallNPMPackage,
  startSSRLiveReloadWSServer,
  triggerSSRLiveReload,
  killApp,
  runApp,
  formatLogWithWrapper,
  log,
  huskyInstall,
  filepathExists,
  buildHtmlFile,
  checkDependenciesIsLocked,
  getProjectWebpackConfig,
  getWebpackPublicPath,
  getWebpackDevtool,
  getWebAppName,
  getIncludeCallback,
  changeKeyAutoRelease,
  getHaveHash,
};
