const _ = require('lodash');
const got = require('got');
const url = require('url');
const COSAPI = require('@tencent/cosapi');
const { Rainbow } = require('@tencent/rainbow-node-sdk');
const { log, getWebAppName } = require('../lib/helpers');
const { cdnServer } = require('../config/global');
const { fullUpdateFile } = global.ifeCliParams;

const cdnFileMapPath = `/filemap/${getWebAppName()}/config.json`;

const BUCKETNAME = 'ifestatic';
const httpRainbow = new Rainbow({
  connectStr: 'http://api.rainbow.woa.com:8080',
  isUsingLocalCache: false,
  isUsingFileCache: false,
  timeoutPolling: 1000,
});

/**
 * 格式化路径生成cdn全路径，文件地址(兼容蓝盾)
 * @param {string} cdnPath cdn对应地址
 * @param {string} filePath 构建后的文件地址
 * @returns
 */
const formatPath = (cdnPath, filePath) => {
  const fullCdnPath = `${cdnServer}${cdnPath}`;
  // 使用output截取filePath兼容蓝盾trpc官方编译插件
  const devopsFilePath = filePath.split('output')[1];
  const cacheFilePath = devopsFilePath || filePath;
  return { fullCdnPath, cacheFilePath };
};

/**
 * fix: 调用 got 获取cdn文件内容报错 【The onCancel handler was attached after the promise settled】
 * https://github.com/sindresorhus/got/issues/1489
 * @returns {got}
 */
const createGotInstance = () => {
  const isResponseOk = (response) => {
    const { statusCode } = response;
    const limitStatusCode = response.request.options.followRedirect ? 299 : 399;

    return (statusCode >= 200 && statusCode <= limitStatusCode) || statusCode === 304;
  };

  const instance = got.extend({
    hooks: {
      afterResponse: [
        (response) => {
          if (isResponseOk(response)) {
            response.request.destroy();
          }
          return response;
        },
      ],
    },
  });
  return instance;
};

/**
 * 上传编译后的文件缓存
 * @param {*} cosClinet cos实例
 * @param {*} uploadFileMap 上传文件
 * @param {*} uploadFileMapFrozen cos中原始文件内容
 * @returns
 */
const uploadFileCacheMap = async (cosClinet, uploadFileMap, uploadFileMapFrozen) => {
  if (fullUpdateFile || _.isEqual(uploadFileMap, uploadFileMapFrozen)) return;
  const data = await cosClinet.run({
    method: 'put',
    uri: cdnFileMapPath,
    bucket: BUCKETNAME,
    body: JSON.stringify(uploadFileMap),
  });

  if (!(data && data.statusCode === 200)) {
    throw new Error(`上传文件映射表出错 => ${cdnServer}${cdnFileMapPath}`);
  }
};

/**
 * 上传文件至COS
 * @param {*} uploadFiles [{"CDN路径":"本地文件路径"}]
 * @param {*} UID 七彩石用户ID
 * @param {*} PWD 七彩石SK
 */
module.exports = async (uploadFiles, UID, PWD) => {
  const uploadStartTime = Date.now();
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

  let uploadFileMap = {};

  // 如果不是增量更新，关闭缓存这块
  if (!fullUpdateFile) {
    try {
      const instance = createGotInstance();
      const finalCdnServer = url.parse(cdnServer).protocol ? cdnServer : `https:${cdnServer}`;
      const startTime = Date.now();
      uploadFileMap = await instance(`${finalCdnServer}${cdnFileMapPath}?_t=${startTime}`, {
        timeout: {
          request: 10000,
        },
      }).json();
      log(`文件映射表获取成功，共有 ${Object.keys(uploadFileMap).length} 项，耗时 ${Date.now() - startTime}ms `);
    } catch (error) {
      log(`文件映射表 cos 地址为 => ${cdnFileMapPath}`);
    }
  }

  const uploadFileMapFrozen = _.cloneDeep(uploadFileMap);

  for (const uploadFileItem of uploadFiles) {
    const [cdnPath, filePath] = Object.entries(uploadFileItem)[0];
    const { fullCdnPath, cacheFilePath } = formatPath(cdnPath, filePath);
    if (!fullUpdateFile && uploadFileMap[cacheFilePath] === cdnPath) {
      log(`文件 '${filePath}' 在cos中已经存在 \n cos地址：'${fullCdnPath}'`);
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
    uploadFileMap[cacheFilePath] = cdnPath;
    log(`上传 ${filePath} => ${fullCdnPath} 成功！耗时 ${Date.now() - startTime}ms `);
  }
  await uploadFileCacheMap(cosClinet, uploadFileMap, uploadFileMapFrozen);

  log(`${fullUpdateFile ? '全量' : '增量'}上传cos完成！耗时 ${Date.now() - uploadStartTime}ms `);
};
