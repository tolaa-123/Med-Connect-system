'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { prescriptionsApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Upload, Loader2, CheckCircle, ChevronLeft, FileText } from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'

export default function UploadPrescriptionPage() {
  const router = useRouter()
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploaded, setUploaded] = useState(false)
  const [fileUrl, setFileUrl] = useState('')

  const handleFile = async (selectedFile: File) => {
    setFile(selectedFile)
    setUploading(true)
    try {
      const { data } = await prescriptionsApi.upload(selectedFile)
      setFileUrl(data.data.file_url)
      setUploaded(true)
      toast.success('Prescription uploaded successfully')
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Upload failed')
      setFile(null)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="max-w-lg space-y-6">
      <Button variant="ghost" className="gap-2" onClick={() => router.back()}>
        <ChevronLeft className="h-4 w-4" /> Back
      </Button>

      <div>
        <h2 className="text-2xl font-bold">Upload Prescription</h2>
        <p className="text-muted-foreground mt-1">Upload a physical prescription from your doctor</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><FileText className="h-4 w-4" />Prescription File</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {uploaded ? (
            <div className="flex flex-col items-center gap-3 py-6">
              <CheckCircle className="h-12 w-12 text-green-500" />
              <p className="font-medium text-green-700">Prescription uploaded successfully!</p>
              <p className="text-sm text-muted-foreground text-center">
                Your prescription has been saved. Share the link with your pharmacy or doctor.
              </p>
              {fileUrl && (
                <a
                  href={fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-primary hover:underline"
                >
                  View uploaded file →
                </a>
              )}
              <div className="flex gap-3 mt-2">
                <Button asChild>
                  <Link href="/dashboard/patient/prescriptions">View Prescriptions</Link>
                </Button>
                <Button variant="outline" onClick={() => { setFile(null); setUploaded(false); setFileUrl('') }}>
                  Upload Another
                </Button>
              </div>
            </div>
          ) : (
            <>
              <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors">
                {uploading ? (
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <p className="text-sm text-muted-foreground">Uploading...</p>
                  </div>
                ) : (
                  <>
                    <Upload className="h-8 w-8 text-muted-foreground mb-2" />
                    <p className="text-sm font-medium">Click to upload prescription</p>
                    <p className="text-xs text-muted-foreground mt-1">JPEG, PNG, WebP or PDF — max 5MB</p>
                  </>
                )}
                <input
                  type="file"
                  className="hidden"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  disabled={uploading}
                  onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                />
              </label>
              {file && !uploading && (
                <p className="text-sm text-muted-foreground text-center">Selected: {file.name}</p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
        <p className="text-sm text-blue-800">
          <strong>Note:</strong> Uploaded prescriptions are stored securely. You can share them with pharmacies when making reservations.
        </p>
      </div>
    </div>
  )
}
