import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'

/** Logo Mobilny Interes na ekranie logowania panelu. */
export default function Logo() {
  return (
    <div className="mi-login-brand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/mi/brand/logo.svg" alt="Mobilny Interes" width={256} height={48} />
      <p>Panel administracyjny</p>
    </div>
  )
}
