// Guards the launch crash of TestFlight builds 5 and 6.
//
// The React Compiler hoists small arrow functions out of components into plain module
// functions named _temp, _temp2… When such a function sits inside a worklet, the worklet
// captures it, and calling it on the UI runtime throws. A Debug build reports that and
// carries on; a Release build aborts (WorkletRuntime::runSync → throwPendingError → SIGABRT).
//
// This compiles every source file the way Metro does for an iOS Release build, React
// Compiler on, and fails if any worklet captures a hoisted function.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const babel = require('@babel/core');

const root = join(import.meta.dir, '..');
const appJson = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));

function sources(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(tsx?|jsx?)$/.test(name) ? [path] : [];
  });
}

function releaseClosures(file) {
  const code = babel.transformSync(readFileSync(file, 'utf8'), {
    filename: file,
    babelrc: false,
    configFile: false,
    presets: [require.resolve('babel-preset-expo')],
    caller: {
      name: 'metro',
      bundler: 'metro',
      platform: 'ios',
      isDev: false,
      supportsReactCompiler: appJson.expo.experiments?.reactCompiler === true,
      projectRoot: root,
    },
    sourceType: 'module',
  }).code;
  return [...code.matchAll(/__closure\s*=\s*\{([^}]*)\}/g)].map((m) => m[1].split(',').map((s) => s.trim()));
}

describe('worklets in a Release build', () => {
  const files = sources(join(root, 'src')).filter((f) =>
    /'worklet'|useDerivedValue|useFrameCallback|useAnimatedStyle|useAnimatedReaction|Gesture\./.test(
      readFileSync(f, 'utf8'),
    ),
  );

  test('the check sees the app’s worklet files', () => {
    expect(files.length).toBeGreaterThan(3);
  });

  for (const file of files) {
    test(`${relative(root, file)} captures no compiler-hoisted function`, () => {
      const hoisted = releaseClosures(file)
        .flat()
        .filter((name) => /^_temp\d*$/.test(name));
      expect(hoisted).toEqual([]);
      // A cold Babel + React Compiler pass can take several seconds on its own.
    }, 30_000);
  }
});
