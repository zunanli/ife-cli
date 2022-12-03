jest.setTimeout(300000);
const path = require('path');
const got = require('got');
const download = require('download');
const extract = require('fast-extract');
const fs = require('fs-extra');

const readyForMock = async () => {
  const webappDirPath = path.join(__dirname, '/../test/mock');
  const tnpmInfoOFIfeTemplate = await got('https://mirrors.tencent.com/npm/@tencent/ife-template').json();
  const latestVersion = tnpmInfoOFIfeTemplate['dist-tags'].latest;
  const ifeTemplateFileURL = tnpmInfoOFIfeTemplate.versions[latestVersion].dist.tarball;
  const fileName = path.basename(ifeTemplateFileURL);
  const tmpDirPath = '/tmp/';
  const tmpTgzFilePath = `${tmpDirPath}${fileName}`;
  const tmpMockDirPath = `${tmpDirPath}mock`;
  fs.removeSync(tmpMockDirPath);
  const packageDirPath = `${tmpMockDirPath}/package`;
  await download(ifeTemplateFileURL, tmpDirPath);
  await extract(tmpTgzFilePath, tmpMockDirPath);
  const mockDirPath = './test/mock';
  fs.removeSync(mockDirPath);
  fs.moveSync(packageDirPath, mockDirPath);

  const { execSync } = require('child_process');
  await execSync(`cd ${webappDirPath};npm i --registry=https://mirrors.tencent.com/npm/`);

  const setGlobalVariable = () => {
    process.env.NODE_ENV = 'production';

    // Mock commander参数逻辑
    const helpers = require('../lib/helpers');
    jest.spyOn(helpers, 'setIfeCliParams').mockImplementation(() => 0);
    jest.spyOn(helpers, 'huskyInstall').mockImplementation(() => 0);

    // Mock imagemin插件
    jest.mock('image-minimizer-webpack-plugin', () => {
      return function () {
        return () => 0;
      };
    });

    global.ifeCliParams = {
      webappDirPath,
      local: true,
    };
  };

  setGlobalVariable();
};

beforeAll(async () => {
  await readyForMock();
});

describe('test build logic for production envionment', () => {
  test('build ife-template', async () => {
    const ifeCli = require('../bin/ife-cli');
    expect(ifeCli).toBeInstanceOf(Function);
    const buildResult = await ifeCli();
    expect(buildResult.code).toBe(0);
    expect(buildResult.msg).toBe('production environment build successfully!');
    expect(buildResult.files).toBeInstanceOf(Array);

    // 1、检查server与client各自的build目录下是否有标准构建文件。
    // 2、检查CDN路径是否正确。
    for (const file of buildResult.files) {
      const [cdnPath, filePath] = Object.entries(file)[0];
      expect(fs.pathExistsSync(filePath)).toBe(true);
      expect(filePath.endsWith(cdnPath)).toBe(true);
    }
  });
});
