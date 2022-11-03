#!/usr/bin/env node

const globalConfig = require('../config/global');
process.env.NODE_ENV = globalConfig.env.prod;

require('./ife-cli')();
