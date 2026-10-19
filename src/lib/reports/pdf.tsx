import 'server-only'

import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from '@react-pdf/renderer'
import type { Report, ReportColumn } from '@/features/reports/types'
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '@/lib/formatters'

/**
 * Gera o PDF no SERVIDOR (@react-pdf/renderer roda em Node).
 *
 * Paisagem sempre: os relatórios têm de 5 a 9 colunas, e em retrato a tabela
 * ou estoura a margem ou vira uma coluna de texto quebrado.
 */

const styles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 36,
    paddingHorizontal: 28,
    fontSize: 9,
    fontFamily: 'Helvetica',
    color: '#0b0b0b',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    borderBottomWidth: 1.5,
    borderBottomColor: '#0b0b0b',
    paddingBottom: 6,
    marginBottom: 10,
  },
  brand: { fontSize: 14, fontFamily: 'Helvetica-Bold' },
  title: { fontSize: 10, marginTop: 2 },
  meta: { fontSize: 8, color: '#52514e', textAlign: 'right' },

  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderBottomWidth: 0.5,
    borderBottomColor: '#c3c2b7',
    paddingVertical: 5,
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#e1e0d9',
    paddingVertical: 4,
  },
  totalsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#0b0b0b',
    paddingVertical: 5,
    marginTop: 2,
  },
  cell: { paddingHorizontal: 4 },
  headerCell: { paddingHorizontal: 4, fontFamily: 'Helvetica-Bold', fontSize: 8 },
  boldCell: { paddingHorizontal: 4, fontFamily: 'Helvetica-Bold' },

  footer: {
    position: 'absolute',
    bottom: 16,
    left: 28,
    right: 28,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7,
    color: '#898781',
  },
  empty: { marginTop: 24, textAlign: 'center', color: '#898781' },
})

/**
 * A Helvetica padrão do PDF (WinAnsi) não tem "→" — usado no nome das rotas
 * ("Montes Claros → BH") — e o caractere sairia como lixo. Sem uma fonte TTF
 * no projeto, trocamos por "-". (Acentos, "—" e "·" existem no WinAnsi.)
 */
const pdfText = (text: string) => text.replace(/\s*→\s*/g, ' - ')

function renderCell(value: unknown, column: ReportColumn): string {
  if (value === null || value === undefined || value === '') return '—'

  switch (column.format) {
    case 'currency':
      return formatCurrency(Number(value))
    case 'number':
      return formatNumber(Number(value))
    case 'date':
      return formatDate(String(value))
    default:
      return pdfText(String(value))
  }
}

/** flexGrow proporcional: colunas de texto longo recebem mais espaço. */
const flexOf = (column: ReportColumn) => ({ flex: column.width ?? 1 })

function ReportDocument({ report }: { report: Report }) {
  return (
    <Document title={`Expresso Prime — ${report.title}`} author="Expresso Prime">
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.header} fixed>
          <View>
            <Text style={styles.brand}>EXPRESSO PRIME</Text>
            <Text style={styles.title}>{pdfText(report.title)}</Text>
          </View>
          <View>
            <Text style={styles.meta}>{pdfText(report.subtitle)}</Text>
            <Text style={styles.meta}>
              Emitido em {formatDateTime(report.generatedAt)}
            </Text>
          </View>
        </View>

        {report.rows.length === 0 ? (
          <Text style={styles.empty}>Nenhum registro no período selecionado.</Text>
        ) : (
          <>
            {/* `fixed` repete o cabeçalho em toda página — sem isso, da página 2
                em diante o leitor não sabe mais o que cada coluna significa. */}
            <View style={styles.tableHeader} fixed>
              {report.columns.map((column) => (
                <Text
                  key={column.key}
                  style={[
                    styles.headerCell,
                    flexOf(column),
                    { textAlign: column.align ?? 'left' },
                  ]}
                >
                  {pdfText(column.label)}
                </Text>
              ))}
            </View>

            {report.rows.map((row, index) => (
              <View key={index} style={styles.row} wrap={false}>
                {report.columns.map((column) => (
                  <Text
                    key={column.key}
                    style={[
                      styles.cell,
                      flexOf(column),
                      { textAlign: column.align ?? 'left' },
                    ]}
                  >
                    {renderCell(row[column.key], column)}
                  </Text>
                ))}
              </View>
            ))}

            {report.totals && (
              <View style={styles.totalsRow} wrap={false}>
                {report.columns.map((column) => (
                  <Text
                    key={column.key}
                    style={[
                      styles.boldCell,
                      flexOf(column),
                      { textAlign: column.align ?? 'left' },
                    ]}
                  >
                    {report.totals![column.key] === undefined
                      ? ''
                      : renderCell(report.totals![column.key], column)}
                  </Text>
                ))}
              </View>
            )}
          </>
        )}

        <View style={styles.footer} fixed>
          <Text>Expresso Prime · Transporte de passageiros</Text>
          <Text
            render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  )
}

export async function reportToPdf(report: Report): Promise<Buffer> {
  return renderToBuffer(<ReportDocument report={report} />)
}
