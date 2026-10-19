/**
 * Tipos do banco, DERIVADOS do schema Drizzle (src/db/schema.ts).
 *
 * Os nomes são os mesmos que a UI sempre usou (`Tables<'profiles'>`,
 * `Views<'v_trip_details'>`), mas agora não existe um segundo contrato escrito à
 * mão que possa divergir do banco.
 *
 * Só tipos: importar este arquivo no cliente não leva código do Drizzle junto.
 */

import type * as s from '@/db/schema'

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

type TableMap = {
  profiles: typeof s.profiles
  drivers: typeof s.drivers
  vehicles: typeof s.vehicles
  vehicle_documents: typeof s.vehicleDocuments
  routes: typeof s.routes
  passengers: typeof s.passengers
  trips: typeof s.trips
  trip_passengers: typeof s.tripPassengers
  checkins: typeof s.checkins
  categories: typeof s.categories
  transactions: typeof s.transactions
  notifications: typeof s.notifications
  activity_logs: typeof s.activityLogs
}

type ViewMap = {
  v_trip_details: typeof s.vTripDetails
  v_trip_passenger_details: typeof s.vTripPassengerDetails
  v_driver_details: typeof s.vDriverDetails
  v_financial_monthly: typeof s.vFinancialMonthly
  v_financial_by_category: typeof s.vFinancialByCategory
  v_dashboard_admin: typeof s.vDashboardAdmin
}

export type Tables<T extends keyof TableMap> = TableMap[T]['$inferSelect']
export type TablesInsert<T extends keyof TableMap> = TableMap[T]['$inferInsert']
export type TablesUpdate<T extends keyof TableMap> = Partial<TableMap[T]['$inferInsert']>
export type Views<T extends keyof ViewMap> = ViewMap[T]['$inferSelect']

export type UserRole = (typeof s.userRole.enumValues)[number]
export type TripStatus = (typeof s.tripStatus.enumValues)[number]
export type BoardingStatus = (typeof s.boardingStatus.enumValues)[number]
export type PaymentMethod = (typeof s.paymentMethod.enumValues)[number]
export type TransactionType = (typeof s.transactionType.enumValues)[number]
export type CheckinMethod = (typeof s.checkinMethod.enumValues)[number]

type EnumMap = {
  user_role: UserRole
  trip_status: TripStatus
  boarding_status: BoardingStatus
  payment_method: PaymentMethod
  transaction_type: TransactionType
  checkin_method: CheckinMethod
}

export type Enums<T extends keyof EnumMap> = EnumMap[T]
