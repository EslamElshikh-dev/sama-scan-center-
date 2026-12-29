import { checkMail } from "@/lib/sama-mail/gateway.mjs";
export const runtime = "nodejs";
export const preferredRegion = "fra1";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
export function GET(request: Request) {
  return checkMail(request);
}
