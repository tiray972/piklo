/** From the Piklo directory, pass an explicit HTML destination for an offline, sandboxable blog demo. */
import {build} from 'esbuild';
import {writeFile,readFile} from 'node:fs/promises';
const out=process.argv[2];
if(!out?.endsWith('.html')) throw Error('Indiquez le chemin du fichier HTML de sortie.');
const result=await build({stdin:{contents:`
import {createRoot} from 'react-dom/client';
import {PikloLab} from './platform/render/gallery/ObjectViewer';
createRoot(document.querySelector('main')).render(<PikloLab initial={location.hash==='#sculpture'?'sculpture':'lampe'}/>);
`,resolveDir:process.cwd(),loader:'jsx'},outdir:'unused',bundle:true,jsx:'automatic',write:false,minify:true,legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'}});
const part=ext=>result.outputFiles.find(f=>f.path.endsWith(ext)).text;
const license=await readFile('node_modules/three/LICENSE','utf8');
await writeFile(out,`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Atelier 3D de Piklo</title><style>body{margin:0}main .pk-lab{min-height:100svh;display:flex;flex-direction:column;justify-content:space-between}main .pk-lab .pk-object{flex:1;min-height:286px}button,select{touch-action:manipulation}*{box-sizing:border-box}${part('.css')}</style></head><body><main></main><script>${part('.js').replace(/<\/script/gi,'<\\/script')}</script><!--${license}--></body></html>`);
