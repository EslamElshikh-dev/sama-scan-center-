export function handle(request: Request, config: string | undefined): Promise<Response>;
export function checkMail(request: Request): Promise<Response>;
export function checkOutbox(request: Request): Promise<Response>;
