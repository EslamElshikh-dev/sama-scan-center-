import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from "node:crypto";

export function sealBox(config,address,id){
 const key=hkdfSync("sha256",config.gateway,"sama-mail-outbox-v1",JSON.stringify([address,id]),32);
 return {
  seal(name,data){
    const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",key,iv);
    c.setAAD(Buffer.from(name));
    const content=Buffer.concat([c.update(JSON.stringify(data),"utf8"),c.final()]);
    return Buffer.concat([iv,c.getAuthTag(),content]).toString("base64url");
  },
  open(name,input){
    const raw=Buffer.from(input,"base64url");
    const c=createDecipheriv("aes-256-gcm",key,raw.subarray(0,12));
    c.setAAD(Buffer.from(name));c.setAuthTag(raw.subarray(12,28));
    return JSON.parse(Buffer.concat([c.update(raw.subarray(28)),c.final()]).toString("utf8"));
  }
 };
}
