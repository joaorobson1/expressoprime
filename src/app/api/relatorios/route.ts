import { NextResponse, type NextRequest } from 'next/server'
import { getSessionUser } from '@/features/auth/queries'
import { buildReport } from '@/features/reports/queries'
import { reportParamsSchema } from '@/features/reports/types'
import { reportToExcel } from '@/lib/reports/excel'
import { reportToPdf } from '@/lib/reports/pdf'

/**
 * Download de relatório: /api/relatorios?type=trips&format=pdf&from=…&to=…
 *
 * É um Route Handler, não uma Server Action, porque a resposta é um ARQUIVO
 * BINÁRIO — Server Actions só devolvem dados serializáveis.
 *
 * A autorização é refeita aqui: uma rota de API é acessível por URL direta, e a
 * checagem do layout do admin não a alcança.
 */
export async function GET(request: NextRequest) {
  const user = await getSessionUser()

  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  }
  if (user.profile.role !== 'admin') {
    return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  }

  const searchParams = Object.fromEntries(request.nextUrl.searchParams)
  const parsed = reportParamsSchema.safeParse(searchParams)

  if (!parsed.success) {
    return NextResponse.json({ error: 'Parâmetros inválidos.' }, { status: 400 })
  }

  const format = searchParams.format === 'excel' ? 'excel' : 'pdf'

  try {
    const report = await buildReport(parsed.data)

    const filename = `expressoprime-${parsed.data.type}-${parsed.data.from}-a-${parsed.data.to}`

    if (format === 'excel') {
      const buffer = await reportToExcel(report)

      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${filename}.xlsx"`,
          'Cache-Control': 'no-store',
        },
      })
    }

    const buffer = await reportToPdf(report)

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}.pdf"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('[relatorios]', error)
    return NextResponse.json({ error: 'Falha ao gerar o relatório.' }, { status: 500 })
  }
}
