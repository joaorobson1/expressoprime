'use server'

import { z } from 'zod'
import { action } from '@/core/action'
import { createClient } from '@/lib/supabase/server'

export const markNotificationRead = action({
  schema: z.object({ id: z.uuid() }),
  handler: async ({ id }, { user }) => {
    const supabase = await createClient()

    const { error } = await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', user.id)

    if (error) throw error
  },
})

export const markAllNotificationsRead = action({
  schema: z.void(),
  handler: async (_input, { user }) => {
    const supabase = await createClient()

    const { error } = await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .is('read_at', null)

    if (error) throw error
  },
})
