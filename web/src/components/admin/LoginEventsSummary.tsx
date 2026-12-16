import type { Payload, TypedUser } from 'payload'
import React from 'react'

import LoginActivityWidget from './stats/LoginActivityWidget'

/** Nad tabelą historii logowań: podsumowanie 24 h i link do statystyk (bez powtarzania tabeli). */
export default async function LoginEventsSummary({ payload, user }: { payload: Payload; user?: TypedUser | null }) {
  return <LoginActivityWidget payload={payload} user={user} limit={0} />
}
