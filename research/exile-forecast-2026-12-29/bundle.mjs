// Local A/B build for this fixture only. Never deploy or regenerate the stamp.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,relative,resolve} from 'node:path';

const A='a2d32637a59179e8c6cfdc8d69c022f95cf7f671'; // HF v5.1.3
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const sources={
  A:'c1fc568f47b675e6a926e041425ff9ec91a0c34d6201a8ef22f615c1f493c4d0',
  B:'b665ade9089a240830210a7b4291d018ddb0bb594e58bcd0ff94f527daed89fa',
};
const bundles={
  A:'c725292d56daac00dd2b22610e3e174c60c61f0aace630f384da4639f655d181',
  B:'faba2b0d39d34ae4d5445342b745ca3d117ca3d03e4cd5c34d1407783ead85bb',
};
const pkg='e660c422b0a78a0b496304f7a9b798a570c06813f58eed7a10bce9ce67adf2cf';
const config='ff3af547bcfa797da7d7bee0ccbf270c0cf011353813adc23652b4a94e0db14b';
function sourceDigest(src){
  const paths=readdirSync(src,{recursive:true,withFileTypes:true})
    .filter(entry=>!entry.isDirectory())
    .map(entry=>relative(src,join(entry.parentPath,entry.name)).replaceAll('\\','/')).sort();
  return sha(JSON.stringify(paths.map(path=>[path,sha(readFileSync(join(src,path)))])));
}
function verifySources(local,arm){
  assert.equal(sourceDigest(join(local,'src')),sources[arm],arm+' exact HF source tree');
  assert.equal(sha(readFileSync(join(local,'package.json'))),pkg,arm+' package manifest');
}
function verify(run){
  for(const arm of ['A','B']){
    const local=join(run,'build',arm);
    verifySources(local,arm);
    assert.equal(sha(readFileSync(join(local,'bundle.mjs'))),bundles[arm],arm+' bundle');
  }
}
const [mode,first,second,...args]=process.argv.slice(2);
assert.equal(args.length,0);
assert((mode==='prepare'&&first&&second)||(mode==='verify'&&first&&!second),
  'bundle.mjs prepare HF-CHECKOUT RUN-DIRECTORY | bundle.mjs verify RUN-DIRECTORY');
assert.equal(process.version,'v26.12.0','Node version');
const run=resolve(mode==='prepare'?second:first);
if(mode==='prepare'){
  const hf=resolve(first),build=join(run,'build');
  execFileSync(process.execPath,[join(import.meta.dirname,'fixture.mjs'),'verify',run],{stdio:'inherit'});
  const require=createRequire(join(hf,'package.json'));
  assert.equal(require('typescript/package.json').version,'7.1.2');
  const esbuild=require(join(hf,'node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild'));
  assert.equal(esbuild.version,'0.28.2');
  const git=(...args)=>execFileSync('git',['-C',hf,...args],{maxBuffer:16*1024*1024});
  const template=readFileSync(join(run,'fixture/exile/hf/engine.js'));
  assert.equal(sha(template),bundles.A,'Vendor A');
  const text=template.toString('utf8'),banner=text.slice(0,text.lastIndexOf('*/\n')+2);
  assert.match(banner,/Human Framework 5\.1\.3/);
  const baseConfig=git('show',A+':tsconfig.base.json');
  assert.equal(sha(baseConfig),config,'Base compiler config');
  mkdirSync(build);
  writeFileSync(join(build,'tsconfig.base.json'),baseConfig);
  for(const arm of ['A','B']){
    const local=join(build,arm);
    mkdirSync(local);
    const archive=git('archive',A+':packages/human','src','package.json');
    execFileSync('tar',['-xf','-'],{cwd:local,input:archive});
    if(arm==='B'){
      const patch=readFileSync(join(import.meta.dirname,'samples.patch'));
      assert.equal(sha(patch),'9769043731e3d7c4ecacbc5f56db66b16a075877bed26c9d70a9e18df04bad3d');
      execFileSync('git',['apply','--unidiff-zero','-p3','-'],{cwd:local,input:patch});
    }
    verifySources(local,arm);
  }
  for(const arm of ['A','B']){
    const local=join(build,arm);
    const tsconfig={extends:'../tsconfig.base.json',
      compilerOptions:{types:[],rootDir:'src',outDir:'dist',declaration:false,sourceMap:false},
      include:['src']};
    writeFileSync(join(local,'tsconfig.json'),JSON.stringify(tsconfig));
    execFileSync(join(hf,'node_modules/.bin/tsc'),['-p',join(local,'tsconfig.json')],{cwd:local,stdio:'inherit'});
    const runtime=['DEFAULT_NORMS','createRun','createPerson','step','inspect','exportRunCopy','restoreRunCopy','trimRun'];
    const built=await esbuild.build({
      stdin:{contents:'export { '+runtime.join(',')+' } from "./index.js";',sourcefile:'exile-runtime.js',resolveDir:join(local,'dist')},
      write:false,absWorkingDir:local,outfile:'engine.js',bundle:true,platform:'browser',format:'esm',
      target:'es2022',minify:true,banner:{js:banner},
    });
    const data=Buffer.from(built.outputFiles[0].contents);
    assert.equal(sha(data),bundles[arm],arm+' exact bundle');
    writeFileSync(join(local,'bundle.mjs'),data);
  }
}
verify(run);
console.log('Verified A and B source trees and bundles');
