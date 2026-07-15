'use client'

import { Loader2, Lock, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useActionForm } from '@/hooks/use-action-form'
import { createCategory, deleteCategory } from '../actions'
import type { Category } from '../queries'
import { categorySchema } from '../schemas'

export function CategoryManager({ categories }: { categories: Category[] }) {
  const income = categories.filter((c) => c.type === 'income')
  const expense = categories.filter((c) => c.type === 'expense')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Categorias classificam cada lançamento e alimentam o gráfico de despesas.
        </p>
        <NewCategoryDialog />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <CategoryList title="Entradas" categories={income} />
        <CategoryList title="Saídas" categories={expense} />
      </div>
    </div>
  )
}

function CategoryList({ title, categories }: { title: string; categories: Category[] }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">{title}</h3>

      <ul className="divide-y rounded-xl border">
        {categories.map((category) => (
          <li key={category.id} className="flex items-center gap-3 px-3 py-2.5">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: category.color }}
              aria-hidden
            />
            <span className="flex-1 truncate text-sm">{category.name}</span>

            {category.is_system ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="flex size-8 items-center justify-center text-muted-foreground">
                    <Lock className="size-3.5" aria-hidden />
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  Categoria do sistema — a receita das passagens depende dela.
                </TooltipContent>
              </Tooltip>
            ) : (
              <ConfirmDialog
                title="Excluir categoria?"
                description={`"${category.name}" sai da lista. Só é possível excluir categorias sem lançamentos.`}
                confirmLabel="Excluir"
                successMessage="Categoria excluída."
                action={deleteCategory}
                payload={{ id: category.id }}
                trigger={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-destructive"
                    aria-label={`Excluir ${category.name}`}
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </Button>
                }
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function NewCategoryDialog() {
  const [open, setOpen] = useState(false)

  const { form, submit, isPending } = useActionForm({
    schema: categorySchema,
    defaultValues: {
      name: '',
      type: 'expense' as const,
      color: '#64748b',
      icon: '',
    },
    action: createCategory,
    successMessage: 'Categoria criada.',
    onSuccess: () => {
      setOpen(false)
      form.reset()
    },
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" aria-hidden />
          Nova categoria
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Nova categoria</DialogTitle>
          <DialogDescription>Para classificar entradas e saídas.</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={submit} className="space-y-4">
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <Tabs value={field.value} onValueChange={field.onChange}>
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger value="expense">Saída</TabsTrigger>
                      <TabsTrigger value="income">Entrada</TabsTrigger>
                    </TabsList>
                  </Tabs>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome</FormLabel>
                  <FormControl>
                    <Input placeholder="Seguro do veículo" autoFocus {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="color"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cor</FormLabel>
                  <FormControl>
                    <div className="flex items-center gap-2">
                      <Input
                        type="color"
                        className="h-9 w-14 cursor-pointer p-1"
                        {...field}
                      />
                      <Input className="tabular flex-1" {...field} />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Criar
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
