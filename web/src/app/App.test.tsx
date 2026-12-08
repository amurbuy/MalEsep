import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import i18n, { LANGUAGE_STORAGE_KEY } from '@/i18n'
import { App } from './App'

describe('App', () => {
  beforeEach(async () => {
    // Each test starts from the same state: Kazakh, nothing saved.
    localStorage.clear()
    await i18n.changeLanguage('kk')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'ok', db: 'ok' }))),
    )
  })

  it('switches language between kk and ru', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Қош келдіңіз!' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Русский' }))
    expect(screen.getByRole('heading', { name: 'Добро пожаловать!' })).toBeInTheDocument()
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ru')
    expect(document.documentElement.lang).toBe('ru')

    await user.click(screen.getByRole('button', { name: 'Қазақша' }))
    expect(screen.getByRole('heading', { name: 'Қош келдіңіз!' })).toBeInTheDocument()
  })

  it('shows API status from /health', async () => {
    render(<App />)
    expect(await screen.findByText('Жұмыс істеп тұр')).toBeInTheDocument()
  })
})
