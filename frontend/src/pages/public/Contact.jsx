import { EnquiryForm } from '../../components/ContactForms'

export default function Contact() {
  return (
    <div className="container section contact">
      <div className="contact-info">
        <h1>Contact us</h1>
        <p className="lead">Have a question about financing options, trade-ins or a specific model? Send us a message and a member of our sales team will get back to you.</p>
        <dl className="contact-list">
          <div><dt>Showroom hours</dt><dd>Saturday – Thursday, 09:00 – 20:00</dd></div>
          <div><dt>Response time</dt><dd>Usually within one working day</dd></div>
        </dl>
      </div>
      <div className="card">
        <h2>General enquiry</h2>
        <EnquiryForm />
      </div>
    </div>
  )
}
