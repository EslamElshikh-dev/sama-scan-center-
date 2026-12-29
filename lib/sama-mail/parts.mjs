import {restore} from "./format.mjs";
import PostalMime from "postal-mime";

const parseOptions={maxNestingDepth:28,maxHeadersSize:256000,maxPartCount:250,maxRfc822NestingDepth:3};
export const parse=source=>PostalMime.parse(source,parseOptions);

// Get part numbers only from the provider's BODYSTRUCTURE for this UID. For
// unusual containers or incomplete metadata keep the original MIME parser.
export function planParts(root,rich=false){
  let alternative;
  if(!root?.childNodes?.length)return null;
  const files=[],seen=new Set();
  let nodes=0,valid=true;
  function visit(p,depth=0){
    if(!p||depth>28||++nodes>250){valid=false;return []}
    const type=p.type?.toLowerCase(),name=p.dispositionParameters?.filename||p.parameters?.name;
    const file=p.disposition==="attachment"||!!name;
    if(type?.startsWith("multipart/")&&!file&&p.childNodes?.length){
      const groups=p.childNodes.map(child=>visit(child,depth+1));
      if(type==="multipart/alternative"){
        if(rich)alternative=groups.flat().find(n=>n.type==="text/html"&&n.size<1100000);
        return groups.find(g=>g.some(item=>item.type==="text/plain"))||groups.find(g=>g.length)||[];
      }
      return groups.flat();
    }
    if(!type||type.startsWith("multipart/")||type==="message/rfc822"||p.childNodes?.length||
        !/^[1-9]\d*(?:\.[1-9]\d*)*$/.test(p.part)||seen.has(p.part)||!Number.isSafeInteger(p.size)||p.size<0){
      valid=false;return [];
    }
    seen.add(p.part);
    if(!file&&["text/plain","text/html"].includes(type))return [p];
    const base64=p.encoding==="base64";
    files.push({part:p.part,name,size:base64?Math.floor(p.size*0.75):p.size,approximate:base64||p.encoding==="quoted-printable",index:files.length});
    return [];
  }
  const texts=visit(root);
  if(!valid||!files.length||texts.length>12)return null;
  return {texts,files,alternative};
}

// PEEK only the body and MIME headers of selected text parts. PostalMime handles
// charsets, quoted printable, and HTML-to-text. No external resources are loaded.
export async function readParts(c,n,plan){
  if(!plan.texts.length)return "";
  const selected=plan.alternative&&!plan.texts.includes(plan.alternative)?[...plan.texts,plan.alternative]:plan.texts;
  const bodyParts=selected.flatMap(p=>[p.part+".mime",p.part]);
  const result=await c.fetchOne(n,{uid:true,bodyParts},{uid:true});
  if(!result||String(result.uid)!==n||!result.bodyParts)return null;
  const texts=[];
  let html;
  for(const section of selected){
    const {part}=section;
    const raw=result.bodyParts.get(part),headers=result.bodyParts.get(part+".mime");
    if(!raw||!headers?.length||headers.length>parseOptions.maxHeadersSize)return null;
    const header=headers.toString("latin1").replace(/[\r\n]+$/,"")+"\r\n\r\n";
    const parsed=await parse(Buffer.concat([Buffer.from(header,"latin1"),raw]));
    if(parsed.attachments?.length)return null;
    if(section===plan.alternative)html=parsed.html;
    if(plan.texts.includes(section))texts.push(parsed.text||"");
  }
  const text=texts.join("\n");
  plan.rich=restore(html,text);
  return text;
}
