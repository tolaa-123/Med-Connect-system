'use client'

import { Bot, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function AssistantPage() {
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="rounded-2xl border bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-3">
          <div className="h-10 w-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">MedConnect Smart Assistant</h1>
            <p className="text-sm text-slate-600">Patient, Doctor, and Pharmacist workflow automation</p>
          </div>
        </div>

        <p className="text-sm text-slate-700 leading-6">
          Use the assistant for medicine search, reservation processing, appointment support, prescription drafting,
          inventory updates, payment checks, and analytics. Commands support English and mixed Ethiopian usage.
        </p>

        <div className="mt-5">
          <Button
            onClick={() => window.dispatchEvent(new Event('medconnect-open-chat'))}
            className="gap-2"
          >
            <Sparkles className="h-4 w-4" />
            Open Smart Assistant
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border bg-slate-50 p-6">
        <p className="text-sm font-medium mb-2">Quick examples</p>
        <ul className="text-sm text-slate-700 space-y-2 list-disc pl-6">
          <li>Find paracetamol near me</li>
          <li>Reserve 2 amoxicillin</li>
          <li>Show low stock</li>
          <li>Create prescription for patient +251912345678: Paracetamol 500mg 3x daily 5 days</li>
        </ul>
      </div>
    </div>
  )
}
