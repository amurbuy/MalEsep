import { Link, useLocation } from 'react-router'

/** Link between sign-in and registration. Keeps the page the user was heading to. */
export function AuthLink({ to, children }: { to: string; children: string }) {
  const { state } = useLocation()
  return (
    <Link
      to={to}
      state={state}
      className="inline-flex min-h-12 items-center rounded-md px-1 font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {children}
    </Link>
  )
}
