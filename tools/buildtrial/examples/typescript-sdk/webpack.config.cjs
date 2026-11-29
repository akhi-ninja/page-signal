module.exports = {
  mode: 'production',
  entry: './index.ts',
  output: { filename: 'index.cjs', library: { type: 'commonjs2' } },
  module: { rules: [{ test: /\.ts$/, use: 'ts-loader' }] },
};
