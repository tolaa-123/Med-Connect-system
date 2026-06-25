export const metadata = {
  title: 'FAQ - Med-Connect',
  description: 'Frequently asked questions about Med-Connect pricing, onboarding, and operations.',
}

const faqs = [
  {
    q: 'How long does onboarding take?',
    a: 'Most pharmacies and clinics are onboarded in 3 to 7 business days, depending on branch count and data migration needs.',
  },
  {
    q: 'Can we run multiple branches in one account?',
    a: 'Yes. Growth and Enterprise plans support multi-branch management with branch-level staff access and reporting.',
  },
  {
    q: 'Do you support Ethiopian payments?',
    a: 'Yes. Med-Connect supports online payment integrations, including Chapa, and records payment references and reconciliation data.',
  },
  {
    q: 'Can we migrate from paper or Excel records?',
    a: 'Yes. During onboarding we can assist with data import templates and guided migration to reduce operational disruption.',
  },
  {
    q: 'How is patient data secured?',
    a: 'Data is encrypted in transit, role-restricted in the application, and backed up regularly with controlled access policies.',
  },
]

export default function FAQPage() {
  return (
    <div className="container py-16 max-w-3xl">
      <h1 className="text-4xl font-bold text-gray-900 mb-4">Frequently Asked Questions</h1>
      <p className="text-muted-foreground mb-10">Answers to common questions from pharmacies, clinics, hospitals, and healthcare teams.</p>

      <div className="space-y-4">
        {faqs.map((faq) => (
          <div key={faq.q} className="rounded-xl border bg-white p-5">
            <h2 className="font-semibold text-gray-900">{faq.q}</h2>
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{faq.a}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
