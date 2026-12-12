import { InquiryForm } from '../components/Forms'

export const metadata = { title: 'Contact' }

export default function ContactPage() {
  return (
    <div className="shell narrow section">
      <h1>Contact us</h1>
      <p className="lead">Questions about buying, selling or partnering with us? Write to us.</p>
      <InquiryForm type="general" />
    </div>
  )
}
