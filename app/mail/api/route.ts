import { handle } from "@/lib/sama-mail/gateway.mjs";
export const runtime = "nodejs";
export const preferredRegion = "fra1";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export function POST(request: Request) {
  return handle(request, process.env.SAMA_MAIL_CONFIG);
}
