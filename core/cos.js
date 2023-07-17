const fs = require('fs-extra');
const COSAPI = require('@tencent/cosapi');
const { Rainbow } = require('@tencent/rainbow-node-sdk');
const { log, isDevopsEnv } = require('../lib/helpers');
const globalConfig = require('../config/global');
const packageConfig = require('../package.json');

const BUCKETNAME = 'ifestatic';
const httpRainbow = new Rainbow({
  connectStr: 'http://api.rainbow.woa.com:8080',
  isUsingLocalCache: false,
  isUsingFileCache: false,
  timeoutPolling: 1000,
});

/**
 * 上传文件至COS
 * @param {*} uploadFiles [{"CDN路径":"本地文件路径"}]
 * @param {*} UID 七彩石用户ID
 * @param {*} PWD 七彩石SK
 */
module.exports = async (uploadFiles, UID, PWD) => {
  const rainbowOpts = {
    appID: '128e11ff-5085-4488-a465-2aea743fbb2a',
    group: 'yunti',
    envName: 'Default',
    userID: UID,
    secretKey: PWD,
  };
  const cosRainbowConfig = await httpRainbow.get('COS', rainbowOpts);
  const { SID, SK } = JSON.parse(cosRainbowConfig);

  log('开始上传');
  const cosClinet = new COSAPI({
    secretID: SID,
    secretKey: SK,
    appid: 1258344701,
    host: 'cos-internal.ap-beijing.tencentcos.cn',
    cl5: '1117569:65536',
    retry: {
      retries: 2,
    },
  });

  let uploadFileCache = {};
  const isDevops = isDevopsEnv();
  const devopsCdnFilePath = isDevops
    ? `/home/cos-cache/${packageConfig.name}/${process.env.BK_CI_PIPELINE_ID}/config.json`
    : undefined;

  if (isDevops) {
    await fs.ensureFile(devopsCdnFilePath);
    try {
      uploadFileCache = fs.readJSONSync(devopsCdnFilePath);
    } catch (error) {
      log(`构建机cos缓存目录创建成功：${devopsCdnFilePath}`);
    }
  }

  for (const uploadFileItem of uploadFiles) {
    const [cdnPath, filePath] = Object.entries(uploadFileItem)[0];
    const fullCdnPath = `${globalConfig.cdnServer}${cdnPath}`;
    if (isDevops && uploadFileCache[filePath] === cdnPath) {
      log(`文件 ${filePath} 在cos中已经存在，cos地址：${fullCdnPath}`);
      continue;
    }
    const startTime = Date.now();
    const data = await cosClinet.run({
      method: 'put',
      uri: cdnPath,
      bucket: BUCKETNAME,
      filePath,
    });
    if (!(data && data.statusCode === 200)) {
      throw new Error(`上传出错 ${filePath} => ${cdnPath}`);
    }
    isDevops && (uploadFileCache[filePath] = cdnPath);
    log(`上传 ${filePath} => ${fullCdnPath} 成功！耗时 ${Date.now() - startTime}ms `);
  }

  if (isDevops) {
    await fs.writeJSON(devopsCdnFilePath, uploadFileCache);
    log('本地缓存完成');
  }
  log('上传完成');
};
