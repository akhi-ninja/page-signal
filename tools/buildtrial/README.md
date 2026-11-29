# BuildTrial

Compare Webpack build strategies on your own JavaScript app or TypeScript library. BuildTrial runs the current build, an esbuild loader swap, an esbuild minifier swap, and both together. Each strategy gets its own timing, size measurement and verification result. All analysis runs locally.

## Try the prototype

Requires Node.js 20 or newer and a project using Webpack 5. From the BuildTrial source directory, run:

```sh
npm ci
npm test
npm pack
```

From the project you want to measure, install the tarball and the trial loader. Use the path to the tarball you just built.

```sh
npm install -D /path/to/buildtrial-0.1.0.tgz esbuild-loader@4
npx buildtrial --config webpack.config.cjs --target es2020 --runs 3
```

Choose an esbuild target that matches your existing output requirements. BuildTrial preserves the configuration's Webpack target and source map settings. It accepts one production configuration exported as a CommonJS or ES module, including an async factory with standard production arguments. Run it from the project root with the same environment variables you normally use.

## Read the results

| Column | Measurement |
| --- | --- |
| coldMs | Median time for the first compiler run in a fresh process, using an empty in-memory Webpack cache. Excludes Node startup and configuration loading. |
| warmMs | Median time for an immediate second build with the same compiler and no source edits. |
| entryGzipBytes | Sum of individually gzipped initial JS and CSS assets across entry points. Shared assets count once. |
| verification | Checks performed on the emitted artifacts. Failures identify the strategy and produce a nonzero exit code. |

Trial order rotates across repetitions. Webpack emits to an in-memory filesystem. The verifier receives a temporary copy of the output inside the project that is removed after the trial. Existing configuration and plugins execute normally and can have their own filesystem side effects.

BuildTrial replaces static Babel and ts-loader rules, including nested rules. Dynamic loader selection and custom minifier chains may be skipped. Check the report for skipped strategies. Differences in Babel plugins, JSX transforms or runtime targets can change behavior even when compilation succeeds.

## Verify your app or library

Pass a Node script to exercise the built output or invoke your project's tests and type checker. Each successful build runs the script with the project as its working directory. A nonzero exit marks the trial as failed.

```sh
npx buildtrial --config webpack.config.cjs --target es2020 --verify scripts/check-build.cjs --json
```

Read the candidate output from `process.env.BUILDTRIAL_OUTPUT`. The CLI checks package.json `main`, `module`, `types` and `typings` paths under the configured output directory. Use the verification script for conditional exports, runtime behavior, or additional artifacts. Without a script, the report explicitly marks project tests and type checks as skipped.

The source examples include a React component with a render check and a TypeScript library with declarations. The SDK example demonstrates a failed migration when replacing ts-loader removes the published type declarations.
