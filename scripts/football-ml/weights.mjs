import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
const source='https://huggingface.co/Xenova/distilbert-base-multilingual-cased-sentiments-student/resolve/9d9ac661fd7b0b48535a1fc99b20ae6947629e65/'
const checks={
 'config.json':'89c0158e3725d30d852258638c64057228ff93d676f2c3e22ac20025a89653c7',
 'tokenizer.json':'a4a4fa4b10a2a40361529954532f10257fda53cb22177554a862bcc661b7e4d8',
 'tokenizer_config.json':'98732e4b2ce5619be1756f51eb32fd7fe56fd4060843fbd900cbe23cbce664c9',
 'onnx/model_quantized.onnx':'9570fdd726d952dbaf559ba0b9f38a523554f08a8038d62d9263a90dcbb3cd3e'
}
const second='https://huggingface.co/Xenova/bert-base-multilingual-uncased-sentiment/resolve/fad9b372f770c208d2efaf00d02f2cb3b61ec450/'
const independent={
 'config.json':'b27932c748cc010fb94185879253a7c708fc627e7dafa2b24e07e827e8421a33',
 'tokenizer.json':'11aaf894a4ccf3d95e8830e27c0f8152791fbbff2b988e29a265580b86edd216',
 'tokenizer_config.json':'31cc1c3fbb5d585524b26713d9cf2e0c7578a0a2298b7644f1db3008b0809516',
 'onnx/model_quantized.onnx':'aefeb9b1f7e84d525d0a91f9f06d0d12bb7270186194a421436b728d6be55643'
}
export async function verify(dir,download=false,other=false){
 for(const [name,hash] of Object.entries(other?independent:checks)){
   const file=path.join(dir,name)
   const missing=!fs.existsSync(file)
   if(missing&&!download)throw Error('Missing local file '+name)
   let bytes
   if(missing){
     const response=await fetch((other?second:source)+name,{signal:AbortSignal.timeout(240000)})
     if(!response.ok)throw Error('Download failed '+response.status)
     bytes=Buffer.from(await response.arrayBuffer())
   }else bytes=fs.readFileSync(file)
   if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('Checksum mismatch '+name)
   if(missing){
     fs.mkdirSync(path.dirname(file),{recursive:true})
     fs.writeFileSync(file,bytes,{flag:'wx'})
   }
 }
}
if(import.meta.main)await verify(process.argv[2],true,process.argv[3]==='second')
