import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '@/i18n'
import { fakeBackend, json, pair } from '@/test/backend'
import * as google from './google'
import { GoogleButton } from './GoogleButton'
import { getUserId } from './session'

const config = vi.hoisted(() => ({ clientId: 'client-1' as string | undefined }))

vi.mock('./google', () => ({
  get GOOGLE_CLIENT_ID() {
    return config.clientId
  },
  loadGoogle: vi.fn(),
  setCredentialHandler: vi.fn(),
}))

const renderButton = vi.fn((parent: HTMLElement) => parent.append('google-button'))

describe('GoogleButton', () => {
  beforeEach(async () => {
    config.clientId = 'client-1'
    vi.mocked(google.loadGoogle).mockResolvedValue({ initialize: vi.fn(), renderButton })
    await i18n.changeLanguage('ru')
  })

  it('is hidden without a client id', () => {
    config.clientId = undefined
    const { container } = render(<GoogleButton onError={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('sends the Google token to the server and reports a refusal', async () => {
    const onError = vi.fn()
    render(<GoogleButton onError={onError} />)
    await screen.findByText('google-button')
    const onCredential = vi.mocked(google.setCredentialHandler).mock.lastCall![0]!

    fakeBackend({ '/auth/google': () => json(401, { detail: 'invalid_google_token' }) })
    onCredential('bad')
    await vi.waitFor(() => expect(onError).toHaveBeenLastCalledWith('errors.invalid_google_token'))

    const calls = fakeBackend({ '/auth/google': () => json(200, pair('g1', 'a')) })
    onCredential('good')
    await vi.waitFor(() => expect(getUserId()).toBe('g1'))
    expect(calls[0].body).toEqual({ id_token: 'good', lang: 'ru' })
  })

  it('recovers when the connection comes back', async () => {
    vi.mocked(google.loadGoogle).mockRejectedValueOnce(new Error('offline'))
    render(<GoogleButton onError={vi.fn()} />)
    expect(await screen.findByText('Вход через Google сейчас недоступен')).toBeInTheDocument()

    act(() => void window.dispatchEvent(new Event('online')))
    expect(await screen.findByText('google-button')).toBeInTheDocument()
    expect(screen.queryByText('Вход через Google сейчас недоступен')).not.toBeInTheDocument()
  })
})
