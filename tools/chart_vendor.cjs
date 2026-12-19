// Developer-only. Rebuild with D3 7.9 and esbuild. No Node runtime on Pages.
const esbuild = require('esbuild'),
  fs = require('node:fs'),
  path = require('node:path');
const dir = path.resolve(__dirname, '../dynasty/vendor');
const build = esbuild.buildSync({
  stdin: {
    contents: 'export {format,line,range,ticks,leastIndex,scaleLinear,scalePoint} from "d3"',
    resolveDir: process.cwd(),
  },
  nodePaths: require.resolve.paths('d3'),
  bundle: true,
  write: false,
  minify: true,
  globalName: 'd3',
  metafile: true,
});
fs.writeFileSync(path.join(dir, 'd3.min.js'), build.outputFiles[0].contents);
const libs = new Set(['d3']);
for (const [p, info] of Object.entries(Object.values(build.metafile.outputs)[0].inputs)) {
  if (info.bytesInOutput && p !== '<stdin>') libs.add(p.split('node_modules/').at(-1).split('/')[0]);
}
const licenses = [...libs].map((lib) => {
  let folder = path.dirname(require.resolve(lib));
  while (!fs.existsSync(path.join(folder, 'LICENSE')) && folder !== path.dirname(folder))
    folder = path.dirname(folder);
  return lib + '\n' + fs.readFileSync(path.join(folder, 'LICENSE'), 'utf8');
});
fs.writeFileSync(path.join(dir, 'D3-LICENSE'), licenses.join('\n'));
