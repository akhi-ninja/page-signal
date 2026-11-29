const assert = require('node:assert/strict');
const path = require('node:path');
const { renderToStaticMarkup } = require('react-dom/server');
const { Greeting } = require(path.join(process.env.BUILDTRIAL_OUTPUT, 'app.cjs'));
assert.equal(renderToStaticMarkup(Greeting({ name: 'Ada' })), '<h1>Hello, Ada!</h1>');
