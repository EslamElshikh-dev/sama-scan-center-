// Plain text and numeric style IDs are the only editor input. Neither the client
// nor received HTML can supply markup, URLs, CSS rules or arbitrary fonts.
const fonts=["Tahoma,Arial,sans-serif","Arial,sans-serif","Tahoma,sans-serif","Georgia,serif","'Times New Roman',serif","'Courier New',monospace"];
const sizes=[16,11,13,16,18,24,32,40];
const colors=["","#14364d","#006f7e","#19743e","#2059b2","#7d38a3","#b52432","#9e5100","#505c6b","#000000"];
const aligns=["start","right","center","left","justify"];
const lists=["","ul","ol"];
const escape=t=>t.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const decode=t=>t.replaceAll("&quot;",'"').replaceAll("&gt;",">").replaceAll("&lt;","<").replaceAll("&amp;","&");
function check(ok){if(!ok)throw Error("invalid format")}
function option(options,id){check(Number.isInteger(id)&&id>=0&&id<options.length);return options[id]}

export function formatted(rows){
 check(Array.isArray(rows)&&rows.length>0&&rows.length<=2000);
 const lines=[];
 let count=0,previous="",number=0,total=0;
 let html='<div data-sama="1" dir="auto" style="font-family:Tahoma,Arial,sans-serif;font-size:16px;line-height:1.7">';
 for(const row of rows){
   check(Array.isArray(row)&&row.length===3);
   const [a,l,runs]=row,align=option(aligns,a),list=option(lists,l);
   check(Array.isArray(runs)&&runs.length>0);
   if(previous!==list){
     if(previous)html+="</"+previous+">";
     if(list)html+='<'+list+' style="margin:0;padding-inline-start:28px">';
     previous=list;number=0;
   }
   const tag=list?"li":"div";
   html+='<'+tag+' data-line="'+a+l+'" dir="auto" style="text-align:'+align+';white-space:pre-wrap">';
   let line="";
   for(const run of runs){
     check(++count<=4000&&Array.isArray(run)&&run.length===5);
     const [t,b,f,s,c]=run;
     check(typeof t==="string"&&!/[\r\n\0]/.test(t)&&Number.isInteger(b)&&b>=0&&b<=7);
     total+=t.length;check(total<=100000);
     const color=option(colors,c);
     const style='font-family:'+option(fonts,f)+';font-size:'+option(sizes,s)+'px;'+(color?'color:'+color+';':'')+
       (b&1?'font-weight:bold;':'')+(b&2?'font-style:italic;':'')+(b&4?'text-decoration:underline;':'');
     line+=t;
     html+='<span data-run="'+b+f+s+c+'" style="'+style+'">'+escape(t)+'</span>';
   }
   if(!line)html+='<br>';
   html+='</'+tag+'>';
   lines.push((list==="ol"?++number+". ":list?"• ":"")+line);
 }
 const text=lines.join("\n");
 check(text.length<=100000&&html.length<=800000);
 return {text,html:html+"</div>"};
}

// Restore just the canonical document we emitted. All other mail stays text-only.
export function restore(html,text){
 if(typeof html!=="string"||html.length>800100||!html.startsWith('<div data-sama="1"'))return;
 try{
   const rows=[];
   for(const m of html.matchAll(/data-line="(\d)(\d)"|data-run="(\d)(\d)(\d)(\d)" style="[^"]*">([^<]*)<\/span>/g)){
     if(m[1])rows.push([+m[1],+m[2],[]]);
     else rows.at(-1)[2].push([decode(m[7]),+m[3],+m[4],+m[5],+m[6]]);
   }
   const doc=formatted(rows);
   if(doc.html===html.trimEnd()&&doc.text.trimEnd()===text.replace(/\r\n/g,"\n").trimEnd())return rows;
 }catch{/* Prefer plain text for any unrecognized input. */}
}
