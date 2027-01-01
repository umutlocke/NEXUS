type Resolver = (id: string) => string

let resolve: Resolver | undefined

export function registerTerminalProjects(fn: Resolver) {
  resolve = fn
}

export function resolveTerminalProject(id: string) {
  if (!resolve) throw Error('Projektordner nicht zugelassen.')
  return resolve(id)
}
