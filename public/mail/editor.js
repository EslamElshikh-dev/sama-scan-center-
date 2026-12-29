// The browser owns selection, composition and undo. Only numeric style IDs
// and text enter the API. Paste and drop never import HTML or remote elements.
window.SamaEditor=(()=>{
 const fonts=["","Arial","Tahoma","Georgia","Times New Roman","Courier New"];
 const colors=["","#14364d","#006f7e","#19743e","#2059b2","#7d38a3","#b52432","#9e5100","#505c6b","#000000"];
 const aligns=["","right","center","left","justify"];
 const lines=["","ul","ol"];
 const sizes=["","11","13","16","18","24","32","40"];
 const button=(cmd,title,icon)=>'<button type="button" aria-label="'+title+'" title="'+title+'" data-format="'+cmd+'">'+icon+'</button>';
 const choice=(cmd,title,values,selected)=>'<select dir="ltr" aria-label="'+title+'" title="'+title+'" data-format="'+cmd+'">'+
 values.map((label,i)=>label?'<option value="'+i+'"'+(i===selected?" selected":"")+'>'+label+'</option>':"").join("")+'</select>';
 const bar=(direction)=>{
  const x=direction==="right"?10:direction==="center"?6:2;
  const len=direction==="full"?20:12;
  return '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 5h20M'+x+' 10h'+len+'M2 15h20M'+x+' 20h'+len+'" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
 };
 const toolbar=()=>'<details class="formatbar" open><summary class="formatTitle"><bdi lang="en" dir="ltr">Aa</bdi>تنسيق الخطوط<svg aria-hidden="true" viewBox="0 0 20 20" width="19" height="19" fill="none"><path d="m5 8 5 5 5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></summary><div class="formatControls" role="toolbar" aria-label="تنسيق الخطوط">'+
 '<div class="formatrow">'+choice("fontName","نوع الخط",["تلقائي",...fonts.slice(1)],0)+choice("fontSize","حجم الخط",sizes,3)+
 button("bold","عريض","<b>B</b>")+button("italic","مائل","<i>I</i>")+button("underline","تحته خط","<u>U</u>")+
 button("color","لون الخط",'<span class="ink">A</span>')+'</div>'+
 '<div class="formatrow">'+button("justifyRight","محاذاة لليمين",bar("right"))+button("justifyCenter","توسيط",bar("center"))+
 button("justifyLeft","محاذاة لليسار",bar("left"))+button("justifyFull","ضبط النص",bar("full"))+
 button("insertUnorderedList","قائمة نقطية","•&nbsp;☰")+button("insertOrderedList","قائمة مرقمة","1&nbsp;☰")+
 button("removeFormat","مسح التنسيق","T<sub>×</sub>")+'</div>'+
 '<div class="palette" hidden>'+["كحلي","بترولي","أخضر","أزرق","بنفسجي","أحمر","برتقالي","رمادي","أسود"].map((c,i)=>button("ink"+(i+1),c,"")).join("")+'</div></div></details>';
 function paint(root,rows,text){
   root.replaceChildren();
   if(!rows){
     if(!text)return;
     rows=text.replace(/\r\n?/g,"\n").split("\n").map(t=>[0,0,[[t,0,0,0,0]]]);
   }
   let group,prior;
   for(const [a,l,runs] of rows){
     if(!l||l!==prior){
       group=l?document.createElement(lines[l]):root;
       if(l)root.append(group);
       prior=l;
     }
     const block=document.createElement(l?"li":"div");
     if(a)block.setAttribute("align",aligns[a]);
     block.dir="auto";group.append(block);
     for(const [t,b,f,s,c] of runs){
       let node=document.createTextNode(t);
       const wrap=tag=>{const parent=document.createElement(tag);parent.append(node);node=parent;return parent};
       if(b&1)wrap("b");
       if(b&2)wrap("i");
       if(b&4)wrap("u");
       if(f||s||c){
         const font=wrap("font");
         if(f)font.setAttribute("face",fonts[f]);
         if(s)font.setAttribute("size",String(s));
         if(c)font.setAttribute("color",colors[c]);
       }
       block.append(node);
     }
     if(!block.textContent)block.append(document.createElement("br"));
   }
 }
 function read(root){
   const result=[];
   let line=null,rich=false;
   function begin(style){
     line=[style.align,style.list,[]];
     if(style.align||style.list)rich=true;
     result.push(line);
   }
   function visit(node,style,depth){
     if(depth>60)throw Error("invalid");
     if(node.nodeType===3){
       const t=node.data.replace(/\u00a0/g," ");
       const {b,f,s,c}=style;
       if(b||f||s||c)rich=true;
       t.split(/\r\n?|\n/).forEach((part,i)=>{
         if(!line||i)begin(style);
         line[2].push([part,b,f,s,c]);
       });
       return;
     }
     if(node.nodeType!==1)return;
     const tag=node.localName,st=node.style;
     const next={...style};
     const block=["div","p","li","blockquote","h1","h2","h3","pre"].includes(tag);
     if(tag==="br"){
       if(!line)begin(style);
       if(node.nextSibling)line=null;
       return;
     }
     if(tag==="ul"||tag==="ol"){next.list=lines.indexOf(tag);line=null}
     const a=aligns.indexOf(st.textAlign||node.getAttribute("align"));
     if(a>0)next.align=a;
     if(tag==="b"||tag==="strong"||st.fontWeight==="bold"||Number(st.fontWeight)>=600)next.b|=1;
     if(tag==="i"||tag==="em"||st.fontStyle==="italic")next.b|=2;
     if(tag==="u"||st.textDecoration.includes("underline"))next.b|=4;
     if(tag==="font"||tag==="span"){
       const face=(node.getAttribute("face")||st.fontFamily||"").replace(/['"]/g,"").toLowerCase();
       const f=fonts.findIndex(font=>font.toLowerCase()===face);
       if(f>0||face==="sama")next.f=Math.max(0,f);
       const size=Number(node.getAttribute("size"))||sizes.indexOf(st.fontSize.replace("px",""));
       if(size>0&&size<8&&Number.isInteger(size))next.s=size;
       const raw=(node.getAttribute("color")||st.color).toLowerCase();
       const col=raw.startsWith("rgb(")?"#"+raw.match(/\d+/g).map(n=>Number(n).toString(16).padStart(2,"0")).join(""):raw;
       if(colors.includes(col)&&col)next.c=colors.indexOf(col);
     }
     if(block&&!(node.firstElementChild===node.firstChild&&["ol","ul","div","p"].includes(node.firstChild?.localName)))begin(next);
     for(const child of node.childNodes)visit(child,next,depth+1);
     if(block||tag==="ul"||tag==="ol")line=null;
   }
   for(const child of root.childNodes)visit(child,{align:0,list:0,b:0,f:0,s:0,c:0},0);
   for(const row of result)if(!row[2].length)row[2].push(["",0,0,0,0]);
   const text=result.map(r=>r[2].map(run=>run[0]).join("")).join("\n");
   if(text.length>100000||rich&&(result.length>2000||result.reduce((n,r)=>n+r[2].length,0)>4000))throw Error("too_long");
   return {text,rich:rich?result:undefined};
 }
 function mount(root,d){
   paint(root,d.rich,d.text);
   const tools=root.parentNode.querySelector(".formatbar"),palette=tools.querySelector(".palette");
   let range;
   const face=tools.querySelector('[data-format="fontName"]'),size=tools.querySelector('[data-format="fontSize"]');
   const ink=tools.querySelector(".ink"),color=tools.querySelector('[data-format="color"]');
   const showColors=open=>{palette.hidden=!open;color.setAttribute("aria-expanded",String(open))};
   showColors(false);
   const first=d.rich?.[0]?.[2]?.[0];
   if(first){
     face.value=String(first[2]);size.value=String(first[3]||3);
     if(first[4])ink.style.borderColor=colors[first[4]];
   }
   const remember=()=>{
     const sel=window.getSelection();
     if(sel?.rangeCount&&root.contains(sel.anchorNode)&&root.contains(sel.focusNode)){
       range=sel.getRangeAt(0).cloneRange();
       const font=(sel.focusNode.nodeType===1?sel.focusNode:sel.focusNode.parentElement)?.closest("font");
       const name=(document.queryCommandValue("fontName")||font?.face||"").replace(/['"]/g,"").toLowerCase();
       const chosen=fonts.findIndex(f=>f.toLowerCase()===name);
       const value=Number(document.queryCommandValue("fontSize")||font?.size);
       if(document.activeElement!==face)face.value=String(Math.max(0,chosen));
       if(document.activeElement!==size)size.value=String(value>0&&value<=7?value:3);
       const tone=document.queryCommandValue("foreColor");
       if(tone)ink.style.borderColor=tone;
       for(const el of tools.querySelectorAll("button[aria-pressed]"))el.setAttribute("aria-pressed",String(document.queryCommandState(el.dataset.format)));
     }
   };
   for(const el of tools.querySelectorAll("button")){
     const cmd=el.dataset.format;
     if(cmd.startsWith("ink"))el.style.backgroundColor=colors[Number(cmd.slice(3))];
     else if(!["color","removeFormat"].includes(cmd))el.setAttribute("aria-pressed","false");
   }
   for(const f of ["keyup","mouseup","touchend","input","blur"])root.addEventListener(f,remember);
   root.onpaste=e=>{e.preventDefault();document.execCommand("insertText",false,e.clipboardData.getData("text/plain"))};
   root.ondrop=e=>e.preventDefault();
   root.onfocus=()=>{document.execCommand("styleWithCSS",false,false);document.execCommand("defaultParagraphSeparator",false,"div")};
   tools.onpointerdown=e=>{remember();if(e.target.closest("button")&&e.pointerType==="mouse")e.preventDefault()};
   function run(el){
     if(!el)return;
     let cmd=el.dataset.format,value=el.value;
     if(cmd==="color"){showColors(palette.hidden);return}
     if(cmd.startsWith("ink")){
       value=colors[Number(cmd.slice(3))];cmd="foreColor";
       tools.querySelector(".ink").style.borderColor=value;
     }
     if(cmd==="fontName")value=fonts[Number(value)]||"Sama";
     showColors(false);root.focus({preventScroll:true});
     if(range&&root.contains(range.commonAncestorContainer)){
       const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
     }
     if(cmd.startsWith("justify")){
       const align=cmd==="justifyFull"?"justify":cmd.slice(7).toLowerCase();
       const sel=window.getSelection();
       // Native justify commands create inline CSS blocked by our CSP. Use
       // structural paragraph boundaries and allowlisted HTML alignment.
       const block="div,p,li";
       const parent=node=>node.nodeType===1?node:node.parentElement;
       const enclosed=node=>{
         const hit=parent(node).closest(block);
         return hit&&hit!==root&&root.contains(hit);
       };
       if(sel.rangeCount&&(!enclosed(sel.anchorNode)||!enclosed(sel.focusNode))){
         document.execCommand("formatBlock",false,"div");
       }
       if(sel.rangeCount){
         const current=sel.getRangeAt(0);
         for(const row of root.querySelectorAll(block)){
           if(!row.querySelector(block)&&current.intersectsNode(row)){
             row.style.removeProperty("text-align");
             row.setAttribute("align",align);
           }
         }
       }
     }else document.execCommand(cmd,false,value||null);
     remember();
   }
   tools.ontoggle=()=>{if(!tools.open)showColors(false)};
   root.closest(".reader").addEventListener("pointerdown",e=>{
     if(!palette.hidden&&!palette.contains(e.target)&&!color.contains(e.target))showColors(false);
   },true);
   tools.onclick=e=>run(e.target.closest("button"));
   tools.onchange=e=>run(e.target.closest("select"));
 }
 return {toolbar,mount,paint,read};
})();
