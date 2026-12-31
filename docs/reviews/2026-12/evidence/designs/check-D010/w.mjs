const K = await import(process.env.PLUMBLINE + '/node_modules/@commonplace-technologies/kernel/index.js')
const w=process.argv[2]; try{await K.loadKernel({writer:w});console.log(w,'ok')}catch(x){console.log(w,'refused',x.message.slice(0,90))}
