const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const wp = require('next/dist/compiled/webpack/webpack');

module.exports = async function buildAdventureBrowser(root) {
  wp.init();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemondnd-adventure-ui-'));
  const put = (name, source) => {
    const file = path.join(temp, name);
    fs.writeFileSync(file, source);
    return file;
  };
  const loader = put('typescript.cjs', `
    const ts=require(${JSON.stringify(require.resolve('typescript'))});
    module.exports=function(source){return ts.transpileModule(source,{fileName:this.resourcePath,
      compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText;};
  `);
  const router = put('router.js', `
    export function useRouter(){return {
      query:{id:location.pathname.split('/')[2]}, push(url){location.href=url;}
    };}
  `);
  const link = put('link.js', "import React from 'react';export default function Link(props){return React.createElement('a',props);}");
  const head = put('head.js', 'export default function Head(){return null;}');
  const entry = put('entry.js', `
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import AdventureScreen from '@/components/campaign/AdventureScreen';
    createRoot(document.querySelector('#adventure-fixture')).render(
      React.createElement(AdventureScreen,{screen:location.pathname.endsWith('/studio')?'studio':'adventure'}));
  `);
  const compiler = wp.webpack({
    mode:'production',optimization:{minimize:false},entry,output:{path:temp,filename:'bundle.js'},
    resolve:{extensions:['.tsx','.ts','.js'],modules:[path.join(root,'node_modules'),'node_modules'],
      alias:{'next/router$':router,'next/link$':link,'next/head$':head,'@':path.join(root,'src')}},
    module:{rules:[{test:/\.tsx?$/,include:path.join(root,'src'),use:loader}]},
  });
  try {
    await new Promise((resolve,reject)=>compiler.run((error,stats)=>{
      if(error||stats.hasErrors())reject(error??Error(stats.toString({all:false,errors:true})));
      else resolve();
    }));
    const script = fs.readFileSync(path.join(temp,'bundle.js'));
    const css = ['game.css','campaign-hq.css'].map(name=>fs.readFileSync(path.join(root,'src/styles',name),'utf8')).join('\n');
    const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<style>*{box-sizing:border-box}body{margin:0}button{font:inherit}'+css+'</style>'+
      '<div class="game-layout" id="adventure-fixture"></div><script src="/fixture-adventure.js"></script>';
    return {script,html};
  } finally {
    await new Promise(resolve=>compiler.close(resolve));
    const relative=path.relative(path.resolve(os.tmpdir()),path.resolve(temp));
    if(relative.startsWith('pokemondnd-adventure-ui-')&&path.basename(relative)===relative){
      fs.rmSync(temp,{recursive:true,force:true,maxRetries:3});
    }
  }
};
