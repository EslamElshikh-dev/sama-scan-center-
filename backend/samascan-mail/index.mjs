// Only our server knows the gateway key. The RPC verifies its hash before any operation.
export function gateway(env, invoke = fetch) {
  const respond = (value, status = 200) => Response.json(value, {status,headers:{"cache-control":"private,no-store"}});
  return async (req) => {
    if (req.method !== "POST") return respond({},405);
    const gatewayKey = req.headers.get("x-mail-gateway");
    if (!/^[a-f0-9]{64}$/.test(gatewayKey || "")) return respond({},403);
    try {
      if (Number(req.headers.get("content-length")) > 1700) return respond({},413);
      const input = await req.json();
      if (!["login","logout","verify","change","dispatch"].includes(input.op)) return respond({},400);
      const key = env.get("SUPABASE_SERVICE_ROLE_KEY");
      const response = await invoke(env.get("SUPABASE_URL")+"/rest/v1/rpc/samascan_mail_session", {
        method: "POST", signal:AbortSignal.timeout(8000),
        headers: {apikey:key, authorization:"Bearer "+key, "content-type":"application/json"},
        body: JSON.stringify({gateway:gatewayKey,op:input.op,ticket:input.ticket??null,login_name:input.name??null,
          passphrase:input.password??null,request_key:input.key??null})
      });
      if(response.ok) return respond(await response.json());
    } catch { /* Never log credentials or internal exceptions. */ }
    return respond({ok:false,code:"service"},503);
  };
}
if (globalThis.Deno?.serve) globalThis.Deno.serve(gateway(globalThis.Deno.env));
