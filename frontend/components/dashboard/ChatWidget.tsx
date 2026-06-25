'use client'

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { Bot, Loader2, MessageCircle, Paperclip, Send, X } from 'lucide-react'
import { chatbotApi } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type ChatAction = {
  type: 'api' | 'link'
  label: string
  endpoint: string
  payload?: Record<string, any>
}

type Conversation = {
  id: string
  title: string
  updated_at: string
}

type ChatMessage = {
  id: string
  sender: 'user' | 'bot'
  message_text: string
  message_type: 'text' | 'action' | 'result' | 'error' | 'file'
  action_name?: string | null
  action_payload?: {
    actions?: ChatAction[]
    data?: any
    file_url?: string
    file_name?: string
  }
  created_at: string
}

const isNearMeQuery = (text: string) => /near me|nearest|nearby/i.test(text)

const formatTime = (value: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Addis_Ababa',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value))

export default function ChatWidget() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [loadingConversations, setLoadingConversations] = useState(false)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [typing, setTyping] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const messageBottomRef = useRef<HTMLDivElement | null>(null)

  const enabled = useMemo(() => {
    if (!user?.role) return false
    return ['patient', 'doctor', 'pharmacist'].includes(user.role)
  }, [user?.role])

  useEffect(() => {
    setConversations([])
    setMessages([])
    setActiveConversationId(null)
  }, [user?.id])

  useEffect(() => {
    if (!open || !enabled) return

    let mounted = true
    const loadConversations = async () => {
      setLoadingConversations(true)
      try {
        const { data } = await chatbotApi.listConversations()
        if (!mounted) return
        const rows = data.data || []
        setConversations(rows)

        if (rows.length > 0) {
          setActiveConversationId(rows[0].id)
        } else {
          const create = await chatbotApi.createConversation('Smart Assistant')
          const conv = create.data.data
          setConversations([conv])
          setActiveConversationId(conv.id)
        }
      } finally {
        if (mounted) setLoadingConversations(false)
      }
    }

    loadConversations()

    return () => {
      mounted = false
    }
  }, [open, enabled])

  useEffect(() => {
    if (!activeConversationId || !open) return

    let mounted = true
    const loadMessages = async () => {
      setLoadingMessages(true)
      try {
        const { data } = await chatbotApi.getMessages(activeConversationId)
        if (!mounted) return
        setMessages(data.data || [])
      } finally {
        if (mounted) setLoadingMessages(false)
      }
    }

    loadMessages()

    return () => {
      mounted = false
    }
  }, [activeConversationId, open])

  useEffect(() => {
    messageBottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, typing])

  useEffect(() => {
    const openHandler = () => setOpen(true)
    window.addEventListener('medconnect-open-chat', openHandler)
    return () => window.removeEventListener('medconnect-open-chat', openHandler)
  }, [])

  if (!enabled) return null

  const addLocationIfNeeded = async (text: string) => {
    if (!isNearMeQuery(text) || typeof navigator === 'undefined' || !navigator.geolocation) return undefined

    return new Promise<{ lat: number; lng: number; radius: number } | undefined>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            radius: 15,
          })
        },
        () => resolve(undefined),
        { timeout: 5000 }
      )
    })
  }

  const refreshMessages = async (conversationId: string) => {
    const { data } = await chatbotApi.getMessages(conversationId)
    setMessages(data.data || [])
  }

  const ensureConversationId = async () => {
    if (activeConversationId) return activeConversationId
    const create = await chatbotApi.createConversation('Smart Assistant')
    const conv = create.data.data
    setConversations((prev) => [conv, ...prev])
    setActiveConversationId(conv.id)
    return conv.id as string
  }

  const sendMessage = async (message: string, extraPayload?: Record<string, any>) => {
    if (!message.trim()) return

    setSending(true)
    setTyping(true)
    try {
      let conversationId = await ensureConversationId()
      const location = await addLocationIfNeeded(message)
      try {
        await chatbotApi.sendMessage({
          conversation_id: conversationId,
          message,
          ...(location ? { location } : {}),
          ...(extraPayload || {}),
        })
      } catch (error: any) {
        const responseMessage = String(error?.response?.data?.message || '')
        if (error?.response?.status === 404 && /conversation not found/i.test(responseMessage)) {
          const create = await chatbotApi.createConversation('Smart Assistant')
          const conv = create.data.data
          conversationId = conv.id
          setActiveConversationId(conversationId)
          setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)])

          await chatbotApi.sendMessage({
            conversation_id: conversationId,
            message,
            ...(location ? { location } : {}),
            ...(extraPayload || {}),
          })
        } else {
          throw error
        }
      }

      setInput('')
      await refreshMessages(conversationId)
      const { data } = await chatbotApi.listConversations()
      setConversations(data.data || [])
    } catch (error: any) {
      const fallbackMessage = error?.response?.data?.message || 'Request failed. Please try again.'
      setMessages((prev) => ([
        ...prev,
        {
          id: `local-error-${Date.now()}`,
          sender: 'bot',
          message_text: fallbackMessage,
          message_type: 'error',
          created_at: new Date().toISOString(),
        } as ChatMessage,
      ]))
    } finally {
      setTyping(false)
      setSending(false)
    }
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    await sendMessage(input)
  }

  const onUploadFile = async (file: File) => {
    if (!activeConversationId) return

    setUploading(true)
    try {
      await chatbotApi.uploadFile(activeConversationId, file)
      await refreshMessages(activeConversationId)
    } finally {
      setUploading(false)
    }
  }

  const runAction = async (action: ChatAction) => {
    if (!activeConversationId) return

    if (action.type === 'link') {
      window.location.href = action.endpoint
      return
    }

    const payload = action.payload || {}
    if (payload.message) {
      await sendMessage(payload.message)
      return
    }

    await sendMessage(`Run action: ${action.label}`, payload)
  }

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-5 right-5 z-50 rounded-full bg-emerald-600 text-white shadow-xl hover:bg-emerald-700 h-14 w-14 flex items-center justify-center"
        aria-label="Open smart assistant"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>

      {open && (
        <div className="fixed inset-2 md:inset-auto md:bottom-24 md:right-5 z-50 bg-white border rounded-2xl shadow-2xl w-auto md:w-[900px] h-auto md:h-[75vh] overflow-hidden flex">
          <aside className="w-1/3 md:w-72 border-r bg-slate-50">
            <div className="px-4 py-3 border-b bg-white">
              <p className="text-sm font-semibold">Smart Assistant</p>
              <p className="text-xs text-slate-500">{user?.role} workspace</p>
            </div>

            <div className="p-2 overflow-y-auto h-[calc(100%-60px)]">
              {loadingConversations ? (
                <div className="p-4 text-sm text-slate-500 flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading conversations...
                </div>
              ) : (
                conversations.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setActiveConversationId(c.id)}
                    className={`w-full text-left rounded-lg px-3 py-2 mb-2 border ${
                      activeConversationId === c.id
                        ? 'border-emerald-300 bg-emerald-50'
                        : 'border-transparent bg-white hover:border-slate-200'
                    }`}
                  >
                    <p className="text-sm font-medium truncate">{c.title || 'Conversation'}</p>
                    <p className="text-xs text-slate-500 truncate">{formatTime(c.updated_at)}</p>
                  </button>
                ))
              )}
            </div>
          </aside>

          <section className="flex-1 flex flex-col">
            <div className="px-4 py-3 border-b bg-white flex items-center gap-2">
              <Bot className="h-5 w-5 text-emerald-600" />
              <div>
                <p className="text-sm font-semibold">MedConnect Smart Assistant</p>
                <p className="text-xs text-slate-500">Timezone: Africa/Addis_Ababa</p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-100 p-4 space-y-3">
              {loadingMessages ? (
                <div className="text-sm text-slate-500 flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading messages...
                </div>
              ) : messages.length === 0 ? (
                <div className="text-sm text-slate-500">Start by asking something like: "Find paracetamol near me".</div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[85%] rounded-xl px-3 py-2 ${
                      m.sender === 'user'
                        ? 'ml-auto bg-emerald-600 text-white'
                        : m.message_type === 'error'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : 'bg-white text-slate-900 border border-slate-200'
                    }`}
                  >
                    <p className="text-sm whitespace-pre-wrap">{m.message_text}</p>

                    {m.message_type === 'file' && m.action_payload?.file_url && (
                      <a
                        href={m.action_payload.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs underline mt-1 inline-block"
                      >
                        Open file: {m.action_payload.file_name || 'attachment'}
                      </a>
                    )}

                    {m.sender === 'bot' && Array.isArray(m.action_payload?.actions) && m.action_payload!.actions!.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {m.action_payload!.actions!.map((a, index) => (
                          <Button
                            key={`${m.id}-${index}`}
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => runAction(a)}
                          >
                            {a.label}
                          </Button>
                        ))}
                      </div>
                    )}

                    <p className="text-[11px] opacity-70 mt-1">{formatTime(m.created_at)}</p>
                  </div>
                ))
              )}

              {typing && (
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border bg-white text-xs text-slate-500">
                  <Loader2 className="h-3 w-3 animate-spin" /> Assistant is typing...
                </div>
              )}
              <div ref={messageBottomRef} />
            </div>

            <form onSubmit={onSubmit} className="border-t bg-white p-3">
              <div className="flex gap-2">
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask assistant to search, reserve, book, update inventory..."
                  disabled={sending || uploading || !activeConversationId}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || !activeConversationId}
                >
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                </Button>
                <Button type="submit" disabled={sending || !input.trim() || !activeConversationId}>
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept="image/*,application/pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void onUploadFile(file)
                  e.currentTarget.value = ''
                }}
              />
            </form>
          </section>
        </div>
      )}
    </>
  )
}
