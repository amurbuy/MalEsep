/** Google Identity Services: Google draws the button and returns a signed ID token. */
type CredentialResponse = { credential: string }

type GoogleAccountsId = {
  initialize(config: { client_id: string; callback: (response: CredentialResponse) => void }): void
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } }
  }
}

export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined

const SCRIPT_URL = 'https://accounts.google.com/gsi/client'

let ready: Promise<GoogleAccountsId> | null = null
let onCredential: ((idToken: string) => void) | null = null

/** Google allows one initialize() per page, so the current handler is swapped instead. */
export function setCredentialHandler(handler: ((idToken: string) => void) | null): void {
  onCredential = handler
}

export function loadGoogle(clientId: string): Promise<GoogleAccountsId> {
  ready ??= new Promise<GoogleAccountsId>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => {
      const id = window.google!.accounts.id
      id.initialize({
        client_id: clientId,
        callback: ({ credential }) => onCredential?.(credential),
      })
      resolve(id)
    }
    script.onerror = () => {
      script.remove()
      ready = null // Let the next visit try again.
      reject(new Error('Google script failed to load'))
    }
    document.head.append(script)
  })
  return ready
}
