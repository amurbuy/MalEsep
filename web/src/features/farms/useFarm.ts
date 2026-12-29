import { useOutletContext } from 'react-router'

import type { Me } from '@/features/auth/api'
import type { Farm } from './api'

export type FarmContext = Me & { farm: Farm }

/** The farm from the URL. Available on every page inside FarmScope. */
export const useFarm = () => useOutletContext<FarmContext>().farm
