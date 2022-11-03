# ife团队实时开发调试&生产环境部署自动化工具：@tencent/ife-cli

- 1、零配置，开箱即用
- 2、支持 ES6+、TypeScript、React、SASS、CSS、Iconfont、图片等静态资源实时构建为浏览器端正常运行的 ES5 代码
- 3、支持 React SSR
- 4、支持 HMR 热更新
- 5、支持 development&production 环境

## 安装

```
tnpm install -g @tencent/ife-cli
```

## 使用说明

### 本地开发调试

在ife-cli目录下调试：

`ife-dev`：
> node ./bin/ife-dev.js -w Node.js工程目录路径

`ife-prod`：
> node ./bin/ife-prod.js -w Node.js工程目录路径

### development环境

> ife-dev -w Node.js工程目录路径

### production环境

> ife-prod -w Node.js工程目录路径

## 命令行参数说明

### -w 必需 `development与production环境都有`

Node.js工程文件目录路径

### -i 可选 `只有development环境才有`

调整本地开发调试环境参数来支持IE9+，用于`ife-dev`命令本地开发调试

### -l 可选 `只有production环境才有`

是否上传CDN资源，用于`ife-prod`命令本地开发调试时忽略上传CDN资源

### -u 可选 `只有production环境才有，-l参数存在时会忽略-u传值`

七彩石用户ID，用于`ife-prod`命令在正式环境构建时获取COS配置

### -p 可选 `只有production环境才有，-l参数存在时会忽略-s传值`

七彩石密钥，用于`ife-prod`命令在正式环境构建时获取COS配置

## 私有NPM包发布操作详细说明

参考：[私有NPM包发布操作详细说明]()

## ife团队开发指南

参考：[ife团队开发指南]()