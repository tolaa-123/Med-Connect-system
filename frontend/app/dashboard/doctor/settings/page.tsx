'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'

export default function DoctorSettingsPage() {
  const [emailReminders, setEmailReminders] = useState(true)
  const [smsReminders, setSmsReminders] = useState(false)
  const [showPhoneToPatients, setShowPhoneToPatients] = useState(true)

  const save = () => {
    toast.success('Settings saved locally for now')
  }

  return (
    <div className="max-w-2xl space-y-6">
      <h2 className="text-2xl font-bold">Doctor Settings</h2>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Notifications</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center justify-between text-sm">
            <span>Email appointment reminders</span>
            <input type="checkbox" checked={emailReminders} onChange={(e) => setEmailReminders(e.target.checked)} />
          </label>
          <label className="flex items-center justify-between text-sm">
            <span>SMS appointment reminders</span>
            <input type="checkbox" checked={smsReminders} onChange={(e) => setSmsReminders(e.target.checked)} />
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Privacy</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center justify-between text-sm">
            <span>Show phone number to patients</span>
            <input type="checkbox" checked={showPhoneToPatients} onChange={(e) => setShowPhoneToPatients(e.target.checked)} />
          </label>
        </CardContent>
      </Card>

      <Button onClick={save}>Save Settings</Button>
    </div>
  )
}
