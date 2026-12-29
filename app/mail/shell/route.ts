// A separate, versioned, credential-free resource for the installed app.
// Never persist responses to /mail or /mail/api in the service worker.
import { GET as publicLayout } from "../route";

export const dynamic = "force-static";

export function GET() {
  const shell = publicLayout();
  shell.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  shell.headers.set("X-Sama-Shell", "11");
  return shell;
}
