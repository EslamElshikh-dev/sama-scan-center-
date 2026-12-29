// Start just the initial authenticated request in parallel with the UI.
// This script is optional. A late load must not create a second request.
(()=>{
 const params=new URLSearchParams(location.search);
 if(params.get("preview")==="1"||document.hidden||window.samaBootClaimed||!window.AbortSignal?.timeout)return;
 const inbox=!!window.ReadableStream&&!!window.TextDecoder&&params.get("write")!=="1";
 const started=performance.now();
 const response=fetch("/mail/api",{method:"POST",credentials:"same-origin",cache:"no-store",
   headers:{"content-type":"application/json","x-sama-mail":"1"},
   body:JSON.stringify({action:"me",inbox,quick:true}),signal:AbortSignal.timeout(63000)
 }).then(r=>({r,firstByte:performance.now()}),()=>null);
 window.samaStartup={started,response};
})();
