export const metadata = { title: 'Terms of Service — Med-Connect' }

export default function TermsPage() {
  return (
    <div className="container py-16 max-w-3xl">
      <h1 className="text-4xl font-bold mb-2">Terms of Service</h1>
      <p className="text-muted-foreground mb-8">Last updated: January 2025</p>
      <div className="space-y-6 text-muted-foreground">
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">1. Acceptance of Terms</h2>
          <p>By using Med-Connect, you agree to these terms. If you do not agree, please do not use our platform.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">2. Platform Description</h2>
          <p>Med-Connect is an information and connection platform. We connect patients with pharmacies and doctors. We are not a healthcare provider and do not provide medical advice.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">3. User Responsibilities</h2>
          <ul className="list-disc pl-6 space-y-1">
            <li>Provide accurate personal and health information</li>
            <li>Use the platform only for lawful purposes</li>
            <li>Not share your account credentials</li>
            <li>Consult qualified healthcare professionals for medical decisions</li>
          </ul>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">4. Healthcare Disclaimer</h2>
          <p>Med-Connect is not a substitute for professional medical advice, diagnosis, or treatment. Always seek the advice of qualified health providers with questions about medical conditions.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">5. Payments</h2>
          <p>Payments are processed through Chapa. By making a payment, you agree to Chapa's terms of service. Med-Connect is not responsible for payment processing errors.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">6. Limitation of Liability</h2>
          <p>Med-Connect is not liable for any damages arising from use of the platform, including medical decisions made based on information found here.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">7. Contact</h2>
          <p>Legal inquiries: legal@med-connect.et</p>
        </section>
      </div>
    </div>
  )
}
