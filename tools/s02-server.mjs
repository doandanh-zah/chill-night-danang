// Frozen-source functional-test server. Separate cache, no HMR, no deployment.
import {createServer} from 'vite';
const root=process.env.S02_SNAPSHOT||process.cwd();
const server=await createServer({configFile:false,root,cacheDir:`${root}/raw/verification/s02-vite-cache-${process.pid}`,server:{host:'127.0.0.1',port:Number(process.env.S02_PORT||5202),strictPort:true,hmr:false},optimizeDeps:{include:['peerjs','three']}});
await server.listen();server.printUrls();for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close().then(()=>process.exit(0)));
