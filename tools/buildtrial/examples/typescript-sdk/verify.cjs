const assert = require('node:assert/strict');
const path = require('node:path');
const { double } = require(path.join(process.env.BUILDTRIAL_OUTPUT, 'index.cjs'));
assert.equal(double(3), 6);
