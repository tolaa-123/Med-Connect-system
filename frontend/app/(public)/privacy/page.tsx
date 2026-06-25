export const metadata = { title: 'Privacy Policy — Med-Connect' }

export default function PrivacyPage() {
  return (
    <div className="container py-16 max-w-3xl">
      <h1 className="text-4xl font-bold mb-2">Privacy Policy</h1>
      <p className="text-muted-foreground mb-8">Last updated: January 2025</p>
      <div className="space-y-6 text-muted-foreground">
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">1. Information We Collect</h2>
          <p>We collect information you provide directly: name, email, phone number, and health-related information necessary to provide our services. We also collect usage data to improve the platform.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">2. How We Use Your Information</h2>
          <ul className="list-disc pl-6 space-y-1">
            <li>To provide and improve our healthcare platform services</li>
            <li>To connect you with doctors and pharmacies</li>
            <li>To process payments securely</li>
            <li>To send appointment reminders and health notifications</li>
            <li>To comply with Ethiopian healthcare regulations</li>
          </ul>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">3. Data Security</h2>
          <p>We use industry-standard encryption and security measures to protect your personal and health data. All data is stored on secure servers with regular backups.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">4. Data Sharing</h2>
          <p>We do not sell your personal data. We share data only with healthcare providers you interact with through our platform, and with payment processors to complete transactions.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">5. Your Rights</h2>
          <p>You have the right to access, correct, or delete your personal data. Contact us at privacy@med-connect.et to exercise these rights.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-gray-900 mb-3">6. Contact</h2>
          <p>For privacy concerns: privacy@med-connect.et | +251 911 000 000</p>
        </section>
      </div>
    </div>
  )
}
