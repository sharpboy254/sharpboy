require('dotenv').config({ path: '.env', override: true });

const path = require('node:path');
const rsbuildCli = path.join(path.dirname(require.resolve('@rsbuild/core/package.json')), 'bin/rsbuild.js');
process.argv = [process.execPath, rsbuildCli, ...process.argv.slice(2)];

require(rsbuildCli);
