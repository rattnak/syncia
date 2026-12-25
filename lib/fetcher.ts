/** Calls our own API. Throws with a message that can be shown to the user. */
export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new Error('Could not reach Syncia. Check your connection and try again.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401) throw new Error('Your session has expired. Reload the page to sign in again.')
    throw new Error(data?.error ?? 'Something went wrong. Please try again.')
  }
  return data as T
}

export const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : 'Something went wrong. Please try again.'
