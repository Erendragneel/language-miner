const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const roots=['generated/base-assets','learningmedia/src/main/assets'].map(p=>path.resolve(__dirname,'..',p));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.mp4':'video/mp4','.wav':'audio/wav','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),pathname=decodeURIComponent(url.pathname).replace(/^\/assets\//,'/'),name=pathname==='/'?'/index.html':pathname;let file;
 for(const root of roots){const candidate=path.resolve(root,'.'+name);if(candidate.startsWith(root+path.sep)&&fs.existsSync(candidate)&&fs.statSync(candidate).isFile()){file=candidate;break;}}
 if(!file){res.writeHead(404).end();return;}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
}).listen(process.argv.includes('--fresh-port')?0:8768,'127.0.0.1',function(){console.log('Play edition preview: http://127.0.0.1:'+this.address().port+'/');});
