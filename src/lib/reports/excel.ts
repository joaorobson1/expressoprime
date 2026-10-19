import 'server-only'

import { tz } from '@date-fns/tz'
import { format } from 'date-fns'
import ExcelJS from 'exceljs'
import type { Report } from '@/features/reports/types'
import { TIMEZONE } from '@/lib/formatters'

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/**
 * Célula de data no Excel.
 *
 * O Excel não tem fuso: a célula guarda a data "de parede". O exceljs grava o
 * `Date` pelo valor UTC — então montamos um Date cujo UTC É o horário de
 * Brasília. Sem isso, a partida das 22:00 de 10/03 virava 11/03 01:00.
 *
 *  - 'YYYY-MM-DD' (lançamento): data de calendário, sem hora.
 *  - instante ISO (partida): convertido para Brasília, com hora.
 */
function toExcelDate(value: string): { date: Date; hasTime: boolean } | null {
  if (DATE_ONLY.test(value)) {
    const [y, m, d] = value.split('-').map(Number) as [number, number, number]
    return { date: new Date(Date.UTC(y, m - 1, d)), hasTime: false }
  }

  const instant = new Date(value)
  if (Number.isNaN(instant.getTime())) return null

  const wall = format(instant, 'yyyy-MM-dd-HH-mm-ss', { in: tz(TIMEZONE) })
  const [y, mo, d, h, mi, s] = wall.split('-').map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ]
  return { date: new Date(Date.UTC(y, mo - 1, d, h, mi, s)), hasTime: true }
}

/**
 * Gera o .xlsx no SERVIDOR.
 *
 * No navegador, montar uma planilha de milhares de linhas congela a aba — e o
 * motorista abriria isso num celular modesto. Aqui o arquivo sai pronto,
 * como stream.
 *
 * Números vão como NÚMERO (não texto formatado): quem abre no Excel precisa
 * conseguir somar a coluna. A formatação de moeda é do FORMATO da célula, não
 * do valor.
 */
export async function reportToExcel(report: Report): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Expresso Prime'
  workbook.created = new Date(report.generatedAt)

  const sheet = workbook.addWorksheet(report.title.slice(0, 31), {
    views: [{ state: 'frozen', ySplit: 4 }], // cabeçalho fixo ao rolar
  })

  /* ------------------------------- Cabeçalho ------------------------------- */

  const lastColumn = report.columns.length

  sheet.mergeCells(1, 1, 1, lastColumn)
  const titleCell = sheet.getCell(1, 1)
  titleCell.value = `Expresso Prime — ${report.title}`
  titleCell.font = { size: 14, bold: true }

  sheet.mergeCells(2, 1, 2, lastColumn)
  sheet.getCell(2, 1).value = report.subtitle
  sheet.getCell(2, 1).font = { size: 10, color: { argb: 'FF666666' } }

  sheet.addRow([])

  /* -------------------------------- Colunas -------------------------------- */

  const headerRow = sheet.addRow(report.columns.map((c) => c.label))
  headerRow.font = { bold: true }
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF1F5F9' },
  }
  headerRow.alignment = { vertical: 'middle' }
  headerRow.height = 20

  report.columns.forEach((column, index) => {
    const sheetColumn = sheet.getColumn(index + 1)
    sheetColumn.width = Math.max(12, Math.round((column.width ?? 1) * 16))

    if (column.format === 'currency') {
      sheetColumn.numFmt = 'R$ #,##0.00'
      sheetColumn.alignment = { horizontal: 'right' }
    } else if (column.format === 'number') {
      sheetColumn.numFmt = '#,##0'
      sheetColumn.alignment = { horizontal: 'right' }
    } else if (column.format === 'date') {
      sheetColumn.numFmt = 'dd/mm/yyyy'
    }
  })

  /* --------------------------------- Linhas -------------------------------- */

  for (const row of report.rows) {
    const withTime: number[] = []

    const sheetRow = sheet.addRow(
      report.columns.map((column, index) => {
        const value = row[column.key]

        if (column.format === 'date' && typeof value === 'string' && value) {
          const parsed = toExcelDate(value)
          if (!parsed) return value
          if (parsed.hasTime) withTime.push(index + 1)
          return parsed.date
        }
        return value ?? ''
      }),
    )

    for (const columnNumber of withTime) {
      sheetRow.getCell(columnNumber).numFmt = 'dd/mm/yyyy hh:mm'
    }
  }

  /* --------------------------------- Totais -------------------------------- */

  if (report.totals) {
    const totalsRow = sheet.addRow(
      report.columns.map((column) => report.totals![column.key] ?? ''),
    )
    totalsRow.font = { bold: true }
    totalsRow.border = { top: { style: 'thin' } }
  }

  sheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: lastColumn },
  }

  const buffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(buffer)
}
