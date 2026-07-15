import 'server-only'

import ExcelJS from 'exceljs'
import type { Report } from '@/features/reports/types'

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
    sheet.addRow(
      report.columns.map((column) => {
        const value = row[column.key]

        if (column.format === 'date' && typeof value === 'string' && value) {
          return new Date(value)
        }
        return value ?? ''
      }),
    )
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
