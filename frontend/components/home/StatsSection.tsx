const stats = [
  { value: '500+', label: 'Verified Pharmacies' },
  { value: '200+', label: 'Certified Doctors' },
  { value: '10,000+', label: 'Patients Served' },
  { value: '50,000+', label: 'Medicines Available' },
]

export default function StatsSection() {
  return (
    <section className="py-12 bg-primary">
      <div className="container">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {stats.map((s) => (
            <div key={s.label} className="text-center text-white">
              <div className="text-3xl md:text-4xl font-extrabold mb-1">{s.value}</div>
              <div className="text-sm text-blue-100">{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
