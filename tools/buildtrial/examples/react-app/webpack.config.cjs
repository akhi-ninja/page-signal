module.exports = {
  mode: 'production',
  entry: './entry.jsx',
  output: { filename: 'app.cjs', library: { type: 'commonjs2' } },
  module: { rules: [{ test: /\.jsx$/, use: { loader: 'babel-loader', options: { presets: ['@babel/preset-react'] } } }] },
};
