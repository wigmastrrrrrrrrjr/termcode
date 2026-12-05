export interface Request {
  method: string
  path: string
}

type Handler = (request: Request) => void

export function createServer(options: { port: number }) {
  const handlers: Handler[] = []

  return {
    port: options.port,
    on(event: "request", handler: Handler) {
      if (event === "request") handlers.push(handler)
      return this
    },
    handle(request: Request) {
      for (const handler of handlers) handler(request)
    },
  }
}
