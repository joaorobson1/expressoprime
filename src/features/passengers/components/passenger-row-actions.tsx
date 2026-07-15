'use client'

import { MessageCircle, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { whatsappLink } from '@/lib/formatters'
import { deletePassenger } from '../actions'
import type { Passenger } from '../queries'
import { PassengerFormDialog } from './passenger-form-dialog'

export function PassengerRowActions({ passenger }: { passenger: Passenger }) {
  const [editing, setEditing] = useState(false)

  return (
    <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Ações">
            <MoreHorizontal className="size-4" aria-hidden />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil className="size-4" aria-hidden />
            Editar
          </DropdownMenuItem>

          <DropdownMenuItem asChild>
            <a href={whatsappLink(passenger.phone)} target="_blank" rel="noreferrer">
              <MessageCircle className="size-4" aria-hidden />
              WhatsApp
            </a>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <ConfirmDialog
            title="Excluir passageiro?"
            description={`${passenger.full_name} sai das listagens, mas o histórico de viagens e a receita das passagens dele são preservados.`}
            confirmLabel="Excluir"
            successMessage="Passageiro excluído."
            action={deletePassenger}
            payload={{ id: passenger.id }}
            trigger={
              <DropdownMenuItem
                variant="destructive"
                onSelect={(e) => e.preventDefault()}
              >
                <Trash2 className="size-4" aria-hidden />
                Excluir
              </DropdownMenuItem>
            }
          />
        </DropdownMenuContent>
      </DropdownMenu>

      {/*
        Controlado e fora do DropdownMenu: se o Dialog fosse filho do menu, ele
        seria desmontado no instante em que o menu fecha — e nunca apareceria.
      */}
      <PassengerFormDialog
        passenger={passenger}
        open={editing}
        onOpenChange={setEditing}
      />
    </div>
  )
}
