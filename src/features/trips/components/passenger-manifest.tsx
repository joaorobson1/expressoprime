import { formatCurrency, formatDateTime, formatPhone, formatPlate } from '@/lib/formatters'
import type { Trip, TripPassenger } from '../queries'

/**
 * Manifesto de embarque para IMPRESSÃO.
 *
 * Invisível na tela (`.print-only`) e o único elemento visível no papel. O
 * motorista leva esta folha na prancheta — por isso a coluna de assinatura e as
 * caixas de conferência à mão.
 */
export function PassengerManifest({
  trip,
  passengers,
}: {
  trip: Trip
  passengers: TripPassenger[]
}) {
  const active = passengers.filter((p) => p.boarding_status !== 'cancelled')

  return (
    <div className="print-only text-black">
      <header className="mb-4 border-b-2 border-black pb-3">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-bold">EXPRESSO PRIME</h1>
            <p className="text-sm">Lista de embarque</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-bold">{trip.code}</p>
            <p>{formatDateTime(trip.departure_at)}</p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
          <p>
            <strong>Rota:</strong> {trip.route_name}
          </p>
          <p>
            <strong>Motorista:</strong> {trip.driver_name}
          </p>
          <p>
            <strong>Veículo:</strong> {formatPlate(trip.vehicle_plate)}
          </p>
        </div>
      </header>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-black">
            <th className="w-8 border border-black p-1 text-left">#</th>
            <th className="border border-black p-1 text-left">Passageiro</th>
            <th className="border border-black p-1 text-left">Cidade</th>
            <th className="border border-black p-1 text-left">Telefone</th>
            <th className="border border-black p-1 text-right">Valor</th>
            <th className="w-12 border border-black p-1 text-center">OK</th>
            <th className="w-40 border border-black p-1 text-left">Assinatura</th>
          </tr>
        </thead>
        <tbody>
          {active.map((p, index) => (
            <tr key={p.id}>
              <td className="border border-black p-1">{index + 1}</td>
              <td className="border border-black p-1 font-medium">{p.full_name}</td>
              <td className="border border-black p-1">{p.city}</td>
              <td className="border border-black p-1">{formatPhone(p.phone)}</td>
              <td className="border border-black p-1 text-right">
                {formatCurrency(p.price)}
              </td>
              <td className="border border-black p-1 text-center">☐</td>
              <td className="border border-black p-1" />
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="mt-4 flex justify-between border-t border-black pt-2 text-sm">
        <p>
          <strong>Total de passageiros:</strong> {active.length} / {trip.seats_total}
        </p>
        <p>
          <strong>Total arrecadado:</strong> {formatCurrency(trip.revenue)}
        </p>
      </footer>
    </div>
  )
}
