import { orderError } from './orders.js';
const signature=Buffer.from([137,80,78,71,13,10,26,10]);
export function qrPayload(code,base=process.env.PUBLIC_BASE_URL){
    if(!/^LT-[A-F0-9]{24}$/.test(code))throw orderError(400,'Invalid claim stub.');
    // A phone must receive an HTTPS link, even when PUBLIC_BASE_URL is unset.
    base=base||'https://laundrytrack-elec3.onrender.com';
    let url;try{url=new URL(base);}catch{throw orderError(500,'Invalid public tracking URL.');}
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw orderError(500,'Invalid public tracking URL.');
    url.pathname='/track.html';url.hash='claim='+code;return url.href;
}
export function createQrService({fetcher=globalThis.fetch,now=Date.now,timeoutMs=5000,ttlMs=600000,maxEntries=100}={}){
    const cache=new Map(),pending=new Map();
    async function request(payload){
        const url=new URL('https://api.qrserver.com/v1/create-qr-code/');
        url.search=new URLSearchParams({data:payload,size:'240x240',format:'png',qzone:'4'}).toString();
        const response=await fetcher(url,{signal:AbortSignal.timeout(timeoutMs),redirect:'error',headers:{Accept:'image/png'}});
        if(!response.ok||!/^image\/png(?:;|$)/i.test(response.headers.get('content-type')||'')||!response.body){await response.body?.cancel();throw Error('Unexpected QR response');}
        const reader=response.body.getReader();let size=0;const parts=[];
        try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144){await reader.cancel();throw Error('QR response too large');}parts.push(Buffer.from(value));}}finally{reader.releaseLock();}
        const image=Buffer.concat(parts);if(image.length<=8||!image.subarray(0,8).equals(signature))throw Error('Invalid PNG');return image;
    }
    return async function generateQr(payload){
        const hit=cache.get(payload);if(hit&&hit.expires>now())return hit.image;cache.delete(payload);
        if(pending.has(payload))return pending.get(payload);
        if(pending.size>=20)throw orderError(503,'QR service is busy. Use your claim number or try again.');
        const task=request(payload).then(image=>{if(cache.size>=maxEntries)cache.delete(cache.keys().next().value);cache.set(payload,{image,expires:now()+ttlMs});return image;}).catch(()=>{throw orderError(503,'QR code temporarily unavailable. Use your claim number or try again.');}).finally(()=>pending.delete(payload));
        pending.set(payload,task);return task;
    };
}
export const generateQr=createQrService({fetcher:(...args)=>globalThis.fetch(...args)});
