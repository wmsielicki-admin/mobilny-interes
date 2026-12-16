import { redirect } from 'next/navigation'

/** Stary adres /admin/administracja: wszystko jest teraz na pulpicie (/admin). */
export default function AdminPage() {
  redirect('/admin#setup')
}
