import { createServer } from "./server"

interface Note {
  id: number
  title: string
  done: boolean
}

const notes: Note[] = [
  { id: 1, title: "sketch the landing page", done: true },
  { id: 2, title: "write the onboarding copy", done: false },
  { id: 3, title: "ship a tiny release", done: false },
]

export function summarize(items: Note[]): string {
  const open = items.filter((note) => !note.done)
  return `${open.length} of ${items.length} still open`
}

const server = createServer({ port: 3000 })

server.on("request", (request: { method: string; path: string }) => {
  const message = summarize(notes)
  console.log(`→ ${request.method} ${request.path}  -  ${message}`)
})

export { notes, server }
