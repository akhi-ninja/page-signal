# BuildTrial

![BuildTrial by PageSignal — compare Webpack builds, measure bundle size and verify outputs](https://raw.githubusercontent.com/akhi-ninja/page-signal/b5ef9621cc11b59df9597391b456f49cee044e67/web/social/buildtrial.png)

BuildTrial is an open-source Webpack 5 CLI for JavaScript apps and TypeScript libraries. Benchmark your existing configuration against esbuild loader and minifier alternatives, or build the smallest passing candidate into `dist/`.

## Install

From your Webpack project, with Node.js 20 or later:

```sh
npm install -D buildtrial@0.2.0 esbuild-loader@4
```

## Produce a deployable build

Choose a target that matches your supported browsers or Node version. You may omit `--config` when the project has exactly one standard Webpack configuration file.

```sh
npx buildtrial build --config webpack.config.cjs --target es2020
```

BuildTrial compiles each eligible strategy in production mode and saves the smallest passing candidate to the project’s **dist/** directory. Size is the sum of the individually gzipped JavaScript and CSS assets, including lazy chunks. Ties favor the first eligible strategy, starting with the baseline. A smaller result is project-dependent. Files are emitted in their normal Webpack formats. The published directory includes all Webpack output, including HTML, images, fonts and declarations when your configuration emits them.

Use `--verify scripts/check-build.cjs` for project-specific runtime checks. BuildTrial always checks compilation and declared package entry points under dist. A successful run replaces the previous dist tree, removing stale files. If all candidate builds fail, BuildTrial keeps the previous dist tree. Custom build plugins or verification scripts that write directly to the filesystem have their usual side effects. Projects that deploy a server or additional files outside Webpack still need their normal packaging steps.

To build just one strategy, add `--strategy baseline`, `loader`, `minifier` or `both`. The original CLI invocation without the build subcommand continues to produce a comparison report.

## Test from source

Requires Node.js 20 or newer and a project using Webpack 5. From the BuildTrial source directory, run:

```sh
npm ci
npm test
npm pack
```

From the project you want to measure, install the tarball and the trial loader. Use the path to the tarball you just built.

```sh
npm install -D /path/to/buildtrial-0.2.0.tgz esbuild-loader@4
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
